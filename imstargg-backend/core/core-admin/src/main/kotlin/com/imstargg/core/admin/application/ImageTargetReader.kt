package com.imstargg.core.admin.application

import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageType
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.BrawlerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.ClubJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.ClubMemberJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.PlayerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.ranking.repository.BrawlerRankingItemJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.ranking.repository.ClubRankingItemJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.ranking.repository.PlayerRankingItemJpaRepository
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Component
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.server.ResponseStatusException

@Component
@Transactional(readOnly = true)
class ImageTargetReader(
    private val brawlerJpaRepository: BrawlerJpaRepository,
    private val battleEventJpaRepository: BattleEventJpaRepository,
    private val playerJpaRepository: PlayerJpaRepository,
    private val clubMemberJpaRepository: ClubMemberJpaRepository,
    private val playerRankingItemJpaRepository: PlayerRankingItemJpaRepository,
    private val brawlerRankingItemJpaRepository: BrawlerRankingItemJpaRepository,
    private val clubJpaRepository: ClubJpaRepository,
    private val clubRankingItemJpaRepository: ClubRankingItemJpaRepository,
) {
    fun requireActiveBrawler(brawlStarsId: Long) {
        if (brawlerJpaRepository.findByBrawlStarsId(brawlStarsId)?.isDeleted != false) {
            throw ResponseStatusException(HttpStatus.NOT_FOUND, "활성 브롤러를 찾을 수 없습니다.")
        }
    }

    fun requireBattleEvent(brawlStarsId: Long) {
        if (!battleEventJpaRepository.existsByBrawlStarsId(brawlStarsId)) {
            throw ResponseStatusException(HttpStatus.NOT_FOUND, "Event not found: brawlStarsId=$brawlStarsId")
        }
    }

    fun findTargetIds(type: BrawlStarsImageType): Set<Long> =
        when (type) {
            BrawlStarsImageType.BRAWLER_PRESTIGE_ICON ->
                brawlerJpaRepository.findAllByDeletedAtIsNull().mapTo(mutableSetOf()) { it.brawlStarsId }
            BrawlStarsImageType.PLAYER_ICON ->
                (
                    playerJpaRepository.findDistinctIconBrawlStarsIds() +
                        clubMemberJpaRepository.findDistinctIconBrawlStarsIds() +
                        playerRankingItemJpaRepository.findDistinctPlayerIconBrawlStarsIds() +
                        brawlerRankingItemJpaRepository.findDistinctPlayerIconBrawlStarsIds()
                ).toSet()
            BrawlStarsImageType.CLUB_BADGE ->
                (
                    clubJpaRepository.findDistinctBadgeBrawlStarsIds() +
                        clubRankingItemJpaRepository.findDistinctBadgeBrawlStarsIds()
                ).toSet()
            BrawlStarsImageType.BATTLE_EVENT_MAP -> battleEventJpaRepository.findAll().mapTo(mutableSetOf()) { it.brawlStarsId }
            else -> throw IllegalArgumentException("등록 대상을 읽을 수 없는 유형입니다: $type")
        }

    companion object {
        val TARGET_TYPES: Set<BrawlStarsImageType> =
            setOf(
                BrawlStarsImageType.PLAYER_ICON,
                BrawlStarsImageType.CLUB_BADGE,
                BrawlStarsImageType.BATTLE_EVENT_MAP,
                BrawlStarsImageType.BRAWLER_PRESTIGE_ICON,
            )
    }
}
