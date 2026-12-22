package com.imstargg.batch.statistics.domain.percentile

/**
 * 창 하나의 층마다 가중치(`docs/superpowers/specs/2026-12-22-player-percentile-registration-weight-design.md` 4.2).
 *
 * @property groups 새 층의 묶음부터 놓은 묶음. 창에 표본이 하나도 없으면 비었다.
 */
class PlayerPercentileWeights private constructor(
    val groups: List<PlayerPercentileWeightGroup>,
) {
    /** 층 → 가중치. 값 줄마다 찾으므로 배열로 둔다. 어느 묶음에도 없는 층은 [NO_WEIGHT] 다. */
    private val weightsByStratum = DoubleArray(groups.maxOfOrNull { it.strata.last + 1 } ?: 0) { NO_WEIGHT }

    init {
        groups.forEach { group ->
            weightsByStratum.fill(
                element = group.weight,
                fromIndex = group.strata.first,
                toIndex = group.strata.last + 1,
            )
        }
    }

    /** 그 층의 표본 한 줄이 대표하는 풀의 줄 수. */
    fun weightOf(stratum: Int): Double {
        val weight = weightsByStratum.getOrElse(stratum) { NO_WEIGHT }
        require(weight != NO_WEIGHT) { "어느 묶음에도 없는 층이다: $stratum" }
        return weight
    }

    companion object {
        /** 묶음의 표본 줄 수의 하한. 이보다 적은 층은 앞 층과 합친다. 모두 합쳐도 모자라면 그대로 한 묶음이다. */
        const val MIN_GROUP_SAMPLE_COUNT = 100L
        private const val NO_WEIGHT = 0.0

        /**
         * @param poolCounts 층 → 풀의 줄 수.
         * @param sampleCounts 층 → 창 안의 표본 줄 수. 표본이 없는 층은 키가 없어도 된다.
         */
        fun of(
            poolCounts: Map<Int, Long>,
            sampleCounts: Map<Int, Long>,
        ): PlayerPercentileWeights {
            sampleCounts.forEach { (stratum, sampleCount) ->
                val poolCount = poolCounts[stratum] ?: 0L
                check(sampleCount <= poolCount) { "표본이 풀보다 많은 층이 있다: 층=$stratum 표본=$sampleCount 풀=$poolCount" }
            }
            if (sampleCounts.values.sum() == 0L) return PlayerPercentileWeights(emptyList())
            return PlayerPercentileWeights(groupsOf(poolCounts = poolCounts, sampleCounts = sampleCounts))
        }

        /** 새 층부터 훑으며 모은 표본이 하한에 닿으면 묶음을 닫는다. 끝에 남은 옛 층은 마지막으로 닫은 묶음에 합친다. */
        private fun groupsOf(
            poolCounts: Map<Int, Long>,
            sampleCounts: Map<Int, Long>,
        ): List<PlayerPercentileWeightGroup> {
            val groups = ArrayList<PlayerPercentileWeightGroup>()
            var pending: PlayerPercentileWeightGroup? = null
            for (stratum in poolCounts.keys.sortedDescending()) {
                val single =
                    PlayerPercentileWeightGroup(
                        strata = stratum..stratum,
                        poolCount = poolCounts.getValue(stratum),
                        sampleCount = sampleCounts[stratum] ?: 0L,
                    )
                val merged = pending?.let { merge(newer = it, older = single) } ?: single
                if (merged.sampleCount >= MIN_GROUP_SAMPLE_COUNT) {
                    groups += merged
                    pending = null
                } else {
                    pending = merged
                }
            }
            if (pending != null) {
                groups += if (groups.isEmpty()) pending else merge(newer = groups.removeAt(groups.lastIndex), older = pending)
            }
            return groups
        }

        private fun merge(
            newer: PlayerPercentileWeightGroup,
            older: PlayerPercentileWeightGroup,
        ): PlayerPercentileWeightGroup =
            PlayerPercentileWeightGroup(
                strata = older.strata.first..newer.strata.last,
                poolCount = newer.poolCount + older.poolCount,
                sampleCount = newer.sampleCount + older.sampleCount,
            )
    }
}
