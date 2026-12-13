package com.imstargg.infrastructure.db.core.brawlstars.collection

import java.io.Serializable
import java.time.LocalDate

data class CollectionFullBattleTeamPlayerEntityKey(
    val battleDate: LocalDate? = null,
    val collectionFullBattleId: Long? = null,
    val teamIdx: Int? = null,
    val playerIdx: Int? = null,
    val brawlerIdx: Int? = null,
) : Serializable
