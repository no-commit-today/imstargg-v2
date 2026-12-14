package com.imstargg.infrastructure.db.core.brawlstars.collection

import java.time.LocalDate

/**
 * 전체 수집 전투의 팀원 줄 하나(브롤러 하나). 플레이어 값(수치, 밴)은 순번 0 줄에만 둔다.
 */
data class CollectionFullBattleTeamPlayerRow(
    val battleDate: LocalDate,
    val battleId: Long,
    val teamIdx: Int,
    val playerIdx: Int,
    val brawlerIdx: Int,
    val brawlStarsTag: String,
    val name: String,
    val brawlerBrawlStarsId: Long,
    val brawlerName: String?,
    val brawlerPower: Int,
    val brawlerTrophies: Int,
    val brawlerTrophyChange: Int?,
    val stats: CollectionBattleTeamPlayerStatsEmbeddable? = null,
    val bannedBrawlerBrawlStarsId: Long? = null,
    val bannedBrawlerName: String? = null,
) {
    init {
        require(brawlerIdx >= 0) { "브롤러 순번은 0 이상이다. brawlerIdx=$brawlerIdx" }
        require(brawlerIdx == 0 || (stats == null && bannedBrawlerBrawlStarsId == null && bannedBrawlerName == null)) {
            "플레이어 값은 순번 0 줄에만 둔다"
        }
        require(bannedBrawlerBrawlStarsId != null || bannedBrawlerName == null) { "번호 없는 밴 이름은 없다" }
    }
}
