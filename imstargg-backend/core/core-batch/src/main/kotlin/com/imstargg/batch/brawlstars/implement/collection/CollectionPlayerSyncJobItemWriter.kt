package com.imstargg.batch.brawlstars.implement.collection

import com.imstargg.infrastructure.db.core.brawlstars.collection.BaseCollectionBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionPlayerEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionPlayerJpaRepository
import org.springframework.batch.infrastructure.item.Chunk
import org.springframework.batch.infrastructure.item.ItemWriter

open class CollectionPlayerSyncJobItemWriter<TBattle : BaseCollectionBattleEntity>(
    private val collectionPlayerJpaRepository: CollectionPlayerJpaRepository,
    private val tagsOf: (List<TBattle>) -> Collection<String>,
) : ItemWriter<TBattle> {
    override fun write(chunk: Chunk<out TBattle>) {
        val allTags = tagsOf(chunk.items).distinct()

        if (allTags.isEmpty()) return

        val existingTags =
            collectionPlayerJpaRepository
                .findAllByBrawlStarsTagIn(allTags)
                .map { it.brawlStarsTag }
                .toSet()

        val newPlayers =
            allTags
                .filter { it !in existingTags }
                .map { CollectionPlayerEntity(brawlStarsTag = it, statsTarget = true) }

        if (newPlayers.isNotEmpty()) {
            collectionPlayerJpaRepository.saveAll(newPlayers)
        }
    }
}
