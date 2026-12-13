package com.imstargg.core.enums

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class RankedParticipationPolicyTest {
    private val sut = RankedParticipationPolicy

    @Test
    fun `현재 시즌이고 점수가 그 랭크의 시작 점수가 아니면 참가다`() {
        // given & when
        val actual =
            isParticipant(
                rankedSeasonId = 51,
                currentRankedSeasonId = 51,
                rankedRank = 13,
                rankedElo = 4512,
                highestSeasonRankedElo = 4600,
            )

        // then
        assertThat(actual).isTrue()
    }

    @Test
    fun `시작 점수여도 시즌 최고가 더 높으면 참가다`() {
        // given & when
        val actual =
            isParticipant(
                rankedSeasonId = 51,
                currentRankedSeasonId = 51,
                rankedRank = 13,
                rankedElo = 4500,
                highestSeasonRankedElo = 4700,
            )

        // then
        assertThat(actual).isTrue()
    }

    @Test
    fun `그 랭크의 시작 점수이고 시즌 최고와 같으면 참가가 아니다`() {
        // given & when & then
        assertThat(
            isParticipant(
                rankedSeasonId = 51,
                currentRankedSeasonId = 51,
                rankedRank = 13,
                rankedElo = 4500,
                highestSeasonRankedElo = 4500,
            ),
        ).isFalse()
        assertThat(
            isParticipant(
                rankedSeasonId = 51,
                currentRankedSeasonId = 51,
                rankedRank = 1,
                rankedElo = 0,
                highestSeasonRankedElo = 0,
            ),
        ).isFalse()
    }

    @Test
    fun `승급해 그 랭크의 시작 점수에 멈춘 참가자는 미참가로 본다`() {
        // given & when
        val actual =
            isParticipant(
                rankedSeasonId = 51,
                currentRankedSeasonId = 51,
                rankedRank = 14,
                rankedElo = 5000,
                highestSeasonRankedElo = 5000,
            )

        // then
        assertThat(actual).isFalse()
    }

    @Test
    fun `시작 점수를 모르는 랭크는 참가로 본다`() {
        // given & when & then
        assertThat(
            isParticipant(
                rankedSeasonId = 51,
                currentRankedSeasonId = 51,
                rankedRank = 20,
                rankedElo = 9100,
                highestSeasonRankedElo = 9100,
            ),
        ).isTrue()
        assertThat(
            isParticipant(
                rankedSeasonId = 51,
                currentRankedSeasonId = 51,
                rankedRank = 22,
                rankedElo = 9500,
                highestSeasonRankedElo = 9500,
            ),
        ).isTrue()
    }

    @Test
    fun `랭크가 0 이면 브론즈 I 로 본다`() {
        // given & when
        val actual =
            isParticipant(
                rankedSeasonId = 51,
                currentRankedSeasonId = 51,
                rankedRank = 0,
                rankedElo = 0,
                highestSeasonRankedElo = 0,
            )

        // then
        assertThat(actual).isFalse()
    }

    @Test
    fun `지난 시즌의 계정은 참가가 아니다`() {
        // given & when
        val actual =
            isParticipant(
                rankedSeasonId = 50,
                currentRankedSeasonId = 51,
                rankedRank = 13,
                rankedElo = 4512,
                highestSeasonRankedElo = 4600,
            )

        // then
        assertThat(actual).isFalse()
    }

    @Test
    fun `시즌 ID 0 은 참가가 아니다`() {
        // given & when & then
        assertThat(
            isParticipant(
                rankedSeasonId = 0,
                currentRankedSeasonId = 51,
                rankedRank = 0,
                rankedElo = 0,
                highestSeasonRankedElo = 0,
            ),
        ).isFalse()
        assertThat(
            isParticipant(
                rankedSeasonId = 0,
                currentRankedSeasonId = 0,
                rankedRank = 5,
                rankedElo = 1100,
                highestSeasonRankedElo = 1200,
            ),
        ).isFalse()
    }

    private fun isParticipant(
        rankedSeasonId: Int,
        currentRankedSeasonId: Int,
        rankedRank: Int,
        rankedElo: Int,
        highestSeasonRankedElo: Int,
    ): Boolean =
        sut.isParticipant(
            rankedSeasonId = rankedSeasonId,
            currentRankedSeasonId = currentRankedSeasonId,
            rankedRank = rankedRank,
            rankedElo = rankedElo,
            highestSeasonRankedElo = highestSeasonRankedElo,
        )
}
