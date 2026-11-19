package com.imstargg.core.worker.application.stats

import com.imstargg.core.enums.BattleEventModeResultType
import com.imstargg.core.enums.BattleType
import com.imstargg.core.enums.EnumCodeType
import com.imstargg.core.enums.StatsEventModeType
import com.imstargg.core.enums.StatsTierRange
import com.imstargg.core.worker.domain.Battle
import com.imstargg.infrastructure.db.core.statistics.battle.StatsBattleTeamPlayerRow
import com.imstargg.infrastructure.db.core.statistics.battle.StatsBattleTeamPlayerTable
import com.imstargg.infrastructure.db.core.statistics.battle.StatsRankBattleEntity
import com.imstargg.infrastructure.db.core.statistics.battle.StatsResultBattleEntity
import com.imstargg.infrastructure.db.core.statistics.battle.repository.StatsBattleTeamPlayerJdbcRepository
import com.imstargg.infrastructure.db.core.statistics.battle.repository.StatsRankBattleJpaRepository
import com.imstargg.infrastructure.db.core.statistics.battle.repository.StatsResultBattleJpaRepository
import org.springframework.stereotype.Component
import org.springframework.transaction.annotation.Transactional
import java.time.Clock
import java.time.Duration
import java.time.LocalDate

@Component
class StatsBattleAggregateApplier(
    private val clock: Clock,
    private val statsRankBattleRepository: StatsRankBattleJpaRepository,
    private val statsResultBattleRepository: StatsResultBattleJpaRepository,
    private val statsBattleTeamPlayerRepository: StatsBattleTeamPlayerJdbcRepository,
    private val statsEventModeSnapshot: StatsEventModeSnapshot,
) {
    /**
     * 새 전투를 헤더와 팀원 행으로 저장한다.
     *
     * 테이블은 순위 헤더 → 순위 팀원 → 결과 헤더 → 결과 팀원 순서로만 건드린다(중복 키 조회 포함).
     * 파티션 관리 함수가 같은 순서로 배타 잠금을 잡으므로, 순서가 어긋나면 교착 상태가 날 수 있다.
     */
    @Transactional
    fun apply(battles: List<Battle>) {
        val aggregatableBattles = battles.filter { canAggregate(it) }

        // 순위형: 중복 키 조회 → 헤더 저장 → 팀원 행 insert
        val rankBattles =
            aggregatableBattles
                .filter { canCreateRankBattle(it) }
                .map { it to toStatsRankBattle(it) }
                .distinctBy { (_, entity) -> entity.battleKey }
        val existingRankBattleKeys =
            statsRankBattleRepository.findAllBattleKeysByStatsRankBattles(rankBattles.map { (_, entity) -> entity })
        val newRankBattles = rankBattles.filter { (_, entity) -> entity.battleKey !in existingRankBattleKeys }
        val savedRankBattles = statsRankBattleRepository.saveAll(newRankBattles.map { (_, entity) -> entity })
        statsBattleTeamPlayerRepository.saveAll(
            StatsBattleTeamPlayerTable.RANK,
            newRankBattles
                .zip(savedRankBattles) { (battle, _), saved ->
                    toTeamPlayerRows(battle, saved.battleDate, checkNotNull(saved.id))
                }.flatten(),
        )

        // 결과형: 순위형을 모두 마친 뒤 같은 순서로 한다
        val resultBattles =
            aggregatableBattles
                .filter { canCreateResultBattle(it) }
                .map { it to toStatsResultBattle(it) }
                .distinctBy { (_, entity) -> entity.battleKey }
        val existingResultBattleKeys =
            statsResultBattleRepository.findAllBattleKeysByStatsResultBattles(resultBattles.map { (_, entity) -> entity })
        val newResultBattles = resultBattles.filter { (_, entity) -> entity.battleKey !in existingResultBattleKeys }
        val savedResultBattles = statsResultBattleRepository.saveAll(newResultBattles.map { (_, entity) -> entity })
        statsBattleTeamPlayerRepository.saveAll(
            StatsBattleTeamPlayerTable.RESULT,
            newResultBattles
                .zip(savedResultBattles) { (battle, _), saved ->
                    toTeamPlayerRows(battle, saved.battleDate, checkNotNull(saved.id))
                }.flatten(),
        )
    }

    private fun canAggregate(battle: Battle): Boolean {
        val now = clock.instant()
        return battle.battleAt.isAfter(now.minus(Duration.ofDays(BATTLE_MAX_AGE_DAYS)))
    }

    /**
     * 통계로 수집할 수 있는 전투면 그 모드의 유형을 돌려주고, 아니면 null 을 돌려준다.
     *
     * 모드는 `battle.mode` 문자열이 아니라 `modeBrawlStarsId` 로만 판정한다.
     * 플레이어 한 명이 브롤러 여러 개를 낸 전투(듀얼 펼침)는 유형과 관계없이 거른다.
     * 펼침은 전적 표시용이고, 통계에서는 한 명의 브롤러들이 팀원으로 오해된다.
     *
     * battlelog 는 하키(45)를 `brawlBall`, 아레나(48)를 `siege` 로 보내는 등 문자열을 믿을 수 없다.
     */
    private fun findStatsEventModeType(battle: Battle): StatsEventModeType? {
        if (battle.brawlersExpanded) return null
        val event = battle.event ?: return null
        if (event.brawlStarsId == null || event.modeBrawlStarsId == null || event.map == null) return null
        if (battle.mode == null || battle.type == null) return null

        val battleType = EnumCodeType.findByCode<BattleType>(battle.type) ?: return null
        if (battleType == BattleType.FRIENDLY) return null

        val allPlayers = battle.teams.flatten()
        val brawlerIds = allPlayers.map { it.brawler.brawlStarsId }
        if (brawlerIds.size != brawlerIds.distinct().size) return null

        val minTrophies = allPlayers.minOfOrNull { it.brawler.trophies } ?: return null
        if (battleType == BattleType.SOLO_RANKED) {
            if (minTrophies < StatsTierRange.MIN_RANKED_RANK.value) return null
        } else {
            if (minTrophies < StatsTierRange.MIN_TROPHY) return null
        }

        val type = statsEventModeSnapshot.find(event.modeBrawlStarsId) ?: return null
        if (!type.matches(battle.teams.map { it.size })) return null
        return type
    }

    private fun canCreateRankBattle(battle: Battle): Boolean {
        if (battle.battleRank == null) return false
        return findStatsEventModeType(battle)?.resultType == BattleEventModeResultType.RANK
    }

    private fun canCreateResultBattle(battle: Battle): Boolean {
        if (battle.result == null) return false
        return findStatsEventModeType(battle)?.resultType == BattleEventModeResultType.RESULT
    }

    private fun toStatsRankBattle(battle: Battle) =
        StatsRankBattleEntity(
            battleKey = battle.battleKey,
            battleAt = battle.battleAt,
            eventBrawlStarsId = battle.event!!.brawlStarsId!!,
            eventModeBrawlStarsId = battle.event.modeBrawlStarsId!!,
            eventMap = battle.event.map!!,
            mode = battle.mode!!,
            type = battle.type!!,
            playerBrawlStarsTag = battle.playerBrawlStarsTag,
            battleRank = battle.battleRank!!,
            teams = null,
            eventMode = battle.event.modeBrawlStarsName ?: "",
            trophyChange = battle.trophyChange ?: 0,
        )

    private fun toStatsResultBattle(battle: Battle) =
        StatsResultBattleEntity(
            battleKey = battle.battleKey,
            battleAt = battle.battleAt,
            eventBrawlStarsId = battle.event!!.brawlStarsId!!,
            eventModeBrawlStarsId = battle.event.modeBrawlStarsId!!,
            eventMap = battle.event.map!!,
            mode = battle.mode!!,
            type = battle.type!!,
            starPlayerBrawlStarsTag = battle.starPlayerBrawlStarsTag,
            playerBrawlStarsTag = battle.playerBrawlStarsTag,
            result = battle.result!!,
            teams = null,
            eventMode = battle.event.modeBrawlStarsName ?: "",
            trophyChange = battle.trophyChange ?: 0,
            duration = battle.duration ?: 0,
        )

    /** teamIdx·playerIdx 는 도메인 teams 안의 위치다. 값은 받은 그대로 넣고 null 만 빈 문자열이나 0 으로 둔다. */
    private fun toTeamPlayerRows(
        battle: Battle,
        battleDate: LocalDate,
        battleId: Long,
    ): List<StatsBattleTeamPlayerRow> =
        battle.teams.flatMapIndexed { teamIdx, team ->
            team.mapIndexed { playerIdx, player ->
                StatsBattleTeamPlayerRow(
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
                    statsKills = player.stats.kills,
                    statsDeaths = player.stats.deaths,
                    statsDamageDealt = player.stats.damageDealt,
                    statsHealing = player.stats.healing,
                    statsDamageTaken = player.stats.damageTaken,
                    statsModeStatType = player.stats.modeStatType,
                    statsModeStatValue = player.stats.modeStatValue,
                    bannedBrawlerBrawlStarsId = player.bannedBrawler.brawlStarsId,
                    bannedBrawlerName = player.bannedBrawler.name,
                )
            }
        }

    companion object {
        private const val BATTLE_MAX_AGE_DAYS = 7L
    }
}
