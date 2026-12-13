package com.imstargg.infrastructure.db.core.brawlstars.collection

import com.fasterxml.jackson.annotation.JsonIgnoreProperties

@JsonIgnoreProperties(ignoreUnknown = true)
data class CollectionPlayerSnapshotGear(
    val brawlStarsId: Long,
    val level: Int,
)
