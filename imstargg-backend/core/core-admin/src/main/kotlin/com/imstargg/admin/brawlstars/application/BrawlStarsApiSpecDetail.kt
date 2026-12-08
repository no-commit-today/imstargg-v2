package com.imstargg.admin.brawlstars.application

import com.imstargg.infrastructure.db.core.brawlstars.system.BrawlStarsApiSpecEntity

data class BrawlStarsApiSpecDetail(
    val entity: BrawlStarsApiSpecEntity,
    val previous: BrawlStarsApiSpecEntity?,
)
