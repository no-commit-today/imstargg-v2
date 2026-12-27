package com.imstargg.api.support

/**
 * 로그인한 사용자.
 *
 * 컨트롤러 파라미터에 두면 로그인을 요구한다. 빠뜨리면 공개 API 가 된다.
 */
data class ApiUser(
    val id: Long,
)
