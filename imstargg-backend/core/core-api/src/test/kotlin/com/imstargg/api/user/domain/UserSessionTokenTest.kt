package com.imstargg.api.user.domain

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class UserSessionTokenTest {
    @Test
    fun `해시는 SHA-256 을 소문자 16진수로 적은 것이다`() {
        // given
        val sut = UserSessionToken("abc")

        // when
        val result = sut.hash()

        // then
        assertThat(result).isEqualTo("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad")
    }

    @Test
    fun `글자로 바꿔도 토큰 원문이 드러나지 않는다`() {
        // given
        val sut = UserSessionToken("abc")

        // when
        val result = "$sut"

        // then
        assertThat(result).doesNotContain("abc")
    }
}
