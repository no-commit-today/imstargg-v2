package com.imstargg.api.user.controller

import com.imstargg.api.user.application.UserService
import com.imstargg.api.user.controller.request.GoogleLoginRequest
import jakarta.servlet.http.HttpServletRequest
import jakarta.validation.Valid
import org.springframework.http.HttpHeaders
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RestController

@RestController
class AuthController(
    private val userService: UserService,
) {
    @PostMapping("/v1/auth/google")
    fun loginWithGoogle(
        @Valid @RequestBody request: GoogleLoginRequest,
    ): ResponseEntity<Unit> {
        val login =
            userService.loginWithGoogle(
                idToken = requireNotNull(request.idToken),
                ageConfirmed = request.ageConfirmed,
            )
        return ResponseEntity
            .noContent()
            .header(HttpHeaders.SET_COOKIE, UserSessionCookie.create(login).toString())
            .build()
    }

    /** 로그인하지 않았어도 성공이다 */
    @PostMapping("/v1/auth/logout")
    fun logout(request: HttpServletRequest): ResponseEntity<Unit> {
        UserSessionCookie.read(request)?.let { userService.logout(it) }
        return ResponseEntity
            .noContent()
            .header(HttpHeaders.SET_COOKIE, UserSessionCookie.delete().toString())
            .build()
    }
}
