package com.imstargg.api.user.controller.request

import jakarta.validation.constraints.NotBlank

/**
 * @property idToken 브라우저의 구글 버튼이 받은 ID 토큰
 * @property ageConfirmed 만 14세 이상임을 확인했다. 이미 가입한 사용자에게는 보지 않는다
 */
data class GoogleLoginRequest(
    @field:NotBlank
    val idToken: String?,
    val ageConfirmed: Boolean = false,
) {
    /** Spring 이 읽은 요청 본문을 DEBUG 로그에 남기므로 토큰 원문을 뺀다 */
    override fun toString(): String = "GoogleLoginRequest(ageConfirmed=$ageConfirmed)"
}
