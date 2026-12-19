package com.imstargg.api.statistics.domain

import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.within
import org.junit.jupiter.api.Nested
import org.junit.jupiter.api.Test

class ComboStatsPolicyTest {
    private fun count(
        victory: Long,
        defeat: Long,
        draw: Long = 0,
    ) = ResultCount(victoryCount = victory, defeatCount = defeat, drawCount = draw)

    @Nested
    inner class BaselineWinRate {
        @Test
        fun `Σ승 ÷ Σ(승 + 패) 다`() {
            assertThat(ComboStatsPolicy.baselineWinRate(listOf(count(15, 15), count(282, 318), count(1200, 1800))))
                .isCloseTo(1497.0 / 3630.0, within(1e-12))
        }

        @Test
        fun `승 + 패 가 0 이면 기준은 절반이다`() {
            assertThat(ComboStatsPolicy.baselineWinRate(listOf(count(victory = 0, defeat = 0, draw = 5)))).isEqualTo(0.5)
            assertThat(ComboStatsPolicy.baselineWinRate(emptyList())).isEqualTo(0.5)
        }
    }

    @Nested
    inner class ShrunkWinRate {
        @Test
        fun `무승부까지 센 전투 수와 300 판으로 기준 쪽으로 당긴다`() {
            assertThat(ComboStatsPolicy.shrunkWinRate(count(victory = 12, defeat = 12, draw = 6), baselineWinRate = 0.4))
                .isCloseTo(135.0 / 330.0, within(1e-12))
        }

        @Test
        fun `전투가 없으면 기준 승률이다`() {
            assertThat(ComboStatsPolicy.shrunkWinRate(count(0, 0), baselineWinRate = 0.4)).isEqualTo(0.4)
        }
    }
}
