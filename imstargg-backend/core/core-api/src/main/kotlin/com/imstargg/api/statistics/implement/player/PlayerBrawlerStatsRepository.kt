package com.imstargg.api.statistics.implement.player

import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.api.brawlstars.domain.BrawlStarsTag
import com.imstargg.api.statistics.domain.ResultCount
import com.imstargg.api.statistics.domain.player.PlayerBrawlerStats
import com.imstargg.api.statistics.domain.player.PlayerBrawlerStatsItem
import com.imstargg.core.enums.BattleResult
import com.imstargg.core.enums.BattleType
import com.imstargg.core.enums.EnumCodeType
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.PlayerJpaRepository
import com.imstargg.infrastructure.db.core.statistics.repository.PlayerBrawlerResultQueryRepository
import com.imstargg.support.datetime.toKoreaLocalDate
import org.springframework.stereotype.Repository
import org.springframework.transaction.annotation.Transactional
import java.time.Instant

@Repository
@Transactional(readOnly = true)
class PlayerBrawlerStatsRepository(
    private val playerJpaRepository: PlayerJpaRepository,
    private val playerBrawlerResultQueryRepository: PlayerBrawlerResultQueryRepository,
) {
    fun compute(
        playerTag: BrawlStarsTag,
        battleType: BattleType,
        startAt: Instant,
        endAt: Instant,
    ): PlayerBrawlerStats {
        val playerId = playerJpaRepository.findByBrawlStarsTag(playerTag.value)?.id
        val items =
            if (playerId == null) {
                emptyList()
            } else {
                aggregate(playerId = playerId, playerTag = playerTag.value, battleType = battleType, startAt = startAt, endAt = endAt)
            }
        return PlayerBrawlerStats(
            playerTag = playerTag,
            battleType = battleType,
            startBattleDate = startAt.toKoreaLocalDate(),
            endBattleDate = endAt.toKoreaLocalDate(),
            items = items,
        )
    }

    private fun aggregate(
        playerId: Long,
        playerTag: String,
        battleType: BattleType,
        startAt: Instant,
        endAt: Instant,
    ): List<PlayerBrawlerStatsItem> =
        playerBrawlerResultQueryRepository
            .aggregatePlayerBrawlerResults(
                playerId = playerId,
                playerTag = playerTag,
                battleTypeCode = battleType.code,
                startAt = startAt,
                endAt = endAt,
            ).groupBy { it.brawlerBrawlStarsId }
            .map { (brawlerId, rows) ->
                var victory = 0L
                var defeat = 0L
                var draw = 0L
                rows.forEach { row ->
                    when (EnumCodeType.findByCode<BattleResult>(row.result)) {
                        BattleResult.VICTORY -> victory += row.count
                        BattleResult.DEFEAT -> defeat += row.count
                        BattleResult.DRAW -> draw += row.count
                        null -> {}
                    }
                }
                PlayerBrawlerStatsItem(
                    brawlerId = BrawlStarsId(brawlerId),
                    resultCount = ResultCount(victoryCount = victory, defeatCount = defeat, drawCount = draw),
                )
            }
}
