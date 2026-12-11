package com.imstargg.core.enums

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class RankedParticipationPolicyTest {
    private val sut = RankedParticipationPolicy

    @Test
    fun `현재 시즌이고 점수가 그 랭크의 시작 점수가 아니면 참가다`() {
        // given & when
        val actual = isParticipant(51, 51, 13, 4512, 4600)

        // then
        assertThat(actual).isTrue()
    }

    @Test
    fun `시작 점수여도 시즌 최고가 더 높으면 참가다`() {
        // given & when
        val actual = isParticipant(51, 51, 13, 4500, 4700)

        // then
        assertThat(actual).isTrue()
    }

    @Test
    fun `그 랭크의 시작 점수이고 시즌 최고와 같으면 참가가 아니다`() {
        // given & when & then
        assertThat(isParticipant(51, 51, 13, 4500, 4500)).isFalse()
        assertThat(isParticipant(51, 51, 1, 0, 0)).isFalse()
    }

    @Test
    fun `승급해 그 랭크의 시작 점수에 멈춘 참가자는 미참가로 본다`() {
        // given & when
        val actual = isParticipant(51, 51, 14, 5000, 5000)

        // then
        assertThat(actual).isFalse()
    }

    @Test
    fun `시작 점수를 모르는 랭크는 참가로 본다`() {
        // given & when & then
        assertThat(isParticipant(51, 51, 20, 9100, 9100)).isTrue()
        assertThat(isParticipant(51, 51, 22, 9500, 9500)).isTrue()
    }

    @Test
    fun `랭크가 0 이면 브론즈 I 로 본다`() {
        // given & when
        val actual = isParticipant(51, 51, 0, 0, 0)

        // then
        assertThat(actual).isFalse()
    }

    @Test
    fun `지난 시즌의 계정은 참가가 아니다`() {
        // given & when
        val actual = isParticipant(50, 51, 13, 4512, 4600)

        // then
        assertThat(actual).isFalse()
    }

    @Test
    fun `시즌 ID 0 은 참가가 아니다`() {
        // given & when & then
        assertThat(isParticipant(0, 51, 0, 0, 0)).isFalse()
        assertThat(isParticipant(0, 0, 5, 1100, 1200)).isFalse()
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
