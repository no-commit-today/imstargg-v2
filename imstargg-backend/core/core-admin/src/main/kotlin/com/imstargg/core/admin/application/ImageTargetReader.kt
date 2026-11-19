package com.imstargg.core.admin.application

import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageType
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.ClubJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.ClubMemberJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.PlayerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.ranking.repository.BrawlerRankingItemJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.ranking.repository.ClubRankingItemJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.ranking.repository.PlayerRankingItemJpaRepository
import org.springframework.stereotype.Component
import org.springframework.transaction.annotation.Transactional

@Component
@Transactional(readOnly = true)
class ImageTargetReader(
    private val playerJpaRepository: PlayerJpaRepository,
    private val clubMemberJpaRepository: ClubMemberJpaRepository,
    private val playerRankingItemJpaRepository: PlayerRankingItemJpaRepository,
    private val brawlerRankingItemJpaRepository: BrawlerRankingItemJpaRepository,
    private val clubJpaRepository: ClubJpaRepository,
    private val clubRankingItemJpaRepository: ClubRankingItemJpaRepository,
) {
    fun findTargetIds(type: BrawlStarsImageType): Set<Long> {
        require(type in TARGET_TYPES) { "등록 대상을 읽을 수 없는 유형입니다: $type" }
        return if (type == BrawlStarsImageType.PLAYER_ICON) {
            (
                playerJpaRepository.findDistinctIconBrawlStarsIds() +
                    clubMemberJpaRepository.findDistinctIconBrawlStarsIds() +
                    playerRankingItemJpaRepository.findDistinctPlayerIconBrawlStarsIds() +
                    brawlerRankingItemJpaRepository.findDistinctPlayerIconBrawlStarsIds()
            ).toSet()
        } else {
            (
                clubJpaRepository.findDistinctBadgeBrawlStarsIds() +
                    clubRankingItemJpaRepository.findDistinctBadgeBrawlStarsIds()
            ).toSet()
        }
    }

    companion object {
        val TARGET_TYPES: Set<BrawlStarsImageType> =
            setOf(BrawlStarsImageType.PLAYER_ICON, BrawlStarsImageType.CLUB_BADGE)
    }
}
