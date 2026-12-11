package com.imstargg.core.enums

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.junit.jupiter.params.ParameterizedTest
import org.junit.jupiter.params.provider.CsvSource

class PlayerEmptyAccountPolicyTest {
    @Test
    fun `트로피 0 최고 0 레벨 1 브롤러 1 승리 0 이면 빈 계정이다`() {
        // given
        val sut = PlayerEmptyAccountPolicy

        // when
        val actual =
            sut.isEmpty(
                trophies = 0,
                highestTrophies = 0,
                expLevel = 1,
                brawlerCount = 1,
                victories3vs3 = 0,
                victoriesSolo = 0,
                victoriesDuo = 0,
            )

        // then
        assertThat(actual).isTrue()
    }

    @ParameterizedTest
    @CsvSource(
        "1,0,1,1,0,0,0",
        "0,1,1,1,0,0,0",
        "0,0,2,1,0,0,0",
        "0,0,1,2,0,0,0",
        "0,0,1,1,1,0,0",
        "0,0,1,1,0,1,0",
        "0,0,1,1,0,0,1",
    )
    fun `하나라도 다르면 빈 계정이 아니다`(
        trophies: Int,
        highestTrophies: Int,
        expLevel: Int,
        brawlerCount: Int,
        victories3vs3: Int,
        victoriesSolo: Int,
        victoriesDuo: Int,
    ) {
        // given
        val sut = PlayerEmptyAccountPolicy

        // when
        val actual =
            sut.isEmpty(
                trophies = trophies,
                highestTrophies = highestTrophies,
                expLevel = expLevel,
                brawlerCount = brawlerCount,
                victories3vs3 = victories3vs3,
                victoriesSolo = victoriesSolo,
                victoriesDuo = victoriesDuo,
            )

        // then
        assertThat(actual).isFalse()
    }
}
