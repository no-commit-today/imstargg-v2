package com.imstargg.api.statistics.domain.percentile

import com.imstargg.core.enums.PlayerEmptyAccountPolicy
import com.imstargg.core.enums.RankedParticipationPolicy
import java.math.BigDecimal

/**
 * 한 세대의 분포. 집계와 같은 규칙으로 플레이어의 값을 가려 상위 N% 를 낸다.
 */
class PlayerPercentileGeneration(
    val id: Long,
    val rankedSeasonId: Int?, // 세대의 현재 경쟁전 시즌. 없으면 null
    private val trophy: PlayerPercentileDistribution?,
    private val ranked: PlayerPercentileDistribution?,
    private val brawlerTrophies: Map<Long, PlayerPercentileDistribution>,
) {
    fun percentilesOf(account: PlayerPercentileAccount): PlayerPercentiles {
        if (isEmpty(account)) return PlayerPercentiles.EMPTY
        return PlayerPercentiles(
            trophy = trophy?.percentileOf(account.trophies),
            ranked = rankedPercentileOf(account),
            brawlerTrophies = brawlerPercentilesOf(account),
        )
    }

    private fun isEmpty(account: PlayerPercentileAccount): Boolean =
        PlayerEmptyAccountPolicy.isEmpty(
            trophies = account.trophies,
            highestTrophies = account.highestTrophies,
            expLevel = account.expLevel,
            brawlerCount = account.brawlerTrophies.size,
            victories3vs3 = account.victories3vs3,
            victoriesSolo = account.victoriesSolo,
            victoriesDuo = account.victoriesDuo,
        )

    private fun rankedPercentileOf(account: PlayerPercentileAccount): BigDecimal? {
        val currentRankedSeasonId = rankedSeasonId ?: return null
        val participant =
            RankedParticipationPolicy.isParticipant(
                rankedSeasonId = account.rankedSeasonId,
                currentRankedSeasonId = currentRankedSeasonId,
                rankedRank = account.rankedRank,
                rankedElo = account.rankedElo,
                highestSeasonRankedElo = account.highestSeasonRankedElo,
            )
        if (!participant) return null
        return ranked?.percentileOf(account.rankedElo)
    }

    private fun brawlerPercentilesOf(account: PlayerPercentileAccount): Map<Long, BigDecimal> =
        buildMap {
            account.brawlerTrophies.forEach { (brawlerId, trophies) ->
                brawlerTrophies[brawlerId]?.percentileOf(trophies)?.let { put(brawlerId, it) }
            }
        }
}
