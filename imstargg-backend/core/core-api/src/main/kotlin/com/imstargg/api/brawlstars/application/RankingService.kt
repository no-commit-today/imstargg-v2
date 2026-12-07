package com.imstargg.api.brawlstars.application

import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.api.brawlstars.domain.ranking.BrawlerRanking
import com.imstargg.api.brawlstars.domain.ranking.ClubRanking
import com.imstargg.api.brawlstars.domain.ranking.PlayerRanking
import com.imstargg.api.brawlstars.implement.RankingRepository
import com.imstargg.core.enums.Country
import org.springframework.stereotype.Service

@Service
class RankingService(
    private val rankingRepository: RankingRepository,
) {
    fun getPlayerRankings(country: Country): List<PlayerRanking> = rankingRepository.findPlayerRankings(country).sortedBy { it.rank }

    fun getBrawlerRankings(
        country: Country,
        brawlerId: BrawlStarsId,
    ): List<BrawlerRanking> = rankingRepository.findBrawlerRankings(country, brawlerId).sortedBy { it.rank }

    fun getClubRankings(country: Country): List<ClubRanking> = rankingRepository.findClubRankings(country).sortedBy { it.rank }
}
