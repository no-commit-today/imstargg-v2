package com.imstargg.api.brawlstars.implement

import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.api.brawlstars.domain.BrawlStarsTag
import com.imstargg.api.brawlstars.domain.battle.Battle
import com.imstargg.api.brawlstars.domain.battle.BattlePlayer
import com.imstargg.api.brawlstars.domain.battle.BattlePlayerBrawler
import com.imstargg.api.brawlstars.domain.battle.BattlePlayerStats
import com.imstargg.api.brawlstars.domain.brawler.Brawlers
import com.imstargg.api.brawlstars.domain.event.BattleEvent
import com.imstargg.api.support.OffsetLimit
import com.imstargg.api.support.Slice
import com.imstargg.api.support.jpa.toPageable
import com.imstargg.core.enums.BattleMode
import com.imstargg.core.enums.BattleResult
import com.imstargg.core.enums.BattleType
import com.imstargg.core.enums.EnumCodeType
import com.imstargg.core.enums.RankedRank
import com.imstargg.infrastructure.db.core.brawlstars.battle.BattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.battle.BattleTeamPlayerBrawlerEmbeddable
import com.imstargg.infrastructure.db.core.brawlstars.battle.BattleTeamPlayerEntity
import com.imstargg.infrastructure.db.core.brawlstars.battle.BattleTeamPlayerStatsEmbeddable
import com.imstargg.infrastructure.db.core.brawlstars.battle.repository.BattleJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.battle.repository.BattleTeamPlayerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.battle.toTeams
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.PlayerJpaRepository
import org.springframework.stereotype.Repository
import org.springframework.transaction.annotation.Transactional

@Repository
@Transactional(readOnly = true)
class BattleRepository(
    private val playerJpaRepository: PlayerJpaRepository,
    private val battleJpaRepository: BattleJpaRepository,
    private val battleTeamPlayerRepository: BattleTeamPlayerJpaRepository,
    private val battleEventRepositoryWithCache: BattleEventRepositoryWithCache,
    private val brawlerRepositoryWithCache: BrawlerRepositoryWithCache,
) {
    /** 플레이어가 없으면 null 이다. */
    fun find(
        tag: BrawlStarsTag,
        offsetLimit: OffsetLimit,
    ): Slice<Battle>? {
        val playerEntity = playerJpaRepository.findByBrawlStarsTag(tag.value) ?: return null

        val battleSlice =
            battleJpaRepository.findSliceByPlayerIdOrderByBattleAtDesc(
                playerEntity.id!!,
                offsetLimit.toPageable(),
            )

        val battleIds = battleSlice.content.mapNotNull { it.id }
        val teamPlayersByBattleId =
            battleTeamPlayerRepository
                .findAllByBattleIdIn(battleIds)
                .groupBy { it.battle.id!! }

        val brawlers = brawlerRepositoryWithCache.findBrawlers()
        val eventIds =
            battleSlice.content
                .mapNotNull { it.event?.brawlStarsId }
                .filter { it > 0 }
                .map(::BrawlStarsId)
        val eventsById = battleEventRepositoryWithCache.findAllByIds(eventIds)

        return Slice(
            content =
                battleSlice.content.map { battle ->
                    toBattle(
                        entity = battle,
                        teamPlayers = teamPlayersByBattleId[battle.id] ?: emptyList(),
                        brawlers = brawlers,
                        eventsById = eventsById,
                    )
                },
            hasNext = battleSlice.hasNext(),
        )
    }

    private fun toBattle(
        entity: BattleEntity,
        teamPlayers: List<BattleTeamPlayerEntity>,
        brawlers: Brawlers,
        eventsById: Map<BrawlStarsId, BattleEvent>,
    ): Battle {
        val battleType = entity.type?.let { EnumCodeType.findByCode<BattleType>(it) }
        return Battle(
            battleTime = entity.battleAt,
            event = entity.event?.brawlStarsId?.let { eventsById[BrawlStarsId(it)] },
            mode = entity.mode?.let { EnumCodeType.findByCode<BattleMode>(it) } ?: BattleMode.UNKNOWN,
            type = battleType,
            result = entity.result?.let { EnumCodeType.findByCode<BattleResult>(it) },
            duration = entity.duration,
            starPlayerTag = entity.starPlayerBrawlStarsTag?.let { BrawlStarsTag(it) },
            rank = entity.battleRank,
            trophyChange = entity.trophyChange,
            teams = toTeams(battleType = battleType, teamPlayers = teamPlayers, brawlers = brawlers),
        )
    }

    private fun toTeams(
        battleType: BattleType?,
        teamPlayers: List<BattleTeamPlayerEntity>,
        brawlers: Brawlers,
    ): List<List<BattlePlayer>> =
        teamPlayers.toTeams().map { team ->
            team.map { player -> toBattlePlayer(battleType = battleType, player = player, brawlers = brawlers) }
        }

    private fun toBattlePlayer(
        battleType: BattleType?,
        player: BattleTeamPlayerEntity,
        brawlers: Brawlers,
    ): BattlePlayer =
        BattlePlayer(
            tag = BrawlStarsTag(player.brawlStarsTag),
            name = player.name,
            rankedRank =
                if (battleType == BattleType.SOLO_RANKED) {
                    RankedRank.of(player.brawler.trophies)
                } else {
                    null
                },
            brawler = toBattlePlayerBrawler(battleType = battleType, brawler = player.brawler, brawlers = brawlers),
            stats = player.stats?.let(::toBattlePlayerStats),
            bannedBrawler = player.bannedBrawler?.let { brawlers.find(BrawlStarsId(it.brawlStarsId)) },
        )

    private fun toBattlePlayerStats(stats: BattleTeamPlayerStatsEmbeddable): BattlePlayerStats =
        BattlePlayerStats(
            kills = stats.kills,
            deaths = stats.deaths,
            damageDealt = stats.damageDealt,
        )

    private fun toBattlePlayerBrawler(
        battleType: BattleType?,
        brawler: BattleTeamPlayerBrawlerEmbeddable,
        brawlers: Brawlers,
    ): BattlePlayerBrawler {
        val isSoloRanked = battleType == BattleType.SOLO_RANKED
        return BattlePlayerBrawler(
            brawler = brawlers.find(BrawlStarsId(brawler.brawlStarsId)),
            power = brawler.power,
            trophies = if (isSoloRanked) null else brawler.trophies,
            trophyChange = if (isSoloRanked) null else brawler.trophyChange,
        )
    }
}
