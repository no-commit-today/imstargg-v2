package com.imstargg.core.admin.application

import com.imstargg.infrastructure.db.core.brawlstars.player.repository.ClubJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.ClubMemberJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.PlayerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.ranking.RankingEntityPlayer
import com.imstargg.infrastructure.db.core.brawlstars.ranking.repository.BrawlerRankingItemJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.ranking.repository.BrawlerRankingJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.ranking.repository.ClubRankingItemJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.ranking.repository.ClubRankingJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.ranking.repository.PlayerRankingItemJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.ranking.repository.PlayerRankingJpaRepository
import com.imstargg.infrastructure.db.core.test.fixture.BrawlerRankingEntityFixture.Companion.aBrawlerRankingEntity
import com.imstargg.infrastructure.db.core.test.fixture.BrawlerRankingItemEntityFixture.Companion.aBrawlerRankingItemEntity
import com.imstargg.infrastructure.db.core.test.fixture.ClubEntityFixture.Companion.aClubEntity
import com.imstargg.infrastructure.db.core.test.fixture.ClubMemberEntityFixture.Companion.aClubMemberEntity
import com.imstargg.infrastructure.db.core.test.fixture.ClubRankingEntityFixture.Companion.aClubRankingEntity
import com.imstargg.infrastructure.db.core.test.fixture.ClubRankingItemEntityFixture.Companion.aClubRankingItemEntity
import com.imstargg.infrastructure.db.core.test.fixture.PlayerEntityFixture.Companion.aPlayerEntity
import com.imstargg.infrastructure.db.core.test.fixture.PlayerRankingEntityFixture.Companion.aPlayerRankingEntity
import com.imstargg.infrastructure.db.core.test.fixture.PlayerRankingItemEntityFixture.Companion.aPlayerRankingItemEntity
import org.springframework.boot.test.context.TestComponent

/**
 * 이미지 등록 대상이 되는 여섯 테이블에 아이콘·배지 id 를 가진 행을 넣는다. 태그는 지어낸 값이다.
 */
@TestComponent
class ImageTargetFixture(
    private val playerJpaRepository: PlayerJpaRepository,
    private val clubJpaRepository: ClubJpaRepository,
    private val clubMemberJpaRepository: ClubMemberJpaRepository,
    private val playerRankingJpaRepository: PlayerRankingJpaRepository,
    private val playerRankingItemJpaRepository: PlayerRankingItemJpaRepository,
    private val brawlerRankingJpaRepository: BrawlerRankingJpaRepository,
    private val brawlerRankingItemJpaRepository: BrawlerRankingItemJpaRepository,
    private val clubRankingJpaRepository: ClubRankingJpaRepository,
    private val clubRankingItemJpaRepository: ClubRankingItemJpaRepository,
) {
    fun player(iconId: Long) {
        playerJpaRepository.save(aPlayerEntity().withBrawlStarsTag("#P$iconId").withIconBrawlStarsId(iconId).build())
    }

    fun club(badgeId: Long) {
        clubJpaRepository.save(aClubEntity().withBrawlStarsTag("#C$badgeId").withBadgeBrawlStarsId(badgeId).build())
    }

    /** 멤버가 속할 클럽을 함께 만든다. 그 클럽의 배지 id 는 픽스처의 기본값이라 배지 대상을 세는 테스트에는 쓰지 않는다. */
    fun clubMember(iconId: Long) {
        val club = clubJpaRepository.save(aClubEntity().withBrawlStarsTag("#CM$iconId").build())
        clubMemberJpaRepository.save(
            aClubMemberEntity()
                .withClub(club)
                .withBrawlStarsTag("#M$iconId")
                .withIconBrawlStarsId(iconId)
                .build(),
        )
    }

    fun playerRankingItem(iconId: Long) {
        val ranking = playerRankingJpaRepository.save(aPlayerRankingEntity().build())
        playerRankingItemJpaRepository.save(
            aPlayerRankingItemEntity().withPlayerRanking(ranking).withPlayer(rankingPlayer(iconId)).build(),
        )
    }

    fun brawlerRankingItem(iconId: Long) {
        val ranking = brawlerRankingJpaRepository.save(aBrawlerRankingEntity().build())
        brawlerRankingItemJpaRepository.save(
            aBrawlerRankingItemEntity().withBrawlerRanking(ranking).withPlayer(rankingPlayer(iconId)).build(),
        )
    }

    fun clubRankingItem(badgeId: Long) {
        val ranking = clubRankingJpaRepository.save(aClubRankingEntity().build())
        clubRankingItemJpaRepository.save(
            aClubRankingItemEntity()
                .withClubRanking(ranking)
                .withBrawlStarsTag("#CR$badgeId")
                .withBadgeBrawlStarsId(badgeId)
                .build(),
        )
    }

    private fun rankingPlayer(iconId: Long) =
        RankingEntityPlayer(
            brawlStarsTag = "#R$iconId",
            name = "alpha",
            nameColor = null,
            iconBrawlStarsId = iconId,
            clubName = "",
        )
}
