package com.imstargg.api.user.controller

import com.imstargg.CoreApiContextTest
import com.imstargg.api.config.ApiExceptionHandler
import com.imstargg.api.support.ApiUser
import com.imstargg.api.user.GoogleIdTokenFixture.Companion.aGoogleIdToken
import com.imstargg.api.user.application.UserService
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.infrastructure.db.core.user.repository.UserJpaRepository
import jakarta.servlet.http.Cookie
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.setup.MockMvcBuilders.standaloneSetup
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.ResponseBody
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping
import java.time.Clock

class ApiUserArgumentResolverTest(
    private val sut: ApiUserArgumentResolver,
    private val userService: UserService,
    private val userJpaRepository: UserJpaRepository,
    private val cleanUp: CleanUp,
    clock: Clock,
) : CoreApiContextTest() {
    private val mockMvc =
        standaloneSetup(ProbeController())
            .setCustomHandlerMapping { ProbeHandlerMapping() }
            .setCustomArgumentResolvers(sut)
            .setControllerAdvice(ApiExceptionHandler(clock))
            .build()

    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `쿠키가 있으면 그 사용자의 ID 가 온다`() {
        // given
        val login = userService.loginWithGoogle(idToken = aGoogleIdToken().build(), ageConfirmed = true)
        val userId = userJpaRepository.findAll().single().id

        // when & then
        mockMvc
            .get("/probe/user") {
                cookie(Cookie("__Host-session", login.token.value))
            }.andExpect {
                status { isOk() }
                content { string("$userId") }
            }
    }

    @Test
    fun `쿠키가 없으면 401 이고, 요청에 id 를 넣어도 마찬가지다`() {
        // when & then
        mockMvc.get("/probe/user?id=1").andExpect {
            status { isUnauthorized() }
            jsonPath("$.errorType") { value("AUTHENTICATION_REQUIRED") }
        }
    }

    @Test
    fun `ApiUser 가 없는 컨트롤러는 잘못된 쿠키가 와도 그대로 답한다`() {
        // when & then
        mockMvc
            .get("/probe/open") {
                cookie(Cookie("__Host-session", "unknown-token"))
            }.andExpect {
                status { isOk() }
                content { string("open") }
            }
    }

    /** 스테레오타입 애노테이션을 달면 다른 컨텍스트 시험에 스캔된다 */
    private class ProbeController {
        @GetMapping("/probe/user")
        @ResponseBody
        fun user(user: ApiUser): String = "${user.id}"

        @GetMapping("/probe/open")
        @ResponseBody
        fun open(): String = "open"
    }

    /** 기본 매핑은 `@Controller` 가 붙은 것만 컨트롤러로 봐서 [ProbeController] 를 놓친다 */
    private class ProbeHandlerMapping : RequestMappingHandlerMapping() {
        override fun isHandler(beanType: Class<*>): Boolean = beanType == ProbeController::class.java
    }
}
