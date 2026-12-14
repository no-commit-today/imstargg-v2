package com.imstargg.worker.brawlstars.implement.collection

import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionPlayerEntity

/**
 * @property idCount 고른 ID 의 수(중복을 뺀 뒤)
 * @property players 그 가운데 줄이 있던 것. ID 로 놓은 뒤 random 으로 섞은 차례
 */
data class CollectionPlayerCandidates(
    val idCount: Int,
    val players: List<CollectionPlayerEntity>,
)
