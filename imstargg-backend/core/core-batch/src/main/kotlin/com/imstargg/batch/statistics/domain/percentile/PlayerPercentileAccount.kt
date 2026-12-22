package com.imstargg.batch.statistics.domain.percentile

import java.time.Instant

/**
 * 다시 세기가 받는 계정 하나의 값. 백분위 값 테이블의 한 줄이다.
 *
 * @property collectionPlayerId 풀 ID. 층([PlayerPercentileStratum])을 가른다.
 * @property found 있는 태그의 줄인가. 없는 태그의 줄은 어느 지표에도 세지 않는다.
 * @property trophiesByBrawlerId 가진 브롤러마다 트로피. 갖지 않은 브롤러는 키가 없고, 가진 채 0 인 브롤러는 0 이다.
 */
class PlayerPercentileAccount(
    val collectionPlayerId: Long,
    val receivedAt: Instant,
    val found: Boolean,
    val trophies: Int,
    val highestTrophies: Int,
    val expLevel: Int,
    val brawlerCount: Int,
    val victories3vs3: Int,
    val victoriesSolo: Int,
    val victoriesDuo: Int,
    val rankedSeasonId: Int,
    val rankedRank: Int,
    val rankedElo: Int,
    val highestSeasonRankedElo: Int,
    val trophiesByBrawlerId: Map<Long, Int>,
)
