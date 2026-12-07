package com.imstargg.infrastructure.db.core.brawlstars.collection

import java.io.Serializable
import java.time.LocalDate

data class CollectionBattleTeamPlayerEntityKey(
    val battleDate: LocalDate? = null,
    val collectionBattleId: Long? = null,
    val teamIdx: Int? = null,
    val playerIdx: Int? = null,
) : Serializable
