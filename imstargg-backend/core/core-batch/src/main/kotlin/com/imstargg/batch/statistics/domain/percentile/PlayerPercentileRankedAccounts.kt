package com.imstargg.batch.statistics.domain.percentile

/**
 * 경쟁전에 참가한 계정의 줄. 경쟁전 창은 다 센 뒤에 정해지고 가중치는 창마다 다르므로, 그때까지 줄을 들고 있는다
 * (`docs/superpowers/specs/2026-12-22-player-percentile-registration-weight-design.md` 4.2).
 *
 * 줄마다 객체를 만들지 않고 원시 배열 넷에 나눠 담는다. 배열의 같은 자리가 한 줄이다.
 */
internal class PlayerPercentileRankedAccounts {
    private var rankedSeasonIds = IntArray(INITIAL_CAPACITY)
    private var rankedElos = IntArray(INITIAL_CAPACITY)
    private var strata = IntArray(INITIAL_CAPACITY)
    private var hourSlots = IntArray(INITIAL_CAPACITY)
    private var size = 0
    private var maxRankedElo = 0

    /** @param rankedElo 음수가 아니다. */
    fun add(
        rankedSeasonId: Int,
        rankedElo: Int,
        stratum: Int,
        hourSlot: Int,
    ) {
        if (size == rankedSeasonIds.size) grow()
        rankedSeasonIds[size] = rankedSeasonId
        rankedElos[size] = rankedElo
        strata[size] = stratum
        hourSlots[size] = hourSlot
        size++
        maxRankedElo = maxOf(maxRankedElo, rankedElo)
    }

    /** 그 시즌의 [windowHours] 시간 안의 줄을 층의 가중치로 센 점수 분포. */
    fun weightedDistribution(
        rankedSeasonId: Int,
        windowHours: Int,
        weights: PlayerPercentileWeights,
    ): PlayerPercentileDistribution {
        val weightedCounts = DoubleArray(maxRankedElo + 1)
        var sampleCount = 0L
        for (index in 0 until size) {
            if (rankedSeasonIds[index] != rankedSeasonId || hourSlots[index] >= windowHours) continue
            weightedCounts[rankedElos[index]] += weights.weightOf(strata[index])
            sampleCount++
        }
        return PlayerPercentileDistribution.ofWeighted(weightedCounts = weightedCounts, sampleCount = sampleCount)
    }

    private fun grow() {
        val capacity = size * 2
        rankedSeasonIds = rankedSeasonIds.copyOf(capacity)
        rankedElos = rankedElos.copyOf(capacity)
        strata = strata.copyOf(capacity)
        hourSlots = hourSlots.copyOf(capacity)
    }

    companion object {
        private const val INITIAL_CAPACITY = 1_024
    }
}
