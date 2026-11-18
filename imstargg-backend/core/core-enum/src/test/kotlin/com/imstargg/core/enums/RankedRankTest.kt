package com.imstargg.core.enums

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class RankedRankTest {
    @Test
    fun `값으로 등급을 찾는다`() {
        assertThat(RankedRank.of(1)).isEqualTo(RankedRank.BRONZE_1)
        assertThat(RankedRank.of(9)).isEqualTo(RankedRank.GOLD_3)
        assertThat(RankedRank.of(19)).isEqualTo(RankedRank.MASTERS_1)
        assertThat(RankedRank.of(21)).isEqualTo(RankedRank.MASTERS_3)
        assertThat(RankedRank.of(22)).isEqualTo(RankedRank.PRO)
    }

    @Test
    fun `범위 밖 값은 가장 가까운 끝 등급으로 본다`() {
        assertThat(RankedRank.of(0)).isEqualTo(RankedRank.BRONZE_1)
        assertThat(RankedRank.of(-1)).isEqualTo(RankedRank.BRONZE_1)
        assertThat(RankedRank.of(23)).isEqualTo(RankedRank.PRO)
    }
}
