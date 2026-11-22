package com.imstargg.core.api.controller.v1.response

import com.imstargg.core.domain.brawlstars.BrawlStarsId
import com.imstargg.core.domain.brawlstars.BrawlStarsTag
import com.imstargg.core.domain.brawlstars.player.Club
import com.imstargg.core.domain.brawlstars.player.ClubMember
import com.imstargg.core.domain.brawlstars.player.Player
import com.imstargg.core.domain.brawlstars.ranking.ClubRanking
import com.imstargg.core.domain.brawlstars.ranking.RankingPlayer
import com.imstargg.core.enums.ClubMemberRole
import com.imstargg.core.enums.ClubType
import com.imstargg.core.enums.Country
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class IconAndBadgeImageUrlResponseTest {
    @Test
    fun `플레이어 응답은 아이콘 주소를 옮기고 id 를 그대로 둔다`() {
        val withUrl = PlayerResponse.of(player(iconImageUrl = "https://cdn.test/player/icon/28000001.png"))
        val withoutUrl = PlayerResponse.of(player(iconImageUrl = null))

        assertThat(withUrl.iconImageUrl).isEqualTo("https://cdn.test/player/icon/28000001.png")
        assertThat(withUrl.iconId).isEqualTo(28000001L)
        assertThat(withoutUrl.iconImageUrl).isNull()
    }

    @Test
    fun `랭킹 플레이어 응답은 아이콘 주소를 옮긴다`() {
        val withUrl = RankingPlayerResponse.of(rankingPlayer(iconImageUrl = "https://cdn.test/player/icon/28000001.png"))
        val withoutUrl = RankingPlayerResponse.of(rankingPlayer(iconImageUrl = null))

        assertThat(withUrl.iconImageUrl).isEqualTo("https://cdn.test/player/icon/28000001.png")
        assertThat(withUrl.iconId).isEqualTo(28000001L)
        assertThat(withoutUrl.iconImageUrl).isNull()
    }

    @Test
    fun `클럽 응답은 배지 주소와 멤버의 아이콘 주소를 옮긴다`() {
        val response =
            ClubResponse.of(
                club(
                    badgeImageUrl = "https://cdn.test/club/badge/8000001.png",
                    members =
                        listOf(
                            clubMember(tag = "#AAA1", iconImageUrl = "https://cdn.test/player/icon/28000001.png"),
                            clubMember(tag = "#AAA2", iconImageUrl = null),
                        ),
                ),
            )

        assertThat(response.badgeImageUrl).isEqualTo("https://cdn.test/club/badge/8000001.png")
        assertThat(response.badgeId).isEqualTo(8000001L)
        assertThat(response.members.map { it.iconImageUrl })
            .containsExactly("https://cdn.test/player/icon/28000001.png", null)
        assertThat(ClubResponse.of(club(badgeImageUrl = null, members = emptyList())).badgeImageUrl).isNull()
    }

    @Test
    fun `클럽 랭킹 응답은 배지 주소를 옮긴다`() {
        val withUrl = ClubRankingResponse.of(clubRanking(badgeImageUrl = "https://cdn.test/club/badge/8000001.png"))
        val withoutUrl = ClubRankingResponse.of(clubRanking(badgeImageUrl = null))

        assertThat(withUrl.badgeImageUrl).isEqualTo("https://cdn.test/club/badge/8000001.png")
        assertThat(withUrl.badgeId).isEqualTo(8000001L)
        assertThat(withoutUrl.badgeImageUrl).isNull()
    }

    private fun player(iconImageUrl: String?) =
        Player(
            tag = BrawlStarsTag("#AAA1"),
            name = "alpha1",
            nameColor = null,
            iconId = BrawlStarsId(28000001L),
            iconImageUrl = iconImageUrl,
            trophies = 0,
            highestTrophies = 0,
            expLevel = 0,
            expPoints = 0,
            qualifiedFromChampionshipChallenge = false,
            victories3vs3 = 0,
            victoriesSolo = 0,
            victoriesDuo = 0,
            bestRoboRumbleTime = 0,
            bestTimeAsBigBrawler = 0,
            totalPrestigeLevel = 0,
            fame = 0,
            fameTierName = "",
            fameTier = null,
            fameTierLevel = null,
            fameTierImageUrl = null,
            rankedSeasonId = 0,
            rankedRank = null,
            rankedElo = 0,
            highestSeasonRankedRank = null,
            highestSeasonRankedElo = 0,
            highestAllTimeRankedRank = null,
            highestAllTimeRankedElo = 0,
            club = null,
        )

    private fun rankingPlayer(iconImageUrl: String?) =
        RankingPlayer(
            tag = BrawlStarsTag("#AAA1"),
            name = "alpha1",
            nameColor = null,
            iconId = BrawlStarsId(28000001L),
            iconImageUrl = iconImageUrl,
            clubName = "",
        )

    private fun clubMember(
        tag: String,
        iconImageUrl: String?,
    ) = ClubMember(
        tag = BrawlStarsTag(tag),
        name = "alpha",
        nameColor = null,
        role = ClubMemberRole.MEMBER,
        trophies = 0,
        iconId = BrawlStarsId(28000001L),
        iconImageUrl = iconImageUrl,
    )

    private fun club(
        badgeImageUrl: String?,
        members: List<ClubMember>,
    ) = Club(
        tag = BrawlStarsTag("#CCC1"),
        name = "club1",
        description = "",
        type = ClubType.OPEN,
        badgeId = BrawlStarsId(8000001L),
        badgeImageUrl = badgeImageUrl,
        requiredTrophies = 0,
        trophies = 0,
        members = members,
    )

    private fun clubRanking(badgeImageUrl: String?) =
        ClubRanking(
            country = Country.GLOBAL,
            tag = BrawlStarsTag("#CCC1"),
            name = "club1",
            badgeId = BrawlStarsId(8000001L),
            badgeImageUrl = badgeImageUrl,
            trophies = 0,
            rank = 1,
            memberCount = 1,
            rankChange = null,
        )
}
