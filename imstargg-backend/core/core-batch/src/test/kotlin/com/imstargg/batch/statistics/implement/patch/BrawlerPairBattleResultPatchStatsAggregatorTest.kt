package com.imstargg.batch.statistics.implement.patch

import com.imstargg.batch.statistics.domain.StatsBattleTeamPlayer
import com.imstargg.batch.statistics.domain.collectionPlayer
import com.imstargg.batch.statistics.domain.patch.PatchStatsCount
import com.imstargg.batch.statistics.domain.statsResultBattle
import com.imstargg.batch.statistics.domain.statsResultBattleWithDuplicateBrawler
import com.imstargg.core.enums.BattleResult
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.Test
import java.time.OffsetDateTime

class BrawlerPairBattleResultPatchStatsAggregatorTest {
    @Test
    fun `2명 팀은 방향이 다른 줄 2개를 만든다`() {
        val counts = aggregate(listOf(collectionPlayer(2), collectionPlayer(1)))

        assertThat(counts.map { it.keys }).containsExactlyInAnyOrder(
            listOf("TROPHY_1000_PLUS", 1L, 2L),
            listOf("TROPHY_1000_PLUS", 2L, 1L),
        )
    }

    @Test
    fun `3명 팀은 X 마다 짝 둘, 줄 6개를 만든다`() {
        val counts = aggregate(listOf(collectionPlayer(3), collectionPlayer(1), collectionPlayer(2)))

        assertThat(counts.map { it.keys[1] to it.keys[2] }).containsExactlyInAnyOrder(
            1L to 2L,
            1L to 3L,
            2L to 1L,
            2L to 3L,
            3L to 1L,
            3L to 2L,
        )
    }

    @Test
    fun `5명 팀은 줄 20개를 만든다`() {
        val counts = aggregate((1..5).map { collectionPlayer(it) })

        assertThat(counts).hasSize(20)
        assertThat(counts.map { it.keys[1] to it.keys[2] }).doesNotHaveDuplicates()
    }

    @Test
    fun `팀원이 1명이면 줄을 만들지 않는다`() {
        assertThat(aggregate(listOf(collectionPlayer(1)))).isEmpty()
    }

    @Test
    fun `티어 구간은 X 본인 trophies 로 정한다`() {
        val counts = aggregate(listOf(collectionPlayer(1, 3000), collectionPlayer(2, 1000), collectionPlayer(3, 2500)))

        assertThat(counts).hasSize(20)
        assertThat(
            counts.tiersOf(1, 2),
        ).containsExactlyInAnyOrder("TROPHY_1000_PLUS", "TROPHY_1500_PLUS", "TROPHY_2000_PLUS", "TROPHY_2500_PLUS", "TROPHY_3000_PLUS")
        assertThat(counts.tiersOf(2, 1)).containsExactly("TROPHY_1000_PLUS")
        assertThat(
            counts.tiersOf(3, 2),
        ).containsExactlyInAnyOrder("TROPHY_1000_PLUS", "TROPHY_1500_PLUS", "TROPHY_2000_PLUS", "TROPHY_2500_PLUS")
    }

    @Test
    fun `적군 팀은 반대 결과로 집계한다`() {
        val sut = BrawlerPairBattleResultPatchStatsAggregator()
        sut.aggregate(statsResultBattle(listOf(listOf(collectionPlayer(1)), listOf(collectionPlayer(11), collectionPlayer(12)))))

        assertThat(sut.toCounts().toList()).containsExactlyInAnyOrder(
            PatchStatsCount(listOf("TROPHY_1000_PLUS", 11L, 12L), listOf(0L, 1L, 0L, 1L)),
            PatchStatsCount(listOf("TROPHY_1000_PLUS", 12L, 11L), listOf(0L, 1L, 0L, 1L)),
        )
    }

    @Test
    fun `아군 팀은 전투 결과 그대로 집계한다`() {
        val counts = aggregate(listOf(collectionPlayer(1), collectionPlayer(2)))

        assertThat(counts.map { it.counts }).containsExactly(listOf(1L, 0L, 0L, 1L), listOf(1L, 0L, 0L, 1L))
    }

    @Test
    fun `키에 이벤트가 없어 다른 이벤트 전투가 같은 줄에 합산된다`() {
        val teams = listOf(listOf(collectionPlayer(1), collectionPlayer(2)))
        val sut = BrawlerPairBattleResultPatchStatsAggregator()
        sut.aggregate(statsResultBattle(teams, eventBrawlStarsId = 1))
        sut.aggregate(statsResultBattle(teams, result = BattleResult.DEFEAT.code, eventBrawlStarsId = 2, battleKey = "other"))

        val counts = sut.toCounts().toList()
        assertThat(counts.map { it.counts }).containsExactly(listOf(1L, 1L, 0L, 2L), listOf(1L, 1L, 0L, 2L))
    }

    @Test
    fun `여러 날짜의 전투가 한 키로 합쳐진다`() {
        val teams = listOf(listOf(collectionPlayer(1), collectionPlayer(2)))
        val sut = BrawlerPairBattleResultPatchStatsAggregator()
        sut.aggregate(statsResultBattle(teams, battleAt = OffsetDateTime.parse("2026-11-01T12:00:00+09:00").toInstant()))
        sut.aggregate(
            statsResultBattle(teams, battleKey = "other", battleAt = OffsetDateTime.parse("2026-11-09T12:00:00+09:00").toInstant()),
        )

        val counts = sut.toCounts().toList()
        assertThat(counts.map { it.counts }).containsExactly(listOf(2L, 0L, 0L, 2L), listOf(2L, 0L, 0L, 2L))
    }

    @Test
    fun `같은 팀에 중복된 브롤러가 있으면 전투 id 를 담아 실패한다`() {
        val battle = statsResultBattleWithDuplicateBrawler(id = 7L, teamSize = 2)

        assertThatThrownBy { BrawlerPairBattleResultPatchStatsAggregator().aggregate(battle) }
            .isInstanceOf(IllegalArgumentException::class.java)
            .hasMessageContaining("battleId=7")
    }

    private fun aggregate(players: List<StatsBattleTeamPlayer>): List<PatchStatsCount> =
        BrawlerPairBattleResultPatchStatsAggregator()
            .also { it.aggregate(statsResultBattle(listOf(players))) }
            .toCounts()
            .toList()

    private fun List<PatchStatsCount>.tiersOf(
        brawler: Long,
        pairBrawler: Long,
    ): List<Any> = filter { it.keys[1] == brawler && it.keys[2] == pairBrawler }.map { it.keys[0] }
}
