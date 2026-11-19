package com.imstargg.core.batch.job.statistics.playersync

import com.imstargg.core.batch.domain.statistics.StatsBattle
import com.imstargg.infrastructure.db.core.statistics.battle.BaseStatsBattleEntity
import com.imstargg.infrastructure.db.core.statistics.battle.StatsPlayerEntity
import com.imstargg.infrastructure.db.core.statistics.battle.repository.StatsPlayerJpaRepository
import org.springframework.batch.infrastructure.item.Chunk
import org.springframework.batch.infrastructure.item.ItemWriter

/**
 * 헤더 묶음(chunk)의 팀원 태그 중 stats_player 에 없는 것을 등록한다.
 * 팀원은 teams 문서에 있거나 팀원 행에 있으므로, 묶음마다 [assemble] 을 한 번 불러 읽기 모델로 조립한 뒤 태그를 모은다.
 */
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
