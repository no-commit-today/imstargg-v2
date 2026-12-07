package com.imstargg.core.batch.job.statistics.playersync

import com.imstargg.core.batch.domain.statistics.StatsBattle
import com.imstargg.infrastructure.db.core.brawlstars.collection.BaseStatsBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.StatsPlayerEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.StatsPlayerJpaRepository
import org.springframework.batch.infrastructure.item.Chunk
import org.springframework.batch.infrastructure.item.ItemWriter

open class StatsPlayerSyncJobItemWriter<TBattle : BaseStatsBattleEntity>(
    private val statsPlayerJpaRepository: StatsPlayerJpaRepository,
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
            statsPlayerJpaRepository
                .findAllByBrawlStarsTagIn(allTags)
                .map { it.brawlStarsTag }
                .toSet()

        val newPlayers =
            allTags
                .filter { it !in existingTags }
                .map { StatsPlayerEntity(brawlStarsTag = it) }

        if (newPlayers.isNotEmpty()) {
            statsPlayerJpaRepository.saveAll(newPlayers)
        }
    }
}
