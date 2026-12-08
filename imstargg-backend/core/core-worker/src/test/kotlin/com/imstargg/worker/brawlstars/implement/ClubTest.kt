package com.imstargg.worker.brawlstars.implement

import com.imstargg.client.brawlstars.response.ClubResponse
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class ClubTest {
    @Test
    fun `만들 때 가족 친화 값을 담는다`() {
        val club = Club.create(createResponse(isFamilyFriendly = true))

        assertThat(club.entity.familyFriendly).isTrue()
    }

    @Test
    fun `갱신하면 가족 친화 값이 바뀐다`() {
        val club = Club.create(createResponse(isFamilyFriendly = true))

        club.update(createResponse(isFamilyFriendly = false))

        assertThat(club.entity.familyFriendly).isFalse()
    }

    private fun createResponse(isFamilyFriendly: Boolean) =
        ClubResponse(
            tag = "#CLUB",
            name = "Test Club",
            description = "desc",
            type = "open",
            badgeId = 8000000L,
            requiredTrophies = 0,
            trophies = 1000,
            members = emptyList(),
            isFamilyFriendly = isFamilyFriendly,
        )
}
