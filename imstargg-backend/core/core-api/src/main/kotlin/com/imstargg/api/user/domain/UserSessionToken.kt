package com.imstargg.api.user.domain

import java.security.MessageDigest
import java.util.HexFormat

/**
 * 로그인한 사용자가 들고 다니는 세션 토큰의 원문. 이것을 아는 사람은 그 사용자로 로그인된다.
 *
 * 저장할 때는 [hash] 만 쓴다. 원문은 로그에도 남기지 않으므로 글자로 바꾸면 가린다.
 */
@JvmInline
value class UserSessionToken(
    val value: String,
) {
    /** 원문이 충분히 긴 난수라 솔트를 쓰지 않는다 */
    fun hash(): String = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.toByteArray()))

    override fun toString(): String = "UserSessionToken(***)"
}
