package com.imstargg.worker.brawlstars.implement.collection

import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleTeamPlayerModeStatEmbeddable
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleTeamPlayerStatsEmbeddable
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionFullBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionFullBattleTeamPlayerRow
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionBattleTeamPlayerJdbcRepository
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionFullBattleJpaRepository
import com.imstargg.worker.brawlstars.domain.collection.CollectionFullBattle
import com.imstargg.worker.brawlstars.domain.collection.CollectionFullBattleTeamPlayer
import com.imstargg.worker.brawlstars.domain.collection.CollectionFullBattleTeamPlayerStats
import org.springframework.stereotype.Component
import org.springframework.transaction.annotation.Transactional
import java.time.Clock
import java.time.Duration
import java.time.LocalDate

/**
 * 전체 수집 전투를 넣는다. 필터 없이 받은 그대로 넣고, 거르는 것은 7일 경계와 이미 있는 전투뿐이다.
 */
@Component
class CollectionFullBattleWriter(
    private val clock: Clock,
    private val repository: CollectionFullBattleJpaRepository,
    private val teamPlayerRepository: CollectionBattleTeamPlayerJdbcRepository,
) {
    /** 7일 안의 새 전투만 넣고 넣은 헤더 수를 돌려준다. 한 호출의 헤더와 팀원 줄은 한 트랜잭션이다. */
    @Transactional
    fun write(battles: List<CollectionFullBattle>): Int {
        val oldestBattleAt = clock.instant().minus(Duration.ofDays(BATTLE_MAX_AGE_DAYS))
        val candidates =
            battles
                .filter { it.battleAt.isAfter(oldestBattleAt) }
                .distinctBy { it.battleKey }
                .map { it to it.toEntity() }
        if (candidates.isEmpty()) return 0

        val existingBattleKeys =
            repository.findAllBattleKeys(
                battleDates = candidates.map { (_, entity) -> entity.battleDate }.toSet(),
                battleKeys = candidates.map { (_, entity) -> entity.battleKey }.toSet(),
            )
        val newBattles = candidates.filter { (_, entity) -> entity.battleKey !in existingBattleKeys }
        if (newBattles.isEmpty()) return 0

        repository.saveAll(newBattles.map { (_, entity) -> entity })
        // 시퀀스 ID 라 insert 가 flush 까지 밀린다. 유니크 충돌이 팀원 줄을 넣기 전에 여기서 나게 한다.
        repository.flush()
        teamPlayerRepository.saveAllFullBattleTeamPlayers(
            newBattles.flatMap { (battle, entity) -> battle.toTeamPlayerRows(entity.battleDate, checkNotNull(entity.id)) },
        )
        return newBattles.size
    }

    private companion object {
        /** 지금의 통계 수집과 같은 경계. 정확히 7일 전도 버린다. */
        const val BATTLE_MAX_AGE_DAYS = 7L
    }
}

private fun CollectionFullBattle.toEntity() =
    CollectionFullBattleEntity(
        battleKey = battleKey,
        battleAt = battleAt,
        eventBrawlStarsId = eventBrawlStarsId,
        eventModeBrawlStarsId = eventModeBrawlStarsId,
        eventMode = eventMode,
        eventMap = eventMap,
        mode = mode,
        type = type,
        result = result,
        battleRank = battleRank,
        duration = duration,
        trophyChange = trophyChange,
        starPlayerBrawlStarsTag = starPlayerBrawlStarsTag,
        levelBrawlStarsId = levelBrawlStarsId,
        levelName = levelName,
        hasBrawlerList = hasBrawlerList,
        playerBrawlStarsTag = playerBrawlStarsTag,
    )

private fun CollectionFullBattle.toTeamPlayerRows(
    battleDate: LocalDate,
    battleId: Long,
): List<CollectionFullBattleTeamPlayerRow> = teamPlayers.map { it.toRow(battleDate, battleId) }

private fun CollectionFullBattleTeamPlayer.toRow(
    battleDate: LocalDate,
    battleId: Long,
) = CollectionFullBattleTeamPlayerRow(
    battleDate = battleDate,
    battleId = battleId,
    teamIdx = teamIdx,
    playerIdx = playerIdx,
    brawlerIdx = brawlerIdx,
    brawlStarsTag = brawlStarsTag,
    name = name,
    brawlerBrawlStarsId = brawlerBrawlStarsId,
    brawlerName = brawlerName,
    brawlerPower = brawlerPower,
    brawlerTrophies = brawlerTrophies,
    brawlerTrophyChange = brawlerTrophyChange,
    stats = stats?.toEmbeddable(),
    bannedBrawlerBrawlStarsId = bannedBrawler?.brawlStarsId,
    bannedBrawlerName = bannedBrawler?.name,
)

private fun CollectionFullBattleTeamPlayerStats.toEmbeddable() =
    CollectionBattleTeamPlayerStatsEmbeddable(
        kills = kills,
        deaths = deaths,
        damageDealt = damageDealt,
        healing = healing,
        damageTaken = damageTaken,
        modeStat =
            modeStatType?.let { type ->
                CollectionBattleTeamPlayerModeStatEmbeddable(type = type, value = checkNotNull(modeStatValue))
            },
    )
