package com.imstargg.infrastructure.db.core.statistics.battle

/**
 * 팀원 행을 담는 테이블. 순위형과 결과형은 헤더 id 컬럼 이름만 다르다.
 * SQL 에 들어가는 이름은 이 상수에서만 온다.
 */
enum class StatsBattleTeamPlayerTable(
    val tableName: String,
    val battleIdColumn: String,
) {
    RANK("stats_rank_battle_team_player", "stats_rank_battle_id"),
    RESULT("stats_result_battle_team_player", "stats_result_battle_id"),
}
