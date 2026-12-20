package com.imstargg.api.statistics.domain

import com.imstargg.api.brawlstars.domain.BrawlStarsId

data class BrawlerRankStatsItem(
    val brawlerId: BrawlStarsId,
    val totalBattleCount: Long,
    val averageRank: Double,
)

data class BrawlerRankStats(
    val items: List<BrawlerRankStatsItem>,
) {
    companion object {
        /**
         * 브롤러마다 한 줄씩 받는다(패치·티어 구간·이벤트·브롤러가 통계 행의 키다).
         *
         * 전투 수가 [BrawlerTierScore.TIER_MIN_BATTLE_COUNT] 미만인 브롤러는 뺀다. 결과형이 티어를 주는 하한과 같은 값이다.
         * 결과형은 줄을 남기고 티어만 비우지만, 순위형에는 티어가 없어 줄을 남기면 화면이 표본 부족을 알 수 없다.
         * 하한이 없으면 몇 판만 잘 나온 브롤러가 평균 순위 맨 위에 선다.
         * 캐시에는 하한을 적용한 결과를 저장하므로, 값을 바꿀 때는 캐시 키 버전도 올린다.
         */
        fun create(counts: List<BrawlerRankCount>): BrawlerRankStats =
            BrawlerRankStats(
                items =
                    counts
                        .filter { it.rankCount.totalCount >= BrawlerTierScore.TIER_MIN_BATTLE_COUNT }
                        .map { it.toStatsItem() },
            )
    }
}
