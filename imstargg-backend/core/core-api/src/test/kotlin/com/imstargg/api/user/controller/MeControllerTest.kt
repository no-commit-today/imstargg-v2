package com.imstargg.api.user.controller

import com.imstargg.CoreApiContextTest
import com.imstargg.api.user.GoogleIdTokenFixture.Companion.aGoogleIdToken
import com.imstargg.api.user.application.UserService
import com.imstargg.api.user.domain.UserSessionToken
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.infrastructure.db.core.test.fixture.UserEntityFixture.Companion.aUserEntity
import com.imstargg.infrastructure.db.core.test.fixture.UserSessionEntityFixture.Companion.aUserSessionEntity
import com.imstargg.infrastructure.db.core.user.repository.UserJpaRepository
import com.imstargg.infrastructure.db.core.user.repository.UserSessionJpaRepository
import jakarta.servlet.http.Cookie
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.junit.jupiter.params.ParameterizedTest
import org.junit.jupiter.params.provider.ValueSource
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.http.HttpHeaders
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.ResultActionsDsl
import org.springframework.test.web.servlet.delete
import org.springframework.test.web.servlet.get
import java.time.Duration
import java.time.Instant

@AutoConfigureMockMvc
class MeControllerTest(
    private val mockMvc: MockMvc,
    private val userService: UserService,
    private val userJpaRepository: UserJpaRepository,
    private val userSessionJpaRepository: UserSessionJpaRepository,
    private val cleanUp: CleanUp,
) : CoreApiContextTest() {
    private val idToken = aGoogleIdToken().build()

    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `로그인했으면 204 이고 저장하지 말라고 답한다`() {
        // given
        val login = userService.loginWithGoogle(idToken = idToken, ageConfirmed = true)

        // when & then
        getMe(login.token.value).andExpect {
            status { isNoContent() }
            header { string(HttpHeaders.CACHE_CONTROL, "no-store") }
            header { doesNotExist(HttpHeaders.SET_COOKIE) }
        }
    }

    @Test
    fun `연장할 때가 된 세션이면 만료를 늦추고 같은 토큰의 쿠키를 다시 준다`() {
        // given
        val token = UserSessionToken("old-token")
        val user = userJpaRepository.save(aUserEntity().build())
        val expiresAt = Instant.now().plus(Duration.ofDays(10))
        userSessionJpaRepository.save(
            aUserSessionEntity(user)
                .withTokenHash(token.hash())
                .withExpiresAt(expiresAt)
                .build(),
        )

        // when
        val response =
            getMe(token.value)
                .andExpect {
                    status { isNoContent() }
                    header { string(HttpHeaders.CACHE_CONTROL, "no-store") }
                }.andReturn()
                .response

        // then
        assertThat(response.getHeaders(HttpHeaders.SET_COOKIE).single())
            .startsWith("__Host-session=old-token;")
            .contains("; Path=/;", "; Max-Age=15552000;", "; Secure", "; HttpOnly", "; SameSite=Lax")
            .doesNotContain("Domain")
        assertThat(userSessionJpaRepository.findAll().single().expiresAt).isAfter(expiresAt.plus(Duration.ofDays(169)))
        getMe(token.value).andExpect { header { doesNotExist(HttpHeaders.SET_COOKIE) } }
    }

    @Test
    fun `쿠키가 없으면 401 이다`() {
        // when & then
        mockMvc.get("/v1/me").andExpect {
            status { isUnauthorized() }
            jsonPath("$.errorType") { value("AUTHENTICATION_REQUIRED") }
        }
    }

    @ParameterizedTest
    @ValueSource(strings = ["", "unknown-token"])
    fun `쿠키가 비었거나 모르는 값이면 401 이다`(cookieValue: String) {
        // when & then
        getMe(cookieValue).andExpect {
            status { isUnauthorized() }
            jsonPath("$.errorType") { value("AUTHENTICATION_REQUIRED") }
        }
    }

    @Test
    fun `세션이 끝났으면 401 이다`() {
        // given
        val expiredToken = UserSessionToken("expired-token")
        val user = userJpaRepository.save(aUserEntity().build())
        userSessionJpaRepository.save(
            aUserSessionEntity(user)
                .withTokenHash(expiredToken.hash())
                .withExpiresAt(Instant.parse("2025-01-01T00:00:00Z"))
                .build(),
        )

        // when & then
        getMe(expiredToken.value).andExpect {
            status { isUnauthorized() }
            jsonPath("$.errorType") { value("AUTHENTICATION_REQUIRED") }
        }
    }

    @Test
    fun `탈퇴하면 204 와 쿠키 지움을 주고, 다른 기기의 쿠키도 401 이 된다`() {
        // given
        val login = userService.loginWithGoogle(idToken = idToken, ageConfirmed = true)
        val otherDeviceLogin = userService.loginWithGoogle(idToken = idToken, ageConfirmed = true)

        // when
        val response =
            mockMvc
                .delete("/v1/me") {
                    cookie(Cookie("__Host-session", login.token.value))
                }.andExpect {
                    status { isNoContent() }
                }.andReturn()
                .response

        // then
        assertThat(response.getHeaders(HttpHeaders.SET_COOKIE).single())
            .startsWith("__Host-session=;")
            .contains("; Max-Age=0;")
        assertThat(userJpaRepository.count()).isZero()
        getMe(otherDeviceLogin.token.value).andExpect { status { isUnauthorized() } }
    }

    @Test
    fun `로그인하지 않으면 탈퇴는 401 이다`() {
        // when & then
        mockMvc.delete("/v1/me").andExpect {
            status { isUnauthorized() }
            jsonPath("$.errorType") { value("AUTHENTICATION_REQUIRED") }
        }
    }

    private fun getMe(cookieValue: String): ResultActionsDsl =
        mockMvc.get("/v1/me") {
            cookie(Cookie("__Host-session", cookieValue))
        }
}
