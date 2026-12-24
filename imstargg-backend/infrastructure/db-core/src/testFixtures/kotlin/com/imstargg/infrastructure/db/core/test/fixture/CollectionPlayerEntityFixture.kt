package com.imstargg.infrastructure.db.core.test.fixture

import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionPlayerEntity

class CollectionPlayerEntityFixture {
    private var brawlStarsTag: String = "#TEST12345"
    private var statsTarget: Boolean = true

    companion object {
        fun aCollectionPlayerEntity() = CollectionPlayerEntityFixture()
    }

    fun withBrawlStarsTag(value: String) = apply { brawlStarsTag = value }

    fun withStatsTarget(value: Boolean) = apply { statsTarget = value }

    fun build(): CollectionPlayerEntity =
        CollectionPlayerEntity(
            brawlStarsTag = brawlStarsTag,
            statsTarget = statsTarget,
        )
}
