package com.imstargg.api.user.controller

import com.imstargg.api.support.ApiUser
import com.imstargg.api.user.application.UserService
import jakarta.servlet.http.HttpServletRequest
import org.springframework.http.CacheControl
import org.springframework.http.HttpHeaders
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.DeleteMapping
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.RestController

@RestController
class MeController(
    private val userService: UserService,
) {
    /**
     * 화면이 로그인 여부를 아는 자리다. 아직 보여 줄 것이 없어 본문이 없다.
     *
     * 화면을 열 때마다 부르므로 여기서 세션을 연장한다. `GET` 이지만 다른 사이트가 일으켜도 로그인 기간이 늘 뿐이다.
     */
    @GetMapping("/v1/me")
    fun get(
        user: ApiUser,
        request: HttpServletRequest,
    ): ResponseEntity<Unit> {
        val extended = UserSessionCookie.read(request)?.let { userService.extendSession(it) }
        val response = ResponseEntity.noContent().cacheControl(CacheControl.noStore())
        extended?.let { response.header(HttpHeaders.SET_COOKIE, UserSessionCookie.create(it).toString()) }
        return response.build()
    }

    @DeleteMapping("/v1/me")
    fun withdraw(user: ApiUser): ResponseEntity<Unit> {
        userService.withdraw(user.id)
        return ResponseEntity
            .noContent()
            .header(HttpHeaders.SET_COOKIE, UserSessionCookie.delete().toString())
            .build()
    }
}
