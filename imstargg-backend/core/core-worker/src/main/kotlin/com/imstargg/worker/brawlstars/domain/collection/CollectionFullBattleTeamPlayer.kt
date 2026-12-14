package com.imstargg.worker.brawlstars.domain.collection

/**
 * 전체 수집 전투의 팀원 줄 하나(브롤러 하나). 플레이어 값([stats], [bannedBrawler])은 순번 0 줄에만 둔다.
 */
data class CollectionFullBattleTeamPlayer(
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
    val stats: CollectionFullBattleTeamPlayerStats?,
    val bannedBrawler: CollectionFullBattleBannedBrawler?,
) {
    init {
        require(brawlerIdx >= 0) { "브롤러 순번은 0 이상이다. brawlerIdx=$brawlerIdx" }
        require(brawlerIdx == 0 || (stats == null && bannedBrawler == null)) { "플레이어 값은 순번 0 줄에만 둔다" }
    }
}
