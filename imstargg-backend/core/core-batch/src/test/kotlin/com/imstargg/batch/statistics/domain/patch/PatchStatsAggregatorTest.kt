package com.imstargg.batch.statistics.domain.patch

import com.imstargg.batch.statistics.domain.rankedThreeVsThree
import com.imstargg.batch.statistics.domain.showdown
import com.imstargg.batch.statistics.domain.threeVsThree
import com.imstargg.core.enums.CollectionEventModeType
import com.imstargg.core.enums.RankedRank
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

/**
 * 여섯 집계기의 `toCounts()` 가 키별 값을 목록으로 모아 두지 않고 훑을 때 만들어 주는지 고정한다.
 *
 * 목록으로 모으면 같은 줄을 다시 주고, 훑을 때 만들면 훑을 때마다 새 줄을 준다. 3인 조합 하루치는 100만 줄을 넘어
 * 목록으로 모으면 집계 맵의 1.6배를 더 쥔다(`docs/superpowers/specs/2026-11-29-patch-stats-range-align-memory-design.md`).
 */
class PatchStatsAggregatorTest {
    @Test
    fun `결과형 집계기 네 개의 toCounts 는 훑을 때마다 줄을 새로 만든다`() {
        val battle = threeVsThree(listOf(1000, 1100, 1200), listOf(1150, 1180, 1190))

        listOf(
            BrawlerBattleResultPatchStatsAggregator(),
            BrawlerEnemyBattleResultPatchStatsAggregator(),
            BrawlerPairBattleResultPatchStatsAggregator(),
            BrawlerTrioBattleResultPatchStatsAggregator(),
        ).forEach { sut ->
            sut.aggregate(battle)
            val counts = sut.toCounts()

            assertThat(counts.first()).isEqualTo(counts.first()).isNotSameAs(counts.first())
        }
    }

    @Test
    fun `순위 집계기의 toCounts 는 훑을 때마다 줄을 새로 만든다`() {
        val sut = BrawlerBattleRankPatchStatsAggregator()
        sut.aggregate(
            showdown(
                CollectionEventModeType.DUO_SHOWDOWN,
                listOf(listOf(1500, 2100), listOf(1000, 1010), listOf(1200, 1210), listOf(1400, 1410), listOf(1600, 1610)),
            ),
        )
        val counts = sut.toCounts()

        assertThat(counts.first()).isEqualTo(counts.first()).isNotSameAs(counts.first())
    }

    @Test
    fun `밴 집계기의 toCounts 는 훑을 때마다 줄을 새로 만든다`() {
        val sut = BrawlerBattleBanPatchStatsAggregator()
        sut.aggregate(rankedThreeVsThree(List(6) { RankedRank.MYTHIC_1.value }, listOf(100L, 101L, 102L, 103L, 104L, 105L)))
        val counts = sut.toCounts()

        assertThat(counts.first()).isEqualTo(counts.first()).isNotSameAs(counts.first())
    }
}
