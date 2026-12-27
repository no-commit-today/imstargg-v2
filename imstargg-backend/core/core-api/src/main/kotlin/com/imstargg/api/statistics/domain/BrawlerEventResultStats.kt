package com.imstargg.api.statistics.domain

import com.imstargg.api.brawlstars.domain.BrawlStarsId

data class BrawlerEventResultStatsItem(
    val eventId: BrawlStarsId,
    /** 이 이벤트에서 이 브롤러가 등장한 슬롯 수. 무승부도 센다. */
    val battleCount: Long,
    val winRate: Double,
)

/**
 * 결과형 통계 - 브롤러 하나의 이벤트별 승률.
 *
 * 어떤 이벤트가 지금 열려 있는지는 모른다. 로테이션이 바뀌어도 답이 같아야 캐시와 어긋나지 않으므로, 패치 범위의 이벤트를 모두 준다.
 */
data class BrawlerEventResultStats(
    val items: List<BrawlerEventResultStatsItem>,
) {
    companion object {
        /**
         * @param counts 브롤러 하나의 이벤트별 줄(패치 · 티어 구간 · 이벤트 · 브롤러가 통계 행의 키라 이벤트마다 한 줄이다).
         *
         * 전투 수가 [BrawlerTierScore.TIER_MIN_BATTLE_COUNT] 미만인 이벤트는 뺀다. 이벤트 상세가 그 브롤러에게 티어를 주는 하한과 같아,
         * 한쪽 화면에만 나오는 줄이 없다. 캐시에는 하한을 적용한 결과를 저장하므로 값을 바꿀 때는 캐시 키 버전도 올린다.
         */
        fun create(counts: List<BrawlerEventResultCount>): BrawlerEventResultStats =
            BrawlerEventResultStats(
                items =
                    counts
                        .filter { it.resultCount.totalCount >= BrawlerTierScore.TIER_MIN_BATTLE_COUNT }
                        .map { count ->
                            BrawlerEventResultStatsItem(
                                eventId = count.eventId,
                                battleCount = count.resultCount.totalCount,
                                winRate = count.resultCount.winRate,
                            )
                        }.sortedWith(
                            compareByDescending<BrawlerEventResultStatsItem> { it.battleCount }
                                .thenBy { it.eventId.value },
                        ),
            )
    }
}
