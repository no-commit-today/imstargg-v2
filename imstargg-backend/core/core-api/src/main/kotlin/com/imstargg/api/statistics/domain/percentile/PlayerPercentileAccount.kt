package com.imstargg.api.statistics.domain.percentile

/**
 * 백분위의 판정과 셈에 드는 플레이어의 값.
 */
data class PlayerPercentileAccount(
    val trophies: Int,
    val highestTrophies: Int,
    val expLevel: Int,
    val victories3vs3: Int,
    val victoriesSolo: Int,
    val victoriesDuo: Int,
    val rankedSeasonId: Int,
    val rankedRank: Int, // 랭크 번호. 받지 못한 랭크는 0
    val rankedElo: Int,
    val highestSeasonRankedElo: Int,
    val brawlerTrophies: Map<Long, Int>, // 브롤러 ID → 트로피. 보유 브롤러 수는 이 묶음의 크기다
)
