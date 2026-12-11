package com.imstargg.worker.brawlstars.implement.collection

import com.imstargg.client.brawlstars.response.BrawlerStatResponse
import com.imstargg.client.brawlstars.response.PlayerResponse
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionPlayerSnapshotBrawler
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionPlayerSnapshotEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionPlayerSnapshotGear
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionPlayerSnapshotProfileEmbeddable
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionPlayerSnapshotJpaRepository
import com.imstargg.worker.brawlstars.domain.collection.CollectionPlayerSnapshotWrite
import org.springframework.stereotype.Component
import org.springframework.transaction.annotation.Transactional
import java.time.Instant

/**
 * 스냅샷 줄 하나를 쓴다. 줄이 없으면 넣고 있으면 고친다. 공식 API 응답은 받은 그대로 옮긴다(이름 없는 값은 null).
 */
@Component
class CollectionPlayerSnapshotWriter(
    private val snapshotRepository: CollectionPlayerSnapshotJpaRepository,
) {
    @Transactional
    fun writeFound(
        collectionPlayerId: Long,
        response: PlayerResponse,
        receivedAt: Instant,
    ): CollectionPlayerSnapshotWrite {
        val profile = response.toProfile()
        val brawlers = response.brawlers.map { it.toSnapshotBrawler() }
        val existing = snapshotRepository.findById(collectionPlayerId).orElse(null)
        if (existing == null) {
            snapshotRepository.save(
                CollectionPlayerSnapshotEntity.found(
                    collectionPlayerId = collectionPlayerId,
                    profile = profile,
                    brawlers = brawlers,
                    receivedAt = receivedAt,
                ),
            )
            return CollectionPlayerSnapshotWrite(inserted = true, previousReceivedAt = null)
        }
        val previousReceivedAt = existing.receivedAt
        existing.updateFound(profile = profile, brawlers = brawlers, receivedAt = receivedAt)
        return CollectionPlayerSnapshotWrite(inserted = false, previousReceivedAt = previousReceivedAt)
    }

    @Transactional
    fun writeNotFound(
        collectionPlayerId: Long,
        receivedAt: Instant,
    ): CollectionPlayerSnapshotWrite {
        val existing = snapshotRepository.findById(collectionPlayerId).orElse(null)
        if (existing == null) {
            snapshotRepository.save(CollectionPlayerSnapshotEntity.notFound(collectionPlayerId, receivedAt))
            return CollectionPlayerSnapshotWrite(inserted = true, previousReceivedAt = null)
        }
        val previousReceivedAt = existing.receivedAt
        existing.markNotFound(receivedAt)
        return CollectionPlayerSnapshotWrite(inserted = false, previousReceivedAt = previousReceivedAt)
    }
}

private fun PlayerResponse.toProfile() =
    CollectionPlayerSnapshotProfileEmbeddable(
        name = name,
        nameColor = nameColor,
        iconBrawlStarsId = icon.id,
        trophies = trophies,
        highestTrophies = highestTrophies,
        expLevel = expLevel,
        expPoints = expPoints,
        qualifiedFromChampionshipChallenge = isQualifiedFromChampionshipChallenge,
        victories3vs3 = victories3vs3,
        victoriesSolo = victoriesSolo,
        victoriesDuo = victoriesDuo,
        bestRoboRumbleTime = bestRoboRumbleTime,
        bestTimeAsBigBrawler = bestTimeAsBigBrawler,
        totalPrestigeLevel = totalPrestigeLevel,
        fame = fame,
        fameTierName = fameTierName,
        rankedSeasonId = rankedSeasonId,
        rankedRank = rankedRank,
        rankedRankName = rankedRankName,
        rankedElo = rankedElo,
        highestSeasonRankedRank = highestSeasonRankedRank,
        highestSeasonRankedRankName = highestSeasonRankedRankName,
        highestSeasonRankedElo = highestSeasonRankedElo,
        highestAllTimeRankedRank = highestAllTimeRankedRank,
        highestAllTimeRankedRankName = highestAllTimeRankedRankName,
        highestAllTimeRankedElo = highestAllTimeRankedElo,
        clubBrawlStarsTag = club?.tag,
        clubName = club?.name,
    )

private fun BrawlerStatResponse.toSnapshotBrawler() =
    CollectionPlayerSnapshotBrawler(
        brawlerBrawlStarsId = id,
        power = power,
        rank = rank,
        trophies = trophies,
        highestTrophies = highestTrophies,
        prestigeLevel = prestigeLevel,
        currentWinStreak = currentWinStreak,
        maxWinStreak = maxWinStreak,
        skinBrawlStarsId = skin?.id,
        buffyHyperCharge = buffies.hyperCharge,
        buffyGadget = buffies.gadget,
        buffyStarPower = buffies.starPower,
        gadgetBrawlStarsIds = gadgets.map { it.id },
        starPowerBrawlStarsIds = starPowers.map { it.id },
        hyperChargeBrawlStarsIds = hyperCharges.map { it.id },
        gears = gears.map { CollectionPlayerSnapshotGear(brawlStarsId = it.id, level = it.level) },
    )
