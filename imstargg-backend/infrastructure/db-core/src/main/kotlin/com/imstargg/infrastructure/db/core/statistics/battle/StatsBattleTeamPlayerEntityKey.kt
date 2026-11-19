package com.imstargg.infrastructure.db.core.statistics.battle

import java.io.Serializable
import java.time.LocalDate

/**
 * 팀원 테이블의 복합 키 (전투 날짜, 헤더 id, 팀 순번, 팀 안 순번).
 */
data class StatsBattleTeamPlayerEntityKey(
    val battleDate: LocalDate? = null,
    val statsBattleId: Long? = null,
    val teamIdx: Int? = null,
    val playerIdx: Int? = null,
) : Serializable
