package com.imstargg.api.user.controller

import com.imstargg.CoreApiContextTest
import com.imstargg.api.user.GoogleIdTokenFixture.Companion.aGoogleIdToken
import com.imstargg.api.user.application.UserService
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.infrastructure.db.core.user.repository.UserJpaRepository
import com.imstargg.infrastructure.db.core.user.repository.UserSessionJpaRepository
import jakarta.servlet.http.Cookie
import org.assertj.core.api.Assertions.assertThat
import org.hamcrest.Matchers.containsString
import org.hamcrest.Matchers.not
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.junit.jupiter.params.ParameterizedTest
import org.junit.jupiter.params.provider.ValueSource
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.http.HttpHeaders
import org.springframework.http.MediaType
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.ResultActionsDsl
import org.springframework.test.web.servlet.post

@AutoConfigureMockMvc
class AuthControllerTest(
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
    fun `로그인하면 204 와 세션 쿠키를 준다`() {
        // when
        val response =
            loginWithGoogle("""{"idToken":"$idToken","ageConfirmed":true}""")
                .andExpect { status { isNoContent() } }
                .andReturn()
                .response

        // then
        assertThat(response.contentAsString).isEmpty()
        assertThat(response.getHeaders(HttpHeaders.SET_COOKIE).single())
            .startsWith("__Host-session=")
            .contains("; Path=/;", "; Max-Age=15552000;", "; Secure", "; HttpOnly", "; SameSite=Lax")
            .doesNotContain("Domain")

        val cookieValue = response.getCookie("__Host-session")!!.value
        assertThat(cookieValue).matches("[A-Za-z0-9_-]{43}")
        assertThat(userSessionJpaRepository.findAll().single().tokenHash).isNotEqualTo(cookieValue)
    }

    @Test
    fun `나이 확인이 없는 첫 로그인은 403 이고 쿠키가 없다`() {
        // when & then
        loginWithGoogle("""{"idToken":"$idToken"}""").andExpect {
            status { isForbidden() }
            jsonPath("$.errorType") { value("AGE_CONFIRMATION_REQUIRED") }
            header { doesNotExist(HttpHeaders.SET_COOKIE) }
        }
        assertThat(userJpaRepository.count()).isZero()
    }

    @Test
    fun `토큰이 잘못되면 401 이다`() {
        // when & then
        loginWithGoogle("""{"idToken":"abc","ageConfirmed":true}""").andExpect {
            status { isUnauthorized() }
            jsonPath("$.errorType") { value("INVALID_GOOGLE_ID_TOKEN") }
            header { doesNotExist(HttpHeaders.SET_COOKIE) }
            content { string(not(containsString("abc"))) }
        }
    }

    @ParameterizedTest
    @ValueSource(strings = ["{}", """{"idToken":null}""", """{"idToken":""}""", """{"idToken":" "}"""])
    fun `idToken 이 없거나 null 이거나 비면 400 INVALID_REQUEST 다`(body: String) {
        // when & then
        loginWithGoogle(body).andExpect {
            status { isBadRequest() }
            jsonPath("$.errorType") { value("INVALID_REQUEST") }
        }
    }

    @Test
    fun `본문이 없으면 400 이다`() {
        // when & then
        mockMvc
            .post("/v1/auth/google") {
                contentType = MediaType.APPLICATION_JSON
            }.andExpect {
                status { isBadRequest() }
            }
    }

    @Test
    fun `로그아웃하면 그 세션이 지워지고 쿠키를 지운다`() {
        // given
        val login = userService.loginWithGoogle(idToken = idToken, ageConfirmed = true)

        // when
        val response =
            mockMvc
                .post("/v1/auth/logout") {
                    cookie(Cookie("__Host-session", login.token.value))
                }.andExpect {
                    status { isNoContent() }
                }.andReturn()
                .response

        // then
        assertThat(response.getHeaders(HttpHeaders.SET_COOKIE).single())
            .startsWith("__Host-session=;")
            .contains("; Path=/;", "; Max-Age=0;", "; Secure", "; HttpOnly", "; SameSite=Lax")
            .doesNotContain("Domain")
        assertThat(userSessionJpaRepository.count()).isZero()
    }

    @Test
    fun `쿠키가 없어도 로그아웃은 204 다`() {
        // when & then
        mockMvc.post("/v1/auth/logout").andExpect { status { isNoContent() } }
    }

    @ParameterizedTest
    @ValueSource(strings = ["", "unknown-token"])
    fun `쿠키가 비었거나 모르는 값이어도 로그아웃은 204 다`(cookieValue: String) {
        // when & then
        mockMvc
            .post("/v1/auth/logout") {
                cookie(Cookie("__Host-session", cookieValue))
            }.andExpect {
                status { isNoContent() }
            }
    }

    private fun loginWithGoogle(body: String): ResultActionsDsl =
        mockMvc.post("/v1/auth/google") {
            contentType = MediaType.APPLICATION_JSON
            content = body
        }
}
