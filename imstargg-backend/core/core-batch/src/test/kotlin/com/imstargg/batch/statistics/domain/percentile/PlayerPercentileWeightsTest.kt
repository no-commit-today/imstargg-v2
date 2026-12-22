package com.imstargg.batch.statistics.domain.percentile

import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.catchThrowableOfType
import org.junit.jupiter.api.Test

class PlayerPercentileWeightsTest {
    @Test
    fun `층마다 풀을 표본으로 나눈다`() {
        // when
        val sut = PlayerPercentileWeights.of(poolCounts = poolCounts(0..1), sampleCounts = mapOf(0 to 500L, 1 to 100L))

        // then
        assertThat(weightsByStrata(sut)).containsExactly(1..1 to 10.0, 0..0 to 2.0)
    }

    @Test
    fun `표본이 100줄 미만인 층은 바로 앞 층과 합친다`() {
        // when
        val sut = PlayerPercentileWeights.of(poolCounts = poolCounts(0..1), sampleCounts = mapOf(0 to 500L, 1 to 99L))

        // then
        assertThat(weightsByStrata(sut)).containsExactly(0..1 to 2000.0 / 599)
    }

    @Test
    fun `가운데 층에 표본이 없으면 앞 층과 합친다`() {
        // when
        val sut = PlayerPercentileWeights.of(poolCounts = poolCounts(0..2), sampleCounts = mapOf(0 to 200L, 2 to 200L))

        // then
        assertThat(weightsByStrata(sut)).containsExactly(2..2 to 5.0, 0..1 to 10.0)
    }

    @Test
    fun `가장 새 층에 표본이 없어도 앞 층과 합쳐 낸다`() {
        // when
        val sut = PlayerPercentileWeights.of(poolCounts = poolCounts(0..2), sampleCounts = mapOf(0 to 200L, 1 to 200L))

        // then
        assertThat(weightsByStrata(sut)).containsExactly(1..2 to 10.0, 0..0 to 5.0)
    }

    @Test
    fun `가장 옛 층이 모자라면 바로 뒤 묶음에 합친다`() {
        // when
        val sut = PlayerPercentileWeights.of(poolCounts = poolCounts(0..2), sampleCounts = mapOf(0 to 50L, 1 to 200L, 2 to 200L))

        // then
        assertThat(weightsByStrata(sut)).containsExactly(2..2 to 5.0, 0..1 to 8.0)
    }

    @Test
    fun `층마다 풀의 줄 수가 다르면 묶음의 풀을 더해 나눈다`() {
        // when
        val sut =
            PlayerPercentileWeights.of(
                poolCounts = mapOf(0 to 400L, 1 to 900L, 2 to 300L),
                sampleCounts = mapOf(0 to 50L, 1 to 200L, 2 to 150L),
            )

        // then
        // 0~1 은 1,300 ÷ 250
        assertThat(weightsByStrata(sut)).containsExactly(2..2 to 2.0, 0..1 to 5.2)
    }

    @Test
    fun `모두 합쳐도 모자라면 묶음 하나다`() {
        // when
        val sut = PlayerPercentileWeights.of(poolCounts = poolCounts(0..1), sampleCounts = mapOf(0 to 10L, 1 to 20L))

        // then
        assertThat(weightsByStrata(sut)).containsExactly(0..1 to 2000.0 / 30)
    }

    @Test
    fun `표본이 하나도 없으면 묶음이 없다`() {
        // when
        val sut = PlayerPercentileWeights.of(poolCounts = poolCounts(0..1), sampleCounts = emptyMap())

        // then
        assertThat(sut.groups).isEmpty()
    }

    @Test
    fun `표본이 풀보다 많은 층이 있으면 던진다`() {
        // when
        val ex =
            catchThrowableOfType(IllegalStateException::class.java) {
                PlayerPercentileWeights.of(poolCounts = mapOf(0 to 100L), sampleCounts = mapOf(0 to 101L))
            }

        // then
        assertThat(ex).isNotNull()
    }

    @Test
    fun `표본이 풀과 같으면 던지지 않고 가중치가 1 이다`() {
        // when
        val sut = PlayerPercentileWeights.of(poolCounts = mapOf(0 to 100L), sampleCounts = mapOf(0 to 100L))

        // then
        assertThat(weightsByStrata(sut)).containsExactly(0..0 to 1.0)
    }

    @Test
    fun `풀에 없는 층의 표본이 있으면 던진다`() {
        // when
        val ex =
            catchThrowableOfType(IllegalStateException::class.java) {
                PlayerPercentileWeights.of(poolCounts = mapOf(0 to 1_000L), sampleCounts = mapOf(1 to 5L))
            }

        // then
        assertThat(ex).isNotNull()
    }

    @Test
    fun `묶음 안의 모든 층은 가중치가 같다`() {
        // given
        val sut = PlayerPercentileWeights.of(poolCounts = poolCounts(0..3), sampleCounts = mapOf(0 to 200L, 3 to 200L))

        // when
        val weights = (0..3).map { sut.weightOf(it) }

        // then
        // 3 은 1,000 ÷ 200, 0~2 는 3,000 ÷ 200
        assertThat(weights).containsExactly(15.0, 15.0, 15.0, 5.0)
    }

    @Test
    fun `어느 묶음에도 없는 층의 가중치를 물으면 던진다`() {
        // given
        val sut = PlayerPercentileWeights.of(poolCounts = mapOf(1 to 1_000L, 3 to 1_000L), sampleCounts = mapOf(1 to 200L, 3 to 200L))

        // when
        val exceptions =
            listOf(-1, 0, 2, 4).map { stratum ->
                catchThrowableOfType(IllegalArgumentException::class.java) { sut.weightOf(stratum) }
            }

        // then
        assertThat(exceptions).doesNotContainNull()
    }

    /** 층마다 1,000줄인 풀. */
    private fun poolCounts(strata: IntRange): Map<Int, Long> = strata.associateWith { 1_000L }

    private fun weightsByStrata(weights: PlayerPercentileWeights): List<Pair<IntRange, Double>> =
        weights.groups.map { it.strata to it.weight }
}
