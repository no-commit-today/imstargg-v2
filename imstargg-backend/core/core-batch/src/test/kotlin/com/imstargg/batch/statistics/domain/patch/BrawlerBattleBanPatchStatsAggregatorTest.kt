package com.imstargg.batch.statistics.domain.patch

import com.imstargg.batch.statistics.domain.StatsResultBattle
import com.imstargg.batch.statistics.domain.rankedThreeVsThree
import com.imstargg.core.enums.BattleResult
import com.imstargg.core.enums.BattleType
import com.imstargg.core.enums.RankedRank
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class BrawlerBattleBanPatchStatsAggregatorTest {
    private val sixBans = listOf(100L, 101L, 102L, 103L, 104L, 105L)

    @Test
    fun `로비 최저 랭크의 구간에 밴된 브롤러마다 전투 1 과 밴한 슬롯 수를 더한다`() {
        // 설계 5장의 예: 전설 4 + 마스터 2, 두 팀이 모두 100 을 밴
        val counts =
            aggregate(
                rankedThreeVsThree(
                    ranks = listOf(LEGENDARY, LEGENDARY, LEGENDARY, LEGENDARY, MASTERS, MASTERS),
                    bans = listOf(100L, 101L, 102L, 100L, 103L, 104L),
                ),
            )

        assertThat(counts).containsExactlyInAnyOrder(
            PatchStatsCount(listOf("RANKED_MYTHIC_PLUS", 1L, 100L), listOf(1L, 2L)),
            PatchStatsCount(listOf("RANKED_MYTHIC_PLUS", 1L, 101L), listOf(1L, 1L)),
            PatchStatsCount(listOf("RANKED_MYTHIC_PLUS", 1L, 102L), listOf(1L, 1L)),
            PatchStatsCount(listOf("RANKED_MYTHIC_PLUS", 1L, 103L), listOf(1L, 1L)),
            PatchStatsCount(listOf("RANKED_MYTHIC_PLUS", 1L, 104L), listOf(1L, 1L)),
            PatchStatsCount(listOf("RANKED_LEGENDARY_PLUS", 1L, 100L), listOf(1L, 2L)),
            PatchStatsCount(listOf("RANKED_LEGENDARY_PLUS", 1L, 101L), listOf(1L, 1L)),
            PatchStatsCount(listOf("RANKED_LEGENDARY_PLUS", 1L, 102L), listOf(1L, 1L)),
            PatchStatsCount(listOf("RANKED_LEGENDARY_PLUS", 1L, 103L), listOf(1L, 1L)),
            PatchStatsCount(listOf("RANKED_LEGENDARY_PLUS", 1L, 104L), listOf(1L, 1L)),
        )
    }

    @Test
    fun `여섯 명이 모두 마스터면 세 구간에 들고 구간마다 슬롯 수의 합은 6 이다`() {
        val counts = aggregate(rankedThreeVsThree(List(6) { MASTERS }, sixBans))

        assertThat(counts.groupBy({ it.keys[0] }, { it.counts[1] }).mapValues { it.value.sum() }).isEqualTo(
            mapOf("RANKED_MYTHIC_PLUS" to 6L, "RANKED_LEGENDARY_PLUS" to 6L, "RANKED_MASTERS_PLUS" to 6L),
        )
    }

    @Test
    fun `한 명만 신화여도 로비 최저가 신화라 신화 구간에만 든다`() {
        val counts = aggregate(rankedThreeVsThree(listOf(MYTHIC, MASTERS, MASTERS, MASTERS, MASTERS, MASTERS), sixBans))

        assertThat(counts.map { it.keys[0] }.distinct()).containsExactly("RANKED_MYTHIC_PLUS")
    }

    @Test
    fun `로비 최저 랭크가 신화보다 낮으면 어느 구간에도 들지 않는다`() {
        assertThat(aggregate(rankedThreeVsThree(listOf(MYTHIC - 1, MASTERS, MASTERS, MASTERS, MASTERS, MASTERS), sixBans))).isEmpty()
    }

    @Test
    fun `한 팀 안에서 같은 브롤러를 둘이 밴해도 전투는 1, 슬롯은 센 대로다`() {
        val counts = aggregate(rankedThreeVsThree(List(6) { MYTHIC }, listOf(100L, 100L, 101L, 102L, 103L, 104L)))

        assertThat(counts.single { it.keys[2] == 100L }.counts).containsExactly(1L, 2L)
        assertThat(counts.sumOf { it.counts[1] }).isEqualTo(6L)
    }

    @Test
    fun `밴 값이 없는 팀원이 한 명이라도 있으면 전투째로 건너뛴다`() {
        assertThat(aggregate(rankedThreeVsThree(List(6) { MYTHIC }, listOf(100L, 101L, 102L, 103L, 104L, null)))).isEmpty()
        assertThat(aggregate(rankedThreeVsThree(List(6) { MYTHIC }, List(6) { null }))).isEmpty()
    }

    @Test
    fun `경쟁전이 아닌 전투는 밴 값이 있어도 건너뛴다`() {
        assertThat(aggregate(rankedThreeVsThree(ranks = List(6) { 1000 }, bans = sixBans, type = BattleType.RANKED.code))).isEmpty()
    }

    @Test
    fun `2 대 3 이 아닌 전투는 건너뛴다`() {
        val battle = rankedThreeVsThree(List(6) { MYTHIC }, sixBans)

        assertThat(aggregate(battle.copy(teams = battle.teams.map { it.take(2) }))).isEmpty() // 2 × 2
        assertThat(aggregate(battle.copy(teams = battle.teams + listOf(battle.teams[0])))).isEmpty() // 세 팀
    }

    @Test
    fun `유형이나 결과가 알 수 없는 코드면 건너뛴다`() {
        assertThat(aggregate(rankedThreeVsThree(ranks = List(6) { MYTHIC }, bans = sixBans, type = "unknown"))).isEmpty()
        assertThat(aggregate(rankedThreeVsThree(ranks = List(6) { MYTHIC }, bans = sixBans, result = "unknown"))).isEmpty()
    }

    @Test
    fun `여러 전투와 이벤트는 키별로 합쳐진다`() {
        val sut = BrawlerBattleBanPatchStatsAggregator()
        sut.aggregate(rankedThreeVsThree(ranks = List(6) { MYTHIC }, bans = sixBans, battleKey = "a"))
        sut.aggregate(rankedThreeVsThree(ranks = List(6) { MYTHIC }, bans = sixBans, battleKey = "b"))
        sut.aggregate(rankedThreeVsThree(ranks = List(6) { MYTHIC }, bans = sixBans, eventBrawlStarsId = 2L, battleKey = "c"))

        val counts = sut.toCounts().toList()

        assertThat(counts.single { it.keys == listOf("RANKED_MYTHIC_PLUS", 1L, 100L) }.counts).containsExactly(2L, 2L)
        assertThat(counts.single { it.keys == listOf("RANKED_MYTHIC_PLUS", 2L, 100L) }.counts).containsExactly(1L, 1L)
    }

    @Test
    fun `로비 최저 랭크는 어느 자리에 있어도 여섯 명 중 가장 낮은 값이다`() {
        val counts = aggregate(rankedThreeVsThree(listOf(MASTERS, MASTERS, MASTERS, MASTERS, MASTERS, MYTHIC), sixBans))

        assertThat(counts.map { it.keys[0] }.distinct()).containsExactly("RANKED_MYTHIC_PLUS")
    }

    @Test
    fun `패배와 무승부 전투도 센다`() {
        listOf(BattleResult.DEFEAT, BattleResult.DRAW).forEach { result ->
            val counts = aggregate(rankedThreeVsThree(ranks = List(6) { MYTHIC }, bans = sixBans, result = result.code))

            assertThat(counts.sumOf { it.counts[1] }).isEqualTo(6L)
        }
    }

    private fun aggregate(battle: StatsResultBattle) =
        BrawlerBattleBanPatchStatsAggregator()
            .also {
                it.aggregate(battle)
            }.toCounts()
            .toList()

    companion object {
        private val MYTHIC = RankedRank.MYTHIC_1.value
        private val LEGENDARY = RankedRank.LEGENDARY_1.value
        private val MASTERS = RankedRank.MASTERS_1.value
    }
}
