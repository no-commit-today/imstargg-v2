package com.imstargg.batch.brawlstars.implement.profile

import com.imstargg.CoreBatchContextTest
import com.imstargg.client.brawlstars.response.ClubMemberResponse
import com.imstargg.client.brawlstars.response.ClubResponse
import com.imstargg.client.brawlstars.response.PlayerIconResponse
import com.imstargg.core.enums.ClubStatus
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.ClubJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.ClubMemberJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.catchThrowableOfType
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.springframework.dao.DataIntegrityViolationException

class ClubProfileWriterTest(
    private val sut: ClubProfileWriter,
    private val clubJpaRepository: ClubJpaRepository,
    private val clubMemberJpaRepository: ClubMemberJpaRepository,
    private val cleanUp: CleanUp,
) : CoreBatchContextTest() {
    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `클럽의 모든 값과 멤버를 저장한다`() {
        // when
        sut.write(aClubResponse(members = listOf(president, member)))

        // then
        val club = clubJpaRepository.findAll().single()
        assertThat(club.brawlStarsTag).isEqualTo("#CLUB")
        assertThat(club.badgeBrawlStarsId).isEqualTo(8000001)
        assertThat(club.name).isEqualTo("클럽")
        assertThat(club.description).isEqualTo("설명")
        assertThat(club.type).isEqualTo("inviteOnly")
        assertThat(club.requiredTrophies).isEqualTo(1)
        assertThat(club.trophies).isEqualTo(2)
        assertThat(club.familyFriendly).isTrue()
        assertThat(club.status).isEqualTo(ClubStatus.ACTIVE)

        val members = clubMemberJpaRepository.findAll().sortedBy { it.trophies }
        assertThat(members.map { it.club.id }).containsOnly(club.id)
        assertThat(members.map { it.brawlStarsTag }).containsExactly("#PRESIDENT", "#MEMBER")
        assertThat(members.map { it.name }).containsExactly("대표", "멤버")
        assertThat(members.map { it.nameColor }).containsExactly("0xff000001", null)
        assertThat(members.map { it.role }).containsExactly("president", "member")
        assertThat(members.map { it.trophies }).containsExactly(3, 4)
        assertThat(members.map { it.iconBrawlStarsId }).containsExactly(28000001, 28000002)
    }

    @Test
    fun `멤버를 저장하다 실패하면 클럽도 남지 않는다`() {
        // when
        val ex =
            catchThrowableOfType(DataIntegrityViolationException::class.java) {
                sut.write(aClubResponse(members = listOf(member, member)))
            }

        // then
        assertThat(ex).isNotNull()
        assertThat(clubJpaRepository.findAll()).isEmpty()
        assertThat(clubMemberJpaRepository.findAll()).isEmpty()
    }

    private val president =
        ClubMemberResponse(
            tag = "#PRESIDENT",
            name = "대표",
            nameColor = "0xff000001",
            role = "president",
            trophies = 3,
            icon = PlayerIconResponse(id = 28000001),
        )

    private val member =
        ClubMemberResponse(
            tag = "#MEMBER",
            name = "멤버",
            nameColor = null,
            role = "member",
            trophies = 4,
            icon = PlayerIconResponse(id = 28000002),
        )

    private fun aClubResponse(members: List<ClubMemberResponse>) =
        ClubResponse(
            tag = "#CLUB",
            name = "클럽",
            description = "설명",
            type = "inviteOnly",
            badgeId = 8000001,
            requiredTrophies = 1,
            trophies = 2,
            members = members,
            isFamilyFriendly = true,
        )
}
