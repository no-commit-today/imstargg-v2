package com.imstargg.batch.statistics.domain.patch

import com.imstargg.batch.statistics.domain.StatsRankBattle
import com.imstargg.batch.statistics.domain.collectionPlayer
import com.imstargg.batch.statistics.domain.showdown
import com.imstargg.batch.statistics.domain.statsRankBattle
import com.imstargg.core.enums.BattleType
import com.imstargg.core.enums.CollectionEventModeType
import com.imstargg.support.datetime.KOREA_ZONE
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.Test
import java.time.Instant
import java.time.OffsetDateTime

class BrawlerBattleRankPatchStatsAggregatorTest {
    @Test
    fun `수집자 팀만 본인 트로피의 티어로 순위를 집계한다`() {
        val counts =
            aggregate(duo(listOf(1000, 1010), listOf(1200, 1210), listOf(1400, 1410), listOf(1600, 1610), battleRank = 2))

        assertThat(counts.map { Triple(it.keys[0], it.keys[1], it.keys[2]) }).containsExactlyInAnyOrder(
            Triple("TROPHY_1000_PLUS", 1L, 1L),
            Triple("TROPHY_1500_PLUS", 1L, 1L),
            Triple("TROPHY_1000_PLUS", 1L, 2L),
            Triple("TROPHY_1500_PLUS", 1L, 2L),
            Triple("TROPHY_2000_PLUS", 1L, 2L),
        )
        assertThat(counts).allSatisfy {
            assertThat(it.counts).containsExactly(0L, 1L, 0L, 0L, 0L, 0L, 0L, 0L, 0L, 0L, 1L)
        }
    }

    @Test
    fun `봇 로비는 건너뛰고 임계값 아래 로비는 집계한다`() {
        assertThat(aggregate(duo(listOf(1000, 1010), listOf(1020, 1030), listOf(1400, 1410), listOf(1600, 1610)))).isEmpty()
        assertThat(aggregate(duo(listOf(1000, 1010), listOf(1200, 1210), listOf(1400, 1410), listOf(1600, 1610)))).isNotEmpty()
    }

    @Test
    fun `20인 솔로 쇼다운(모드 75)의 순위 19 전투는 건너뛰고 같은 날짜의 솔로 쇼다운 전투는 집계한다`() {
        val sut = BrawlerBattleRankPatchStatsAggregator()

        sut.aggregate(statsRankBattle(teams = (101..120).map { listOf(collectionPlayer(it)) }, battleRank = 19, eventModeBrawlStarsId = 75))
        sut.aggregate(showdown(CollectionEventModeType.SOLO_SHOWDOWN, listOf(listOf(1500)) + List(9) { listOf(2100) }))

        assertThat(sut.toCounts().toList().map { it.keys[2] }).containsOnly(1L)
    }

    @Test
    fun `10팀 듀오 쇼다운(모드 86) 전투는 집계하지 않는다`() {
        val tenDuos = (0 until 10).map { t -> listOf(collectionPlayer(2 * t + 1), collectionPlayer(2 * t + 2)) }

        assertThat(aggregate(statsRankBattle(teams = tenDuos, battleRank = 3, eventModeBrawlStarsId = 86))).isEmpty()
    }

    @Test
    fun `쇼다운 구성이면 모드 ID 와 관계없이 집계한다`() {
        val teams = showdown(CollectionEventModeType.SOLO_SHOWDOWN, listOf(listOf(1500)) + List(9) { listOf(2100) }).teams

        assertThat(aggregate(statsRankBattle(teams = teams, eventModeBrawlStarsId = 999))).isNotEmpty()
    }

    @Test
    fun `여러 날짜의 전투가 한 키로 합쳐진다`() {
        val sut = BrawlerBattleRankPatchStatsAggregator()
        val teams = listOf(listOf(1500)) + List(9) { listOf(2100) }
        sut.aggregate(
            showdown(
                modeType = CollectionEventModeType.SOLO_SHOWDOWN,
                teamTrophies = teams,
                battleRank = 1,
                battleAt = OffsetDateTime.parse("2026-11-01T12:00:00+09:00").toInstant(),
            ),
        )
        sut.aggregate(
            showdown(
                modeType = CollectionEventModeType.SOLO_SHOWDOWN,
                teamTrophies = teams,
                battleRank = 10,
                battleKey = "other",
                battleAt = OffsetDateTime.parse("2026-11-09T12:00:00+09:00").toInstant(),
            ),
        )

        val rows = sut.toCounts().toList().filter { it.keys[2] == 1L }
        assertThat(rows).hasSize(2)
        assertThat(rows.map { it.keys[0] }).containsExactlyInAnyOrder("TROPHY_1000_PLUS", "TROPHY_1500_PLUS")
        rows.forEach { assertThat(it.counts).containsExactly(1L, 0L, 0L, 0L, 0L, 0L, 0L, 0L, 0L, 1L, 2L) }
    }

    @Test
    fun `순위가 10 을 넘으면 실패한다`() {
        val teams = listOf(listOf(1500)) + List(9) { listOf(2100) }

        assertThatThrownBy { aggregate(showdown(modeType = CollectionEventModeType.SOLO_SHOWDOWN, teamTrophies = teams, battleRank = 11)) }
            .isInstanceOf(IllegalArgumentException::class.java)
    }

    @Test
    fun `순위가 1 미만인 전투는 세지 않고 값이 모두 0 인 줄도 내지 않는다`() {
        val teams = listOf(listOf(1500)) + List(9) { listOf(2100) }

        assertThat(aggregate(showdown(modeType = CollectionEventModeType.SOLO_SHOWDOWN, teamTrophies = teams, battleRank = 0))).isEmpty()

        val sut = BrawlerBattleRankPatchStatsAggregator()
        sut.aggregate(showdown(modeType = CollectionEventModeType.SOLO_SHOWDOWN, teamTrophies = teams, battleRank = 0))
        sut.aggregate(showdown(modeType = CollectionEventModeType.SOLO_SHOWDOWN, teamTrophies = teams, battleRank = 2, battleKey = "other"))
        val rows = sut.toCounts().toList().filter { it.keys[2] == 1L }
        assertThat(rows).hasSize(2)
        assertThat(rows.map { it.keys[0] }).containsExactlyInAnyOrder("TROPHY_1000_PLUS", "TROPHY_1500_PLUS")
        rows.forEach { assertThat(it.counts).containsExactly(0L, 1L, 0L, 0L, 0L, 0L, 0L, 0L, 0L, 0L, 1L) }
    }

    @Test
    fun `시작일 이후 봇이 없는 솔로 로비는 열 슬롯을 나열 순서대로 1위부터 10위에 한 번씩 센다`() {
        assertThat(ranksOf(aggregate(soloAt(startAt)), "TROPHY_2000_PLUS"))
            .isEqualTo((1..10).associate { it.toLong() to rankCounts(it) })
    }

    @Test
    fun `시작일 이후 듀오 로비는 같은 팀의 두 슬롯을 같은 순위로 센다`() {
        val battle =
            showdown(modeType = CollectionEventModeType.DUO_SHOWDOWN, teamTrophies = List(5) { listOf(2100, 2100) }, battleAt = startAt)

        assertThat(ranksOf(aggregate(battle), "TROPHY_2000_PLUS"))
            .isEqualTo((1..10).associate { it.toLong() to rankCounts((it + 1) / 2) })
    }

    @Test
    fun `시작일 이후 한 로비의 슬롯은 각자의 트로피 구간에만 든다`() {
        val counts = aggregate(soloAt(startAt, trophies = listOf(1999, 2000, 3000) + List(7) { 2100 }))
        val tiersOf = { id: Long -> counts.filter { it.keys[2] == id }.map { it.keys[0] } }

        assertThat(tiersOf(1L)).containsExactlyInAnyOrder("TROPHY_1000_PLUS", "TROPHY_1500_PLUS")
        assertThat(tiersOf(2L)).containsExactlyInAnyOrder("TROPHY_1000_PLUS", "TROPHY_1500_PLUS", "TROPHY_2000_PLUS")
        assertThat(tiersOf(3L)).containsExactlyInAnyOrder(
            "TROPHY_1000_PLUS",
            "TROPHY_1500_PLUS",
            "TROPHY_2000_PLUS",
            "TROPHY_2500_PLUS",
            "TROPHY_3000_PLUS",
        )
    }

    @Test
    fun `시작일 이후 봇이 있거나 순위가 어긋나거나 범위 밖인 로비는 세지 않는다`() {
        val botDuo =
            showdown(
                modeType = CollectionEventModeType.DUO_SHOWDOWN,
                teamTrophies = listOf(listOf(1500, 2100), listOf(1000, 1010), listOf(1020, 1030), listOf(1400, 1410), listOf(1600, 1610)),
                battleAt = startAt,
            )

        assertThat(aggregate(botDuo)).isEmpty()
        assertThat(aggregate(soloAt(startAt, names = mapOf(5 to "Brawler")))).isEmpty()
        assertThat(aggregate(soloAt(startAt, battleRank = 2))).isEmpty()
        assertThat(aggregate(soloAt(startAt, type = BattleType.SOLO_RANKED.code))).isEmpty()
    }

    @Test
    fun `시작일 0시 1초 전의 전투는 지금처럼 수집자 팀만 센다`() {
        val counts = aggregate(soloAt(startAt.minusSeconds(1), names = mapOf(5 to "Brawler")))

        assertThat(counts.map { it.keys[2] }).containsOnly(1L)
    }

    private val startAt: Instant = CollectionEventModeType.RANK_LOBBY_START_DATE.atStartOfDay(KOREA_ZONE).toInstant()

    private fun soloAt(
        at: Instant,
        trophies: List<Int> = List(10) { 2100 },
        battleRank: Int = 1,
        names: Map<Int, String> = emptyMap(),
        type: String = BattleType.RANKED.code,
    ) = showdown(
        modeType = CollectionEventModeType.SOLO_SHOWDOWN,
        teamTrophies = trophies.map { listOf(it) },
        battleRank = battleRank,
        battleAt = at,
        playerNames = names,
        type = type,
    )

    private fun ranksOf(
        counts: List<PatchStatsCount>,
        tier: String,
    ) = counts.filter { it.keys[0] == tier }.associate { it.keys[2] to it.counts }

    private fun rankCounts(rank: Int) = List(10) { if (it == rank - 1) 1L else 0L } + 1L

    private fun aggregate(battle: StatsRankBattle) =
        BrawlerBattleRankPatchStatsAggregator().also { it.aggregate(battle) }.toCounts().toList()

    private fun duo(
        vararg others: List<Int>,
        battleRank: Int = 1,
    ) = showdown(
        modeType = CollectionEventModeType.DUO_SHOWDOWN,
        teamTrophies = listOf(listOf(1500, 2100)) + others,
        battleRank = battleRank,
    )
}
