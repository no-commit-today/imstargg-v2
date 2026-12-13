package com.imstargg.worker.brawlstars.domain.collection

/**
 * 팀원 한 명의 전투 수치. 모드 수치는 종류와 값이 함께 있거나 함께 없다.
 */
data class CollectionFullBattleTeamPlayerStats(
    val kills: Int,
    val deaths: Int,
    val damageDealt: Int,
    val healing: Int,
    val damageTaken: Int,
    val modeStatType: String?,
    val modeStatValue: Int?,
) {
    init {
        require((modeStatType == null) == (modeStatValue == null)) { "모드 수치는 종류와 값이 함께 있거나 함께 없다" }
    }
}
