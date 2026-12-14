package com.imstargg.worker.brawlstars.implement.collection

import com.imstargg.core.enums.BattleEventModeResultType
import com.imstargg.core.enums.BattleType
import com.imstargg.core.enums.CollectionEventModeType
import com.imstargg.core.enums.EnumCodeType
import com.imstargg.infrastructure.db.core.brawlstars.collection.BattleKeyEmbedded
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleTeamPlayerBannedBrawlerEmbeddable
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleTeamPlayerModeStatEmbeddable
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleTeamPlayerRow
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleTeamPlayerStatsEmbeddable
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleTeamPlayerTable
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionRankBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionResultBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionBattleTeamPlayerJdbcRepository
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionRankBattleJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionResultBattleJpaRepository
import com.imstargg.support.datetime.toKoreaLocalDate
import com.imstargg.worker.brawlstars.domain.Battle
import com.imstargg.worker.brawlstars.domain.BattleTeamPlayerBannedBrawler
import com.imstargg.worker.brawlstars.domain.BattleTeamPlayerStats
import org.springframework.stereotype.Component
import org.springframework.transaction.annotation.Transactional
import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.time.LocalDate

@Component
class CollectionBattleAggregateApplier(
    private val clock: Clock,
    private val collectionRankBattleRepository: CollectionRankBattleJpaRepository,
    private val collectionResultBattleRepository: CollectionResultBattleJpaRepository,
    private val collectionBattleTeamPlayerRepository: CollectionBattleTeamPlayerJdbcRepository,
    private val collectionEventModeSnapshot: CollectionEventModeSnapshot,
) {
    /** 새로 넣은 헤더 수(순위형 + 결과형)를 돌려준다. 걸러진 것과 이미 있던 것은 세지 않는다. */
    @Transactional
    fun apply(battles: List<Battle>): Int {
        val now = clock.instant()
        val targetBattles = battles.mapNotNull { toCollectionTargetBattle(it, now) }

        val rankBattles =
            targetBattles
                .filterIsInstance<CollectionTargetBattle.Rank>()
                .map { it to toStatsRankBattle(it) }
                .distinctBy { (_, entity) -> entity.battleKey }
        val existingRankBattleKeys =
            collectionRankBattleRepository.findAllBattleKeysByCollectionRankBattles(rankBattles.map { (_, entity) -> entity })
        val newRankBattles = rankBattles.filter { (_, entity) -> entity.battleKey !in existingRankBattleKeys }
        collectionRankBattleRepository.saveAll(newRankBattles.map { (_, entity) -> entity })
        collectionBattleTeamPlayerRepository.saveAll(
            CollectionBattleTeamPlayerTable.RANK,
            newRankBattles.flatMap { (target, entity) -> toTeamPlayerRows(target.battle, entity.battleDate, checkNotNull(entity.id)) },
        )

        val resultBattles =
            targetBattles
                .filterIsInstance<CollectionTargetBattle.Result>()
                .map { it to toStatsResultBattle(it) }
                .distinctBy { (_, entity) -> entity.battleKey }
        val existingResultBattleKeys =
            collectionResultBattleRepository.findAllBattleKeysByCollectionResultBattles(resultBattles.map { (_, entity) -> entity })
        val newResultBattles = resultBattles.filter { (_, entity) -> entity.battleKey !in existingResultBattleKeys }
        collectionResultBattleRepository.saveAll(newResultBattles.map { (_, entity) -> entity })
        collectionBattleTeamPlayerRepository.saveAll(
            CollectionBattleTeamPlayerTable.RESULT,
            newResultBattles.flatMap { (target, entity) -> toTeamPlayerRows(target.battle, entity.battleDate, checkNotNull(entity.id)) },
        )
        return newRankBattles.size + newResultBattles.size
    }

    /**
     * 수집 필터. 통계로 수집할 전투면 수집에 쓰는 값을 non-null 로 담아 돌려주고, 아니면 null 을 돌려준다.
     * 수집 조건은 모두 여기서만 판정한다.
     *
     * 모드는 `battle.mode` 문자열이 아니라 `modeBrawlStarsId` 로만 판정한다.
     * battlelog 는 하키(45)를 `brawlBall`, 아레나(48)를 `siege` 로 보내는 등 문자열을 믿을 수 없다.
     * 플레이어 한 명이 브롤러 여러 개를 낸 전투(듀얼 펼침)는 유형과 관계없이 거른다.
     * 펼침은 전적 표시용이고, 통계에서는 한 명의 브롤러들이 팀원으로 오해된다.
     * 친선전(FRIENDLY)은 통계 대상이 아니다.
     */
    private fun toCollectionTargetBattle(
        battle: Battle,
        now: Instant,
    ): CollectionTargetBattle? {
        if (!battle.battleAt.isAfter(now.minus(Duration.ofDays(BATTLE_MAX_AGE_DAYS)))) return null
        if (battle.brawlersExpanded) return null
        val event = battle.event ?: return null
        val eventBrawlStarsId = event.brawlStarsId ?: return null
        val eventModeBrawlStarsId = event.modeBrawlStarsId ?: return null
        val eventMap = event.map ?: return null
        val mode = battle.mode ?: return null
        val type = battle.type ?: return null

        val battleType = EnumCodeType.findByCode<BattleType>(type) ?: return null
        if (battleType == BattleType.FRIENDLY) return null

        val allPlayers = battle.teams.flatten()
        val brawlerIds = allPlayers.map { it.brawler.brawlStarsId }
        if (brawlerIds.size != brawlerIds.distinct().size) return null

        val minTrophies = allPlayers.minOfOrNull { it.brawler.trophies } ?: return null
        if (battleType == BattleType.SOLO_RANKED) {
            if (minTrophies < CollectionEventModeType.MIN_RANKED_RANK.value) return null
        } else {
            if (minTrophies < CollectionEventModeType.MIN_TROPHY) return null
        }

        val eventModeType = collectionEventModeSnapshot.find(eventModeBrawlStarsId) ?: return null
        if (!eventModeType.matches(battle.teams.map { it.size })) return null

        return when (eventModeType.resultType) {
            BattleEventModeResultType.RANK ->
                battle.battleRank?.let { battleRank ->
                    CollectionTargetBattle.Rank(battle, eventBrawlStarsId, eventModeBrawlStarsId, eventMap, mode, type, battleRank)
                }
            BattleEventModeResultType.RESULT ->
                battle.result?.let { result ->
                    CollectionTargetBattle.Result(battle, eventBrawlStarsId, eventModeBrawlStarsId, eventMap, mode, type, result)
                }
        }
    }

    /**
     * 순위형 통계 전투의 키. 전투 날짜(KST)가 [CollectionEventModeType.RANK_LOBBY_START_DATE] 이상이면
     * 로비의 모든 팀 태그로 만든 키라서, 어느 팀의 수집자가 넘겨도 로비 하나가 한 줄이 된다.
     * 그 앞은 수집자 팀의 태그로 만든 기존 키(`Battle.battleKey`)를 쓴다.
     *
     * 전적의 키(`Battle.battleKey`)는 바꾸지 않는다. 그 키는 전적 저장의 새 전투 판별에도 쓰인다.
     */
    private fun rankBattleKey(battle: Battle): String =
        if (battle.battleAt.toKoreaLocalDate() >= CollectionEventModeType.RANK_LOBBY_START_DATE) {
            BattleKeyEmbedded.create(battle.battleAt, battle.teams.flatten().map { it.brawlStarsTag }).value
        } else {
            battle.battleKey
        }

    private fun toStatsRankBattle(target: CollectionTargetBattle.Rank) =
        CollectionRankBattleEntity(
            battleKey = rankBattleKey(target.battle),
            battleAt = target.battle.battleAt,
            eventBrawlStarsId = target.eventBrawlStarsId,
            eventModeBrawlStarsId = target.eventModeBrawlStarsId,
            eventMap = target.eventMap,
            mode = target.mode,
            type = target.type,
            playerBrawlStarsTag = target.battle.playerBrawlStarsTag,
            battleRank = target.battleRank,
            teams = null,
            eventMode = target.battle.event?.modeBrawlStarsName ?: "",
            trophyChange = target.battle.trophyChange ?: 0,
        )

    private fun toStatsResultBattle(target: CollectionTargetBattle.Result) =
        CollectionResultBattleEntity(
            battleKey = target.battle.battleKey,
            battleAt = target.battle.battleAt,
            eventBrawlStarsId = target.eventBrawlStarsId,
            eventModeBrawlStarsId = target.eventModeBrawlStarsId,
            eventMap = target.eventMap,
            mode = target.mode,
            type = target.type,
            starPlayerBrawlStarsTag = target.battle.starPlayerBrawlStarsTag,
            playerBrawlStarsTag = target.battle.playerBrawlStarsTag,
            result = target.result,
            teams = null,
            eventMode = target.battle.event?.modeBrawlStarsName ?: "",
            trophyChange = target.battle.trophyChange ?: 0,
            duration = target.battle.duration ?: 0,
        )

    private fun toTeamPlayerRows(
        battle: Battle,
        battleDate: LocalDate,
        battleId: Long,
    ): List<CollectionBattleTeamPlayerRow> =
        battle.teams.flatMapIndexed { teamIdx, team ->
            team.mapIndexed { playerIdx, player ->
                CollectionBattleTeamPlayerRow(
                    battleDate = battleDate,
                    battleId = battleId,
                    teamIdx = teamIdx,
                    playerIdx = playerIdx,
                    brawlStarsTag = player.brawlStarsTag,
                    name = player.name,
                    brawlerBrawlStarsId = player.brawler.brawlStarsId,
                    brawlerName = player.brawler.name ?: "",
                    brawlerPower = player.brawler.power,
                    brawlerTrophies = player.brawler.trophies,
                    brawlerTrophyChange = player.brawler.trophyChange ?: 0,
                    stats = player.stats?.toRow(),
                    bannedBrawler = player.bannedBrawler?.toRow(),
                )
            }
        }

    private fun BattleTeamPlayerStats.toRow() =
        CollectionBattleTeamPlayerStatsEmbeddable(
            kills = kills,
            deaths = deaths,
            damageDealt = damageDealt,
            healing = healing,
            damageTaken = damageTaken,
            modeStat = modeStat?.let { CollectionBattleTeamPlayerModeStatEmbeddable(type = it.type, value = it.value) },
        )

    private fun BattleTeamPlayerBannedBrawler.toRow() =
        CollectionBattleTeamPlayerBannedBrawlerEmbeddable(
            brawlStarsId = brawlStarsId,
            name = name,
        )

    companion object {
        private const val BATTLE_MAX_AGE_DAYS = 7L
    }
}
