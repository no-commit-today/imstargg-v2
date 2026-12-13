package com.imstargg.infrastructure.db.core.test.fixture

import com.imstargg.core.enums.CollectionPlayerStatus
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionPlayerEntity

class CollectionPlayerEntityFixture {
    private var brawlStarsTag: String = "#TEST12345"
    private var status = CollectionPlayerStatus.ACTIVE
    private var statsTarget: Boolean = true

    companion object {
        fun aCollectionPlayerEntity() = CollectionPlayerEntityFixture()
    }

    fun withBrawlStarsTag(value: String) = apply { brawlStarsTag = value }

    fun withStatus(value: CollectionPlayerStatus) = apply { status = value }

    fun withStatsTarget(value: Boolean) = apply { statsTarget = value }

    fun build(): CollectionPlayerEntity {
        val entity =
            CollectionPlayerEntity(
                brawlStarsTag = brawlStarsTag,
                statsTarget = statsTarget,
            )
        if (status == CollectionPlayerStatus.BATTLE_LOG_UNAVAILABLE) {
            entity.markBattleLogUnavailable()
        }
        return entity
    }
}
