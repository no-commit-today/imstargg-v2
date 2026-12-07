package com.imstargg.core.batch.job.statistics.playersync

import com.imstargg.core.batch.domain.statistics.StatsBattle
import com.imstargg.infrastructure.db.core.brawlstars.collection.BaseCollectionBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionPlayerEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionPlayerJpaRepository
import org.springframework.batch.infrastructure.item.Chunk
import org.springframework.batch.infrastructure.item.ItemWriter

open class CollectionPlayerSyncJobItemWriter<TBattle : BaseCollectionBattleEntity>(
    private val collectionPlayerJpaRepository: CollectionPlayerJpaRepository,
    private val assemble: (List<TBattle>) -> List<StatsBattle>,
) : ItemWriter<TBattle> {
    override fun write(chunk: Chunk<out TBattle>) {
        val allTags =
            assemble(chunk.items)
                .flatMap { it.teams.flatten() }
                .map { it.brawlStarsTag }
                .distinct()

        if (allTags.isEmpty()) return

        val existingTags =
            collectionPlayerJpaRepository
                .findAllByBrawlStarsTagIn(allTags)
                .map { it.brawlStarsTag }
                .toSet()

        val newPlayers =
            allTags
                .filter { it !in existingTags }
                .map { CollectionPlayerEntity(brawlStarsTag = it) }

        if (newPlayers.isNotEmpty()) {
            collectionPlayerJpaRepository.saveAll(newPlayers)
        }
    }
}
