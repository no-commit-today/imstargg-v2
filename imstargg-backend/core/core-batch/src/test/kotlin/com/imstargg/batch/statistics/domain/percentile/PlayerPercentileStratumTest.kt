package com.imstargg.batch.statistics.domain.percentile

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.params.ParameterizedTest
import org.junit.jupiter.params.provider.CsvSource

class PlayerPercentileStratumTest {
    private val sut = PlayerPercentileStratum

    @ParameterizedTest
    @CsvSource("1, 0", "499999, 0", "500000, 1", "16303353, 32")
    fun `층은 풀 ID 를 50만으로 나눈 몫이다`(
        collectionPlayerId: Long,
        expectedStratum: Int,
    ) {
        // when
        val stratum = sut.of(collectionPlayerId)

        // then
        assertThat(stratum).isEqualTo(expectedStratum)
    }
}
