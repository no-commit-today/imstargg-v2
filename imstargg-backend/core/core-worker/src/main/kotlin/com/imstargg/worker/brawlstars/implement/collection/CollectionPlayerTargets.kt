package com.imstargg.worker.brawlstars.implement.collection

import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionPlayerEntity

/**
 * @property players 조건에 맞은 플레이어(많아야 neededCount, ID 중복 없음)
 * @property idCount 읽기들에서 고른 ID 의 합
 * @property candidateCount 읽기들에서 줄이 있던 것의 합
 * @property targetCount 읽기들에서 조건에 맞은 것의 합(필요한 수로 자르기 전)
 * @property readCount 후보 읽기를 몇 번 했는지(0 ~ 3. 필요한 수가 0 이하면 읽지 않아 0)
 */
data class CollectionPlayerTargets(
    val players: List<CollectionPlayerEntity>,
    val idCount: Int,
    val candidateCount: Int,
    val targetCount: Int,
    val readCount: Int,
)
