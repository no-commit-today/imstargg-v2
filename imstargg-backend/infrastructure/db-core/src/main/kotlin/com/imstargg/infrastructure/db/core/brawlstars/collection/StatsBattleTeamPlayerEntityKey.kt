package com.imstargg.infrastructure.db.core.brawlstars.collection

import java.io.Serializable
import java.time.LocalDate

data class StatsBattleTeamPlayerEntityKey(
    val battleDate: LocalDate? = null,
    val statsBattleId: Long? = null,
    val teamIdx: Int? = null,
    val playerIdx: Int? = null,
) : Serializable
