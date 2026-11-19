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

/**
 * 이미지 등록 대상을 읽는다. 플레이어 아이콘과 클럽 배지에는 부모 테이블이 없어서, 화면에 나올 수 있는 id 는
 * 플레이어·클럽 멤버·랭킹 행에 저장된 것뿐이다. 그 id 들을 등록 대상으로 본다.
 * 삭제 표시된 플레이어·클럽의 id 도 넣는다. 조금 넓게 잡아도 이미지를 미리 올려 둘 뿐이다.
 */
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
        /** 부모 엔티티 없이 id 만 저장되는 유형. 이 둘만 등록 대상을 읽을 수 있다. */
        val TARGET_TYPES: Set<BrawlStarsImageType> =
            setOf(BrawlStarsImageType.PLAYER_ICON, BrawlStarsImageType.CLUB_BADGE)
    }
}
