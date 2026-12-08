package com.imstargg.infrastructure.db.core.test.fixture

import com.imstargg.core.enums.Country
import com.imstargg.infrastructure.db.core.brawlstars.ranking.PlayerRankingEntity
import com.imstargg.infrastructure.db.core.brawlstars.ranking.PlayerRankingItemEntity
import com.imstargg.infrastructure.db.core.brawlstars.ranking.RankingPlayerEmbeddable
import java.time.Instant

class PlayerRankingEntityFixture {
    private var country: Country = Country.GLOBAL
    private var collectedAt: Instant = Instant.now()

    companion object {
        fun aPlayerRankingEntity() = PlayerRankingEntityFixture()
    }

    fun withCountry(value: Country) = apply { country = value }

    fun withCollectedAt(value: Instant) = apply { collectedAt = value }

    fun build() =
        PlayerRankingEntity(
            country = country,
            collectedAt = collectedAt,
        )
}

class PlayerRankingItemEntityFixture {
    private var playerRanking: PlayerRankingEntity? = null
    private var rank: Int = 1
    private var player: RankingPlayerEmbeddable = defaultRankingPlayerEmbeddable()
    private var trophies: Int = 50000

    companion object {
        fun aPlayerRankingItemEntity() = PlayerRankingItemEntityFixture()

        fun defaultRankingPlayerEmbeddable() =
            RankingPlayerEmbeddable(
                brawlStarsTag = "#TEST12345",
                name = "테스트플레이어",
                nameColor = "0xffffffff",
                iconBrawlStarsId = 28000000L,
                clubName = "테스트클럽",
            )
    }

    fun withPlayerRanking(value: PlayerRankingEntity) = apply { playerRanking = value }

    fun withRank(value: Int) = apply { rank = value }

    fun withPlayer(value: RankingPlayerEmbeddable) = apply { player = value }

    fun withTrophies(value: Int) = apply { trophies = value }

    fun build(): PlayerRankingItemEntity {
        requireNotNull(playerRanking) { "playerRanking must be set" }
        return PlayerRankingItemEntity(
            playerRanking = playerRanking!!,
            rank = rank,
            player = player,
            trophies = trophies,
        )
    }
}
