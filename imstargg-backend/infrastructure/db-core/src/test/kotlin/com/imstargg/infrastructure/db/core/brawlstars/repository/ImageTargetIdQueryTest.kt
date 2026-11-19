package com.imstargg.infrastructure.db.core.brawlstars.repository

import com.imstargg.DbCoreContextTest
import com.imstargg.infrastructure.db.core.brawlstars.player.ClubEntity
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
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

/**
 * 이미지 등록 대상(저장된 아이콘·배지 id)을 읽는 조회 여섯 개. 같은 id 가 여러 행에 있어도 한 번만 나와야 한다.
 */
class ImageTargetIdQueryTest(
    private val playerJpaRepository: PlayerJpaRepository,
    private val clubJpaRepository: ClubJpaRepository,
    private val clubMemberJpaRepository: ClubMemberJpaRepository,
    private val playerRankingJpaRepository: PlayerRankingJpaRepository,
    private val playerRankingItemJpaRepository: PlayerRankingItemJpaRepository,
    private val brawlerRankingJpaRepository: BrawlerRankingJpaRepository,
    private val brawlerRankingItemJpaRepository: BrawlerRankingItemJpaRepository,
    private val clubRankingJpaRepository: ClubRankingJpaRepository,
    private val clubRankingItemJpaRepository: ClubRankingItemJpaRepository,
) : DbCoreContextTest() {
    @Test
    fun `플레이어의 아이콘 id 를 중복 없이 읽는다`() {
        playerJpaRepository.save(aPlayerEntity().withBrawlStarsTag("#AAA1").withIconBrawlStarsId(28000001L).build())
        playerJpaRepository.save(aPlayerEntity().withBrawlStarsTag("#AAA2").withIconBrawlStarsId(28000001L).build())
        playerJpaRepository.save(aPlayerEntity().withBrawlStarsTag("#AAA3").withIconBrawlStarsId(28000002L).build())

        assertThat(playerJpaRepository.findDistinctIconBrawlStarsIds())
            .containsExactlyInAnyOrder(28000001L, 28000002L)
    }

    @Test
    fun `클럽 멤버의 아이콘 id 를 중복 없이 읽는다`() {
        val club = clubJpaRepository.save(aClubEntity().withBrawlStarsTag("#CCC1").build())
        clubMemberJpaRepository.save(memberOf(club, "#AAA1", 28000003L))
        clubMemberJpaRepository.save(memberOf(club, "#AAA2", 28000003L))
        clubMemberJpaRepository.save(memberOf(club, "#AAA3", 28000004L))

        assertThat(clubMemberJpaRepository.findDistinctIconBrawlStarsIds())
            .containsExactlyInAnyOrder(28000003L, 28000004L)
    }

    @Test
    fun `플레이어 랭킹의 아이콘 id 를 중복 없이 읽는다`() {
        val ranking = playerRankingJpaRepository.save(aPlayerRankingEntity().build())
        listOf("#AAA1" to 28000005L, "#AAA2" to 28000005L, "#AAA3" to 28000006L).forEachIndexed { index, (tag, iconId) ->
            playerRankingItemJpaRepository.save(
                aPlayerRankingItemEntity()
                    .withPlayerRanking(ranking)
                    .withRank(index + 1)
                    .withPlayer(rankingPlayer(tag, iconId))
                    .build(),
            )
        }

        assertThat(playerRankingItemJpaRepository.findDistinctPlayerIconBrawlStarsIds())
            .containsExactlyInAnyOrder(28000005L, 28000006L)
    }

    @Test
    fun `브롤러 랭킹의 아이콘 id 를 중복 없이 읽는다`() {
        val ranking = brawlerRankingJpaRepository.save(aBrawlerRankingEntity().build())
        listOf("#AAA1" to 28000007L, "#AAA2" to 28000007L, "#AAA3" to 28000008L).forEachIndexed { index, (tag, iconId) ->
            brawlerRankingItemJpaRepository.save(
                aBrawlerRankingItemEntity()
                    .withBrawlerRanking(ranking)
                    .withRank(index + 1)
                    .withPlayer(rankingPlayer(tag, iconId))
                    .build(),
            )
        }

        assertThat(brawlerRankingItemJpaRepository.findDistinctPlayerIconBrawlStarsIds())
            .containsExactlyInAnyOrder(28000007L, 28000008L)
    }

    @Test
    fun `클럽의 배지 id 를 중복 없이 읽는다`() {
        clubJpaRepository.save(aClubEntity().withBrawlStarsTag("#CCC1").withBadgeBrawlStarsId(8000001L).build())
        clubJpaRepository.save(aClubEntity().withBrawlStarsTag("#CCC2").withBadgeBrawlStarsId(8000001L).build())
        clubJpaRepository.save(aClubEntity().withBrawlStarsTag("#CCC3").withBadgeBrawlStarsId(8000002L).build())

        assertThat(clubJpaRepository.findDistinctBadgeBrawlStarsIds())
            .containsExactlyInAnyOrder(8000001L, 8000002L)
    }

    @Test
    fun `클럽 랭킹의 배지 id 를 중복 없이 읽는다`() {
        val ranking = clubRankingJpaRepository.save(aClubRankingEntity().build())
        listOf("#CCC1" to 8000003L, "#CCC2" to 8000003L, "#CCC3" to 8000004L).forEachIndexed { index, (tag, badgeId) ->
            clubRankingItemJpaRepository.save(
                aClubRankingItemEntity()
                    .withClubRanking(ranking)
                    .withRank(index + 1)
                    .withBrawlStarsTag(tag)
                    .withBadgeBrawlStarsId(badgeId)
                    .build(),
            )
        }

        assertThat(clubRankingItemJpaRepository.findDistinctBadgeBrawlStarsIds())
            .containsExactlyInAnyOrder(8000003L, 8000004L)
    }

    private fun memberOf(
        club: ClubEntity,
        tag: String,
        iconId: Long,
    ) = aClubMemberEntity()
        .withClub(club)
        .withBrawlStarsTag(tag)
        .withIconBrawlStarsId(iconId)
        .build()

    private fun rankingPlayer(
        tag: String,
        iconId: Long,
    ) = RankingEntityPlayer(
        brawlStarsTag = tag,
        name = "alpha",
        nameColor = null,
        iconBrawlStarsId = iconId,
        clubName = "",
    )
}
