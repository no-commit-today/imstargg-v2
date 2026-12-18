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
import com.imstargg.worker.brawlstars.domain.collection.CollectionBattleFilterCounts
import com.imstargg.worker.brawlstars.domain.collection.CollectionBattleFilterReason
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
    /**
     * 새로 넣은 헤더 수(순위형 + 결과형)와 수집 필터의 수를 돌려준다. 넣은 수에는 걸러진 것과 이미 있던 것을 세지 않는다.
     * 수는 돌려주기만 하고 어디에도 쌓지 않는다 — 재시도가 이 메서드를 다시 불러도 마지막 시도의 수만 남는다.
     */
    @Transactional
    fun apply(battles: List<Battle>): CollectionBattleAggregateResult {
        val now = clock.instant()
        val decisions = battles.map { filter(it, now) }
        val targetBattles = decisions.filterIsInstance<FilterDecision.Target>().map { it.battle }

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
            newRankBattles.flatMap { (target, entity) ->
                toTeamPlayerRows(battle = target.battle, battleDate = entity.battleDate, battleId = checkNotNull(entity.id))
            },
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
            newResultBattles.flatMap { (target, entity) ->
                toTeamPlayerRows(battle = target.battle, battleDate = entity.battleDate, battleId = checkNotNull(entity.id))
            },
        )
        return CollectionBattleAggregateResult(
            insertedCount = newRankBattles.size + newResultBattles.size,
            filterCounts =
                CollectionBattleFilterCounts(
                    targetRankBattles = targetBattles.count { it is CollectionTargetBattle.Rank }.toLong(),
                    targetResultBattles = targetBattles.count { it is CollectionTargetBattle.Result }.toLong(),
                    filteredBattles =
                        decisions
                            .filterIsInstance<FilterDecision.Filtered>()
                            .groupingBy { it.filtered }
                            .eachCount()
                            .mapValues { (_, count) -> count.toLong() },
                ),
        )
    }

    /**
     * 수집 필터. 통계로 수집할 전투면 수집에 쓰는 값을 non-null 로 담은 대상을, 아니면 처음 걸린 이유와 결과 유형을 돌려준다.
     * 수집 조건은 모두 여기서만 판정한다. 이유의 차례는 [CollectionBattleFilterReason] 과 같다.
     *
     * 모드는 `battle.mode` 문자열이 아니라 `modeBrawlStarsId` 로만 판정한다.
     * battlelog 는 하키(45)를 `brawlBall`, 아레나(48)를 `siege` 로 보내는 등 문자열을 믿을 수 없다.
     * 플레이어 한 명이 브롤러 여러 개를 낸 전투(듀얼 펼침)는 유형과 관계없이 거른다.
     * 펼침은 전적 표시용이고, 통계에서는 한 명의 브롤러들이 팀원으로 오해된다.
     * 친선전(FRIENDLY)은 통계 대상이 아니다.
     *
     * 거른 전투의 결과 유형은 판정 차례와 상관없이 모드 ID 로 수집 모드 목록에서 찾는다 — 모드보다 먼저 판정하는
     * 이유(트로피 하한 등)로 거른 쇼다운도 순위형으로 센다. 모드 ID 가 없거나 목록에 없으면 모름(null)이다.
     */
    private fun filter(
        battle: Battle,
        now: Instant,
    ): FilterDecision {
        val eventModeType = battle.event?.modeBrawlStarsId?.let { collectionEventModeSnapshot.find(it) }
        val filtered = { reason: CollectionBattleFilterReason -> FilterDecision.Filtered(eventModeType?.resultType, reason) }

        if (!battle.battleAt.isAfter(now.minus(Duration.ofDays(BATTLE_MAX_AGE_DAYS)))) return filtered(CollectionBattleFilterReason.AGE)
        if (battle.brawlersExpanded) return filtered(CollectionBattleFilterReason.EXPANDED)
        val event = battle.event ?: return filtered(CollectionBattleFilterReason.MISSING_EVENT)
        val eventBrawlStarsId = event.brawlStarsId ?: return filtered(CollectionBattleFilterReason.MISSING_EVENT)
        val eventModeBrawlStarsId = event.modeBrawlStarsId ?: return filtered(CollectionBattleFilterReason.MISSING_EVENT)
        val eventMap = event.map ?: return filtered(CollectionBattleFilterReason.MISSING_EVENT)
        val mode = battle.mode ?: return filtered(CollectionBattleFilterReason.MISSING_EVENT)
        val type = battle.type ?: return filtered(CollectionBattleFilterReason.MISSING_EVENT)

        val battleType = EnumCodeType.findByCode<BattleType>(type) ?: return filtered(CollectionBattleFilterReason.MISSING_EVENT)
        if (battleType == BattleType.FRIENDLY) return filtered(CollectionBattleFilterReason.FRIENDLY)

        val allPlayers = battle.teams.flatten()
        val brawlerIds = allPlayers.map { it.brawler.brawlStarsId }
        if (brawlerIds.size != brawlerIds.distinct().size) return filtered(CollectionBattleFilterReason.DUPLICATE_BRAWLER)

        val minTrophies = allPlayers.minOfOrNull { it.brawler.trophies } ?: return filtered(CollectionBattleFilterReason.MISSING_EVENT)
        val minAllowedTrophies =
            if (battleType == BattleType.SOLO_RANKED) CollectionEventModeType.MIN_RANKED_RANK.value else CollectionEventModeType.MIN_TROPHY
        if (minTrophies < minAllowedTrophies) return filtered(CollectionBattleFilterReason.MIN_TROPHY)

        if (eventModeType == null) return filtered(CollectionBattleFilterReason.MISSING_MODE)
        if (!eventModeType.matches(battle.teams.map { it.size })) return filtered(CollectionBattleFilterReason.TEAM_MISMATCH)

        val target =
            when (eventModeType.resultType) {
                BattleEventModeResultType.RANK ->
                    battle.battleRank?.let { battleRank ->
                        CollectionTargetBattle.Rank(
                            battle = battle,
                            eventBrawlStarsId = eventBrawlStarsId,
                            eventModeBrawlStarsId = eventModeBrawlStarsId,
                            eventMap = eventMap,
                            mode = mode,
                            type = type,
                            battleRank = battleRank,
                        )
                    }
                BattleEventModeResultType.RESULT ->
                    battle.result?.let { result ->
                        CollectionTargetBattle.Result(
                            battle = battle,
                            eventBrawlStarsId = eventBrawlStarsId,
                            eventModeBrawlStarsId = eventModeBrawlStarsId,
                            eventMap = eventMap,
                            mode = mode,
                            type = type,
                            result = result,
                        )
                    }
            }
        return target?.let { FilterDecision.Target(it) } ?: filtered(CollectionBattleFilterReason.MISSING_RESULT)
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

    /** 수집 필터 한 번의 판정: 대상이거나, 거른 칸이다. */
    private sealed interface FilterDecision {
        class Target(
            val battle: CollectionTargetBattle,
        ) : FilterDecision

        class Filtered(
            val filtered: CollectionBattleFilterCounts.Filtered,
        ) : FilterDecision {
            constructor(
                resultType: BattleEventModeResultType?,
                reason: CollectionBattleFilterReason,
            ) : this(CollectionBattleFilterCounts.Filtered(resultType, reason))
        }
    }

    companion object {
        private const val BATTLE_MAX_AGE_DAYS = 7L
    }
}
