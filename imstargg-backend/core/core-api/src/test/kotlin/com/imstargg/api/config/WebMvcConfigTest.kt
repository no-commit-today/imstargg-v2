package com.imstargg.api.config

import com.imstargg.CoreApiContextTest
import com.imstargg.api.user.GoogleIdTokenFixture.Companion.aGoogleIdToken
import com.imstargg.api.user.application.UserService
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.infrastructure.db.core.user.repository.UserSessionJpaRepository
import jakarta.servlet.http.Cookie
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.http.HttpHeaders
import org.springframework.test.context.TestPropertySource
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.header
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.status

@AutoConfigureMockMvc
@TestPropertySource(
    properties = [
        "app.cors.allowed-origins=https://imstargg.com,http://localhost:3000",
    ],
)
class WebMvcConfigTest(
    @Autowired private val mockMvc: MockMvc,
    @Autowired private val userService: UserService,
    @Autowired private val userSessionJpaRepository: UserSessionJpaRepository,
    @Autowired private val cleanUp: CleanUp,
) : CoreApiContextTest() {
    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `허용된 origin 의 OPTIONS 요청에 CORS 헤더가 응답된다`() {
        mockMvc
            .perform(
                options("/v1/players/%2388J8Q9RPV")
                    .header(HttpHeaders.ORIGIN, "https://imstargg.com")
                    .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "GET"),
            ).andExpect(status().isOk)
            .andExpect(header().string("Access-Control-Allow-Origin", "https://imstargg.com"))
    }

    @Test
    fun `허용된 origin 의 DELETE 사전 요청이 통과하고 쿠키를 허용한다`() {
        // when & then
        mockMvc
            .perform(
                options("/v1/me")
                    .header(HttpHeaders.ORIGIN, "https://imstargg.com")
                    .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "DELETE"),
            ).andExpect(status().isOk)
            .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, "https://imstargg.com"))
            .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_CREDENTIALS, "true"))
    }

    @Test
    fun `허용하지 않은 origin 의 사전 요청은 403 이다`() {
        // when & then
        mockMvc
            .perform(
                options("/v1/me")
                    .header(HttpHeaders.ORIGIN, "https://evil.example")
                    .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "DELETE"),
            ).andExpect(status().isForbidden)
    }

    @Test
    fun `허용하지 않은 origin 이 사전 요청 없이 보낸 로그아웃은 403 이고 세션이 그대로다`() {
        // given
        val login = userService.loginWithGoogle(idToken = aGoogleIdToken().build(), ageConfirmed = true)

        // when & then
        mockMvc
            .perform(
                post("/v1/auth/logout")
                    .header(HttpHeaders.ORIGIN, "https://cdn.imstargg.com")
                    .cookie(Cookie("__Host-session", login.token.value)),
            ).andExpect(status().isForbidden)
        assertThat(userSessionJpaRepository.count()).isEqualTo(1)
    }
}
