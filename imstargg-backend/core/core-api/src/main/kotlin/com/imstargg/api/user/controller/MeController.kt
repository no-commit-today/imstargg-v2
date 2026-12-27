package com.imstargg.api.user.controller

import com.imstargg.api.support.ApiUser
import com.imstargg.api.user.application.UserService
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
    /** 화면이 로그인 여부를 아는 자리다. 아직 보여 줄 것이 없어 본문이 없다 */
    @GetMapping("/v1/me")
    fun get(user: ApiUser): ResponseEntity<Unit> =
        ResponseEntity
            .noContent()
            .cacheControl(CacheControl.noStore())
            .build()

    @DeleteMapping("/v1/me")
    fun withdraw(user: ApiUser): ResponseEntity<Unit> {
        userService.withdraw(user.id)
        return ResponseEntity
            .noContent()
            .header(HttpHeaders.SET_COOKIE, UserSessionCookie.delete().toString())
            .build()
    }
}
