package com.imstargg.core.application.brawlstars

import com.imstargg.core.domain.brawlstars.BrawlStarsId
import com.imstargg.core.domain.brawlstars.BrawlStarsTag
import com.imstargg.core.domain.brawlstars.ranking.BrawlerRanking
import com.imstargg.core.domain.brawlstars.ranking.ClubRanking
import com.imstargg.core.domain.brawlstars.ranking.PlayerRanking
import com.imstargg.core.domain.brawlstars.ranking.RankingPlayer
import com.imstargg.core.enums.Country
import com.imstargg.infrastructure.db.core.brawlstars.ranking.BrawlerRankingEntity
import com.imstargg.infrastructure.db.core.brawlstars.ranking.BrawlerRankingItemEntity
import com.imstargg.infrastructure.db.core.brawlstars.ranking.ClubRankingEntity
import com.imstargg.infrastructure.db.core.brawlstars.ranking.ClubRankingItemEntity
import com.imstargg.infrastructure.db.core.brawlstars.ranking.PlayerRankingEntity
import com.imstargg.infrastructure.db.core.brawlstars.ranking.PlayerRankingItemEntity
import com.imstargg.infrastructure.db.core.brawlstars.ranking.RankingEntityPlayer
import com.imstargg.infrastructure.db.core.brawlstars.ranking.repository.BrawlerRankingItemJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.ranking.repository.BrawlerRankingJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.ranking.repository.ClubRankingItemJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.ranking.repository.ClubRankingJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.ranking.repository.PlayerRankingItemJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.ranking.repository.PlayerRankingJpaRepository
import org.springframework.stereotype.Repository
import org.springframework.transaction.annotation.Transactional

@Repository
@Transactional(readOnly = true)
class RankingRepository(
    private val playerRankingJpaRepository: PlayerRankingJpaRepository,
    private val playerRankingItemJpaRepository: PlayerRankingItemJpaRepository,
    private val brawlerRankingJpaRepository: BrawlerRankingJpaRepository,
    private val brawlerRankingItemJpaRepository: BrawlerRankingItemJpaRepository,
    private val clubRankingJpaRepository: ClubRankingJpaRepository,
    private val clubRankingItemJpaRepository: ClubRankingItemJpaRepository,
    private val brawlStarsImageRepositoryWithCache: BrawlStarsImageRepositoryWithCache,
) {
    fun findPlayerRankings(country: Country): List<PlayerRanking> {
        val latestRanking =
            playerRankingJpaRepository
                .findTopByCountryOrderByCollectedAtDesc(country)
                ?: return emptyList()

        val latestItems =
            playerRankingItemJpaRepository
                .findAllByPlayerRanking(latestRanking)

        val previousRanking =
            playerRankingJpaRepository
                .findTopByCountryAndCollectedAtLessThanOrderByCollectedAtDesc(
                    country,
                    latestRanking.collectedAt,
                )

        val previousRankMap =
            previousRanking?.let { previous ->
                playerRankingItemJpaRepository
                    .findAllByPlayerRanking(previous)
                    .associate { it.player.brawlStarsTag to it.rank }
            } ?: emptyMap()

        val iconImageUrls = brawlStarsImageRepositoryWithCache.findPlayerIconImageUrls()
        return latestItems.map { item ->
            toPlayerRanking(
                entity = latestRanking,
                item = item,
                previousRankMap = previousRankMap,
                iconImageUrls = iconImageUrls,
            )
        }
    }

    fun findBrawlerRankings(
        country: Country,
        brawlerId: BrawlStarsId,
    ): List<BrawlerRanking> {
        val latestRanking =
            brawlerRankingJpaRepository
                .findTopByCountryAndBrawlerBrawlStarsIdOrderByCollectedAtDesc(
                    country,
                    brawlerId.value,
                ) ?: return emptyList()

        val latestItems =
            brawlerRankingItemJpaRepository
                .findAllByBrawlerRanking(latestRanking)

        val previousRanking =
            brawlerRankingJpaRepository
                .findTopByCountryAndBrawlerBrawlStarsIdAndCollectedAtLessThanOrderByCollectedAtDesc(
                    country,
                    brawlerId.value,
                    latestRanking.collectedAt,
                )

        val previousRankMap =
            previousRanking?.let { previous ->
                brawlerRankingItemJpaRepository
                    .findAllByBrawlerRanking(previous)
                    .associate { it.player.brawlStarsTag to it.rank }
            } ?: emptyMap()

        val iconImageUrls = brawlStarsImageRepositoryWithCache.findPlayerIconImageUrls()
        return latestItems.map { item ->
            toBrawlerRanking(
                entity = latestRanking,
                item = item,
                previousRankMap = previousRankMap,
                iconImageUrls = iconImageUrls,
            )
        }
    }

    fun findClubRankings(country: Country): List<ClubRanking> {
        val latestRanking =
            clubRankingJpaRepository
                .findTopByCountryOrderByCollectedAtDesc(country)
                ?: return emptyList()

        val latestItems =
            clubRankingItemJpaRepository
                .findAllByClubRanking(latestRanking)

        val previousRanking =
            clubRankingJpaRepository
                .findTopByCountryAndCollectedAtLessThanOrderByCollectedAtDesc(
                    country,
                    latestRanking.collectedAt,
                )

        val previousRankMap =
            previousRanking?.let { previous ->
                clubRankingItemJpaRepository
                    .findAllByClubRanking(previous)
                    .associate { it.brawlStarsTag to it.rank }
            } ?: emptyMap()

        val badgeImageUrls = brawlStarsImageRepositoryWithCache.findClubBadgeImageUrls()
        return latestItems.map { item ->
            toClubRanking(
                entity = latestRanking,
                item = item,
                previousRankMap = previousRankMap,
                badgeImageUrls = badgeImageUrls,
            )
        }
    }

    private fun calculateRankChange(
        currentRank: Int,
        previousRankMap: Map<String, Int>,
        key: String,
    ): Int? {
        val previousRank = previousRankMap[key] ?: return null
        return previousRank - currentRank
    }

    private fun toPlayerRanking(
        entity: PlayerRankingEntity,
        item: PlayerRankingItemEntity,
        previousRankMap: Map<String, Int>,
        iconImageUrls: Map<BrawlStarsId, String>,
    ) = PlayerRanking(
        country = entity.country,
        rank = item.rank,
        player = toRankingPlayer(item.player, iconImageUrls),
        trophies = item.trophies,
        rankChange = calculateRankChange(item.rank, previousRankMap, item.player.brawlStarsTag),
    )

    private fun toBrawlerRanking(
        entity: BrawlerRankingEntity,
        item: BrawlerRankingItemEntity,
        previousRankMap: Map<String, Int>,
        iconImageUrls: Map<BrawlStarsId, String>,
    ) = BrawlerRanking(
        country = entity.country,
        brawlerId = BrawlStarsId(entity.brawlerBrawlStarsId),
        rank = item.rank,
        player = toRankingPlayer(item.player, iconImageUrls),
        trophies = item.trophies,
        rankChange = calculateRankChange(item.rank, previousRankMap, item.player.brawlStarsTag),
    )

    private fun toClubRanking(
        entity: ClubRankingEntity,
        item: ClubRankingItemEntity,
        previousRankMap: Map<String, Int>,
        badgeImageUrls: Map<BrawlStarsId, String>,
    ) = ClubRanking(
        country = entity.country,
        tag = BrawlStarsTag(item.brawlStarsTag),
        name = item.name,
        badgeId = BrawlStarsId(item.badgeBrawlStarsId),
        badgeImageUrl = badgeImageUrls[BrawlStarsId(item.badgeBrawlStarsId)],
        trophies = item.trophies,
        rank = item.rank,
        memberCount = item.memberCount,
        rankChange = calculateRankChange(item.rank, previousRankMap, item.brawlStarsTag),
    )

    private fun toRankingPlayer(
        entity: RankingEntityPlayer,
        iconImageUrls: Map<BrawlStarsId, String>,
    ) = RankingPlayer(
        tag = BrawlStarsTag(entity.brawlStarsTag),
        name = entity.name,
        nameColor = entity.nameColor,
        iconId = BrawlStarsId(entity.iconBrawlStarsId),
        iconImageUrl = iconImageUrls[BrawlStarsId(entity.iconBrawlStarsId)],
        clubName = entity.clubName,
    )
}
