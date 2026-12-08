package com.imstargg.infrastructure.db.core.statistics.repository

import com.imstargg.infrastructure.db.core.brawlstars.battle.QBattleEntity.Companion.battleEntity
import com.imstargg.infrastructure.db.core.brawlstars.battle.QBattleTeamPlayerEntity.Companion.battleTeamPlayerEntity
import com.querydsl.jpa.impl.JPAQueryFactory
import jakarta.persistence.EntityManager
import org.springframework.stereotype.Repository
import java.time.Instant

/** 플레이어 전투(brawlstars 의 `battle`·`battle_team_player`)를 읽어 플레이어 브롤러 통계로 모은다. 읽기만 한다. */
@Repository
class PlayerBrawlerResultQueryRepository(
    entityManager: EntityManager,
) {
    private val queryFactory = JPAQueryFactory(entityManager)

    /**
     * 한 플레이어가 [startAt, endAt) 기간에 치른 [battleTypeCode] 배틀을, 본인이 사용한 브롤러와 결과별로 집계한다.
     *
     * 시즌 경계는 자정이 아닌 시각(18:00 KST)이라 LocalDate 가 아닌 시즌의 실제 시각(Instant startAt/endAt)으로 거른다.
     *
     * 본인 브롤러는 battle_team_player.brawlstars_tag == playerTag 조인으로 격리하고,
     * 배틀 소유는 battle.player_id == playerId 로 한정한다.
     *
     * 경계는 반열림 [startAt, endAt). RANKED 는 BrawlPassSeason.of() 와 같은 판정이나, SOLO_RANKED 는
     * endAt 포함 + 시즌 간 ~24h 공백이라, RankedSeason.of() 는 그 경계 배틀(공백 구간·정확히
     * endAt 순간)까지 시즌에 귀속시키지만, 이 쿼리는 경계 배틀을 제외한다 — 의도된 결정(#38, 경쟁전은 공백
     * 구간 플레이가 없어 실질 차이 없음).
     */
    fun aggregatePlayerBrawlerResults(
        playerId: Long,
        playerTag: String,
        battleTypeCode: String,
        startAt: Instant,
        endAt: Instant,
    ): List<PlayerBrawlerResultProjection> {
        val brawlerId = battleTeamPlayerEntity.brawler.brawlStarsId
        val result = battleEntity.result
        val count = battleTeamPlayerEntity.id.count()

        return queryFactory
            .select(brawlerId, result, count)
            .from(battleTeamPlayerEntity)
            .join(battleTeamPlayerEntity.battle, battleEntity)
            .where(
                battleEntity.player.id.eq(playerId),
                battleTeamPlayerEntity.brawlStarsTag.eq(playerTag),
                battleEntity.type.eq(battleTypeCode),
                battleEntity.battleAt.goe(startAt),
                battleEntity.battleAt.lt(endAt),
                battleEntity.result.isNotNull,
            ).groupBy(brawlerId, result)
            .fetch()
            .map { tuple ->
                PlayerBrawlerResultProjection(
                    brawlerBrawlStarsId = tuple[brawlerId]!!,
                    result = tuple[result]!!,
                    count = tuple[count]!!,
                )
            }
    }
}
