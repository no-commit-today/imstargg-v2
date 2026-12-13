package com.imstargg.infrastructure.db.core.test.fixture

import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionPlayerSnapshotBrawler
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionPlayerSnapshotEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionPlayerSnapshotProfileEmbeddable
import java.time.Instant

class CollectionPlayerSnapshotEntityFixture {
    private var collectionPlayerId: Long = 1L
    private var receivedAt: Instant = Instant.parse("2026-12-11T00:00:00Z")
    private var profile: CollectionPlayerSnapshotProfileEmbeddable = aProfile()
    private var brawlers: List<CollectionPlayerSnapshotBrawler> = listOf(aBrawler())

    companion object {
        fun aCollectionPlayerSnapshotEntity() = CollectionPlayerSnapshotEntityFixture()

        fun aProfile() =
            CollectionPlayerSnapshotProfileEmbeddable(
                name = "테스터",
                nameColor = "0xffffffff",
                iconBrawlStarsId = 28000000L,
                trophies = 54000,
                highestTrophies = 60000,
                expLevel = 300,
                expPoints = 123456,
                qualifiedFromChampionshipChallenge = true,
                victories3vs3 = 20000,
                victoriesSolo = 3000,
                victoriesDuo = 4000,
                bestRoboRumbleTime = 5,
                bestTimeAsBigBrawler = 6,
                totalPrestigeLevel = 7,
                fame = 8000,
                fameTierName = "Fame Tier",
                rankedSeasonId = 9,
                rankedRank = 18,
                rankedRankName = "Masters",
                rankedElo = 1800,
                highestSeasonRankedRank = 19,
                highestSeasonRankedRankName = "Legendary",
                highestSeasonRankedElo = 1900,
                highestAllTimeRankedRank = 20,
                highestAllTimeRankedRankName = "Pro",
                highestAllTimeRankedElo = 2000,
                clubBrawlStarsTag = "#CLUB1234",
                clubName = "테스트 클럽",
            )

        fun aBrawler(brawlerBrawlStarsId: Long = 16000000L) =
            CollectionPlayerSnapshotBrawler(
                brawlerBrawlStarsId = brawlerBrawlStarsId,
                power = 11,
                rank = 30,
                trophies = 800,
                highestTrophies = 900,
            )
    }

    fun withCollectionPlayerId(value: Long) = apply { collectionPlayerId = value }

    fun withReceivedAt(value: Instant) = apply { receivedAt = value }

    fun withProfile(value: CollectionPlayerSnapshotProfileEmbeddable) = apply { profile = value }

    fun withBrawlers(value: List<CollectionPlayerSnapshotBrawler>) = apply { brawlers = value }

    fun build() =
        CollectionPlayerSnapshotEntity.found(
            collectionPlayerId = collectionPlayerId,
            profile = profile,
            brawlers = brawlers,
            receivedAt = receivedAt,
        )
}
