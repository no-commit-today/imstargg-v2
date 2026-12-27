package com.imstargg.batch.brawlstars.implement.profile

import com.imstargg.core.enums.Country
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.ClubJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.PlayerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.ranking.repository.BrawlerRankingItemJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.ranking.repository.BrawlerRankingJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.ranking.repository.ClubRankingItemJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.ranking.repository.ClubRankingJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.ranking.repository.PlayerRankingItemJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.ranking.repository.PlayerRankingJpaRepository
import org.springframework.stereotype.Component

/**
 * 국가마다 가장 최근에 수집한 랭킹에서 아직 저장되지 않은 태그를 고른다. 삭제 상태인 줄도 저장된 것으로 본다.
 *
 * 먼저 받을 것부터 준다: 국가는 [Country] 차례(글로벌이 처음), 그 안은 순위 차례.
 */
@Component
class RankingProfileTargetReader(
    private val clubRankingJpaRepository: ClubRankingJpaRepository,
    private val clubRankingItemJpaRepository: ClubRankingItemJpaRepository,
    private val playerRankingJpaRepository: PlayerRankingJpaRepository,
    private val playerRankingItemJpaRepository: PlayerRankingItemJpaRepository,
    private val brawlerRankingJpaRepository: BrawlerRankingJpaRepository,
    private val brawlerRankingItemJpaRepository: BrawlerRankingItemJpaRepository,
    private val clubJpaRepository: ClubJpaRepository,
    private val playerJpaRepository: PlayerJpaRepository,
) {
    fun readClubTags(): List<String> =
        Country.entries
            .flatMap(::readClubRankingTags)
            .withoutSaved { tags -> clubJpaRepository.findAllByBrawlStarsTagIn(tags).map { it.brawlStarsTag } }

    /** 플레이어 랭킹 → 글로벌 브롤러 랭킹 → 다른 국가의 브롤러 랭킹 순서로 준다. */
    fun readPlayerTags(): List<String> =
        (Country.entries.flatMap(::readPlayerRankingTags) + readBrawlerRankingTags())
            .withoutSaved { tags -> playerJpaRepository.findAllByBrawlStarsTagIn(tags).map { it.brawlStarsTag } }

    private fun readClubRankingTags(country: Country): List<String> {
        val ranking = clubRankingJpaRepository.findTopByCountryOrderByCollectedAtDesc(country) ?: return emptyList()
        return clubRankingItemJpaRepository
            .findAllByClubRanking(ranking)
            .sortedWith(compareBy({ it.rank }, { it.id }))
            .map { it.brawlStarsTag }
    }

    private fun readPlayerRankingTags(country: Country): List<String> {
        val ranking = playerRankingJpaRepository.findTopByCountryOrderByCollectedAtDesc(country) ?: return emptyList()
        return playerRankingItemJpaRepository
            .findAllByPlayerRanking(ranking)
            .sortedWith(compareBy({ it.rank }, { it.id }))
            .map { it.player.brawlStarsTag }
    }

    /** 한 국가가 약 2.2만 줄이라 국가마다 읽어 태그만 남긴다. 랭킹 줄 자체는 많아야 1,300 남짓이라 모두 읽어 최신을 고른다. */
    private fun readBrawlerRankingTags(): List<String> {
        val latestRankingsByCountry =
            brawlerRankingJpaRepository
                .findAll()
                .groupBy { it.country to it.brawlerBrawlStarsId }
                .values
                .map { rankings -> rankings.maxBy { it.collectedAt } }
                .groupBy { it.country }
        return Country.entries.flatMap { country ->
            brawlerRankingItemJpaRepository
                .findAllByBrawlerRankingIn(latestRankingsByCountry[country].orEmpty())
                .sortedWith(compareBy({ it.rank }, { it.id }))
                .map { it.player.brawlStarsTag }
        }
    }

    private fun List<String>.withoutSaved(findSavedTags: (List<String>) -> List<String>): List<String> =
        distinct()
            .chunked(TAG_CHUNK_SIZE)
            .flatMap { tags -> tags - findSavedTags(tags).toSet() }

    private companion object {
        const val TAG_CHUNK_SIZE = 1000
    }
}
