package com.imstargg.batch.statistics.implement.ownership

import com.imstargg.batch.statistics.domain.ownership.PlayerBrawlerOwnershipSnapshot
import com.imstargg.batch.support.querydsl.forEachKeysetPage
import com.imstargg.core.enums.PlayerStatus
import com.imstargg.infrastructure.db.core.brawlstars.collection.QCollectionPlayerEntity.Companion.collectionPlayerEntity
import com.imstargg.infrastructure.db.core.brawlstars.player.QPlayerBrawlerBuffyEntity.Companion.playerBrawlerBuffyEntity
import com.imstargg.infrastructure.db.core.brawlstars.player.QPlayerBrawlerEntity.Companion.playerBrawlerEntity
import com.imstargg.infrastructure.db.core.brawlstars.player.QPlayerBrawlerGadgetEntity.Companion.playerBrawlerGadgetEntity
import com.imstargg.infrastructure.db.core.brawlstars.player.QPlayerBrawlerGearEntity.Companion.playerBrawlerGearEntity
import com.imstargg.infrastructure.db.core.brawlstars.player.QPlayerBrawlerHyperChargeEntity.Companion.playerBrawlerHyperChargeEntity
import com.imstargg.infrastructure.db.core.brawlstars.player.QPlayerBrawlerStarPowerEntity.Companion.playerBrawlerStarPowerEntity
import com.imstargg.infrastructure.db.core.brawlstars.player.QPlayerEntity.Companion.playerEntity
import com.querydsl.jpa.impl.JPAQueryFactory
import jakarta.persistence.EntityManagerFactory
import org.springframework.stereotype.Component

/**
 * 등록된 플레이어(player, ACTIVE)를 키셋으로 순회하며, 페이지의 태그(최대 [PAGE_SIZE]개) 가운데
 * 수집 대상 플레이어 풀(stats_player)에 있고 통계 대상으로 표시된(`statsTarget`) 태그만 남겨
 * player_brawler 와 아이템 5종을 조회해 소유 스냅샷을 만든다. 모집단은 "표시된 풀 ∩ 등록된 플레이어"다.
 *
 * 순회는 수가 적은 player 쪽(약 100명)에서 시작한다. 풀(천만 줄 단위)은 다 돌지 않고 페이지의 태그로만 찾는다.
 *
 * player 가 ACTIVE 인 경우만 읽는다. `/players` 404 로 삭제된 계정도 stats_player 행은 남으므로
 * 순회와 player 조인마다 status 를 건다. stats_player.status 로는 거르지 않는다 — battlelog 만 숨긴 계정의
 * 프로필은 정상이라 소유 통계에 들어가야 한다.
 *
 * 아이템 조회는 player_brawler id 목록(IN, 페이지당 최대 수만 개)이 아니라
 * 플레이어 태그 join(IN 크기 ≤ 페이지 크기) 으로 필터한다.
 * 아이템 5종의 조회 반복은 의도된 명시성이다 (`docs/superpowers/specs/2026-05-22-core-batch-stats-flatten-design.md`).
 */
@Component
class BrawlerItemOwnershipStatsReader(
    private val entityManagerFactory: EntityManagerFactory,
) {
    fun read(consume: (List<PlayerBrawlerOwnershipSnapshot>) -> Unit): Long {
        entityManagerFactory.createEntityManager().use { em ->
            val queryFactory = JPAQueryFactory(em)
            var totalRead = 0L
            forEachKeysetPage(
                entityManager = em,
                pageSize = PAGE_SIZE,
                idPath = playerEntity.id,
                idOf = { it.get(playerEntity.id)!! },
                baseQuery = {
                    it
                        .select(playerEntity.id, playerEntity.brawlStarsTag)
                        .from(playerEntity)
                        .where(playerEntity.status.eq(PlayerStatus.ACTIVE))
                },
            ) { players ->
                val targetTags = findStatsTargetTags(queryFactory, players.map { it.get(playerEntity.brawlStarsTag)!! })
                totalRead += targetTags.size
                if (targetTags.isEmpty()) return@forEachKeysetPage
                val snapshots = findSnapshots(queryFactory, targetTags)
                if (snapshots.isNotEmpty()) {
                    consume(snapshots)
                }
            }
            return totalRead
        }
    }

    private fun findStatsTargetTags(
        queryFactory: JPAQueryFactory,
        tags: List<String>,
    ): List<String> =
        queryFactory
            .select(collectionPlayerEntity.brawlStarsTag)
            .from(collectionPlayerEntity)
            .where(collectionPlayerEntity.brawlStarsTag.`in`(tags), collectionPlayerEntity.statsTarget.isTrue)
            .fetch()

    private fun findSnapshots(
        queryFactory: JPAQueryFactory,
        tags: List<String>,
    ): List<PlayerBrawlerOwnershipSnapshot> {
        val playerBrawlerRows =
            queryFactory
                .select(
                    playerBrawlerEntity.id,
                    playerBrawlerEntity.brawlerBrawlStarsId,
                    playerBrawlerEntity.trophies,
                ).from(playerBrawlerEntity)
                .join(playerBrawlerEntity.player, playerEntity)
                .where(playerEntity.brawlStarsTag.`in`(tags), playerEntity.status.eq(PlayerStatus.ACTIVE))
                .fetch()

        if (playerBrawlerRows.isEmpty()) return emptyList()

        val gearIdsByPlayerBrawlerId =
            queryFactory
                .select(playerBrawlerGearEntity.playerBrawler.id, playerBrawlerGearEntity.gearBrawlStarsId)
                .from(playerBrawlerGearEntity)
                .join(playerBrawlerGearEntity.playerBrawler, playerBrawlerEntity)
                .join(playerBrawlerEntity.player, playerEntity)
                .where(playerEntity.brawlStarsTag.`in`(tags), playerEntity.status.eq(PlayerStatus.ACTIVE))
                .fetch()
                .groupBy(
                    keySelector = { it.get(playerBrawlerGearEntity.playerBrawler.id)!! },
                    valueTransform = { it.get(playerBrawlerGearEntity.gearBrawlStarsId)!! },
                )
        val gadgetIdsByPlayerBrawlerId =
            queryFactory
                .select(playerBrawlerGadgetEntity.playerBrawler.id, playerBrawlerGadgetEntity.gadgetBrawlStarsId)
                .from(playerBrawlerGadgetEntity)
                .join(playerBrawlerGadgetEntity.playerBrawler, playerBrawlerEntity)
                .join(playerBrawlerEntity.player, playerEntity)
                .where(playerEntity.brawlStarsTag.`in`(tags), playerEntity.status.eq(PlayerStatus.ACTIVE))
                .fetch()
                .groupBy(
                    keySelector = { it.get(playerBrawlerGadgetEntity.playerBrawler.id)!! },
                    valueTransform = { it.get(playerBrawlerGadgetEntity.gadgetBrawlStarsId)!! },
                )
        val starPowerIdsByPlayerBrawlerId =
            queryFactory
                .select(
                    playerBrawlerStarPowerEntity.playerBrawler.id,
                    playerBrawlerStarPowerEntity.starPowerBrawlStarsId,
                ).from(playerBrawlerStarPowerEntity)
                .join(playerBrawlerStarPowerEntity.playerBrawler, playerBrawlerEntity)
                .join(playerBrawlerEntity.player, playerEntity)
                .where(playerEntity.brawlStarsTag.`in`(tags), playerEntity.status.eq(PlayerStatus.ACTIVE))
                .fetch()
                .groupBy(
                    keySelector = { it.get(playerBrawlerStarPowerEntity.playerBrawler.id)!! },
                    valueTransform = { it.get(playerBrawlerStarPowerEntity.starPowerBrawlStarsId)!! },
                )
        val hyperChargeIdsByPlayerBrawlerId =
            queryFactory
                .select(
                    playerBrawlerHyperChargeEntity.playerBrawler.id,
                    playerBrawlerHyperChargeEntity.hyperChargeBrawlStarsId,
                ).from(playerBrawlerHyperChargeEntity)
                .join(playerBrawlerHyperChargeEntity.playerBrawler, playerBrawlerEntity)
                .join(playerBrawlerEntity.player, playerEntity)
                .where(playerEntity.brawlStarsTag.`in`(tags), playerEntity.status.eq(PlayerStatus.ACTIVE))
                .fetch()
                .groupBy(
                    keySelector = { it.get(playerBrawlerHyperChargeEntity.playerBrawler.id)!! },
                    valueTransform = { it.get(playerBrawlerHyperChargeEntity.hyperChargeBrawlStarsId)!! },
                )
        val buffyTypesByPlayerBrawlerId =
            queryFactory
                .select(playerBrawlerBuffyEntity.playerBrawler.id, playerBrawlerBuffyEntity.buffyType)
                .from(playerBrawlerBuffyEntity)
                .join(playerBrawlerBuffyEntity.playerBrawler, playerBrawlerEntity)
                .join(playerBrawlerEntity.player, playerEntity)
                .where(playerEntity.brawlStarsTag.`in`(tags), playerEntity.status.eq(PlayerStatus.ACTIVE))
                .fetch()
                .groupBy(
                    keySelector = { it.get(playerBrawlerBuffyEntity.playerBrawler.id)!! },
                    valueTransform = { it.get(playerBrawlerBuffyEntity.buffyType)!! },
                )

        return playerBrawlerRows.mapNotNull { row ->
            val playerBrawlerId = row.get(playerBrawlerEntity.id) ?: return@mapNotNull null
            PlayerBrawlerOwnershipSnapshot(
                playerBrawlerId = playerBrawlerId,
                brawlerBrawlStarsId = row.get(playerBrawlerEntity.brawlerBrawlStarsId)!!,
                trophies = row.get(playerBrawlerEntity.trophies)!!,
                gearBrawlStarsIds = gearIdsByPlayerBrawlerId[playerBrawlerId].orEmpty(),
                gadgetBrawlStarsIds = gadgetIdsByPlayerBrawlerId[playerBrawlerId].orEmpty(),
                starPowerBrawlStarsIds = starPowerIdsByPlayerBrawlerId[playerBrawlerId].orEmpty(),
                hyperChargeBrawlStarsIds = hyperChargeIdsByPlayerBrawlerId[playerBrawlerId].orEmpty(),
                buffyTypes = buffyTypesByPlayerBrawlerId[playerBrawlerId].orEmpty(),
            )
        }
    }

    companion object {
        private const val PAGE_SIZE = 1000L
    }
}
