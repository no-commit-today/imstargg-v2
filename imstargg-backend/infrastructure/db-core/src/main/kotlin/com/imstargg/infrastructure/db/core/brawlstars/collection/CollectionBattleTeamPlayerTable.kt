package com.imstargg.infrastructure.db.core.brawlstars.collection

enum class CollectionBattleTeamPlayerTable(
    val tableName: String,
    val battleIdColumn: String,
) {
    RANK("stats_rank_battle_team_player", "stats_rank_battle_id"),
    RESULT("stats_result_battle_team_player", "stats_result_battle_id"),
}
