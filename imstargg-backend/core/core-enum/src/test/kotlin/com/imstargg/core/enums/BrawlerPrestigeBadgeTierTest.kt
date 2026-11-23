package com.imstargg.core.enums

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.params.ParameterizedTest
import org.junit.jupiter.params.provider.CsvSource

class BrawlerPrestigeBadgeTierTest {
    @ParameterizedTest
    @CsvSource("0,0", "249,0", "250,1", "499,1", "500,2", "749,2", "750,3", "1000,3")
    fun `프레스티지 전에는 현재 트로피로 나무부터 금까지 고른다`(
        trophies: Int,
        expected: Int,
    ) {
        assertThat(BrawlerPrestigeBadgeTier.forPlayer(prestigeLevel = 0, trophies = trophies)).isEqualTo(expected)
    }

    @ParameterizedTest
    @CsvSource("1,4", "2,5", "3,6", "10,13", "11,", "-1,")
    fun `프레스티지는 실제 레벨로 고르고 지원 범위 밖이면 배지가 없다`(
        level: Int,
        expected: Int?,
    ) {
        assertThat(BrawlerPrestigeBadgeTier.forPlayer(prestigeLevel = level, trophies = 1143)).isEqualTo(expected)
    }
}
