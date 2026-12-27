package com.imstargg.api.user.controller.request

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class GoogleLoginRequestTest {
    @Test
    fun `글자로 바꿔도 ID 토큰이 드러나지 않는다`() {
        // given
        val sut = GoogleLoginRequest(idToken = "google-id-token", ageConfirmed = true)

        // when
        val result = sut.toString()

        // then
        assertThat(result).doesNotContain("google-id-token")
    }
}
