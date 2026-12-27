package com.imstargg.api.support

import org.springframework.boot.logging.LogLevel
import org.springframework.http.HttpStatus

enum class ErrorType(
    val status: HttpStatus,
    val message: String,
    val logLevel: LogLevel,
) {
    DEFAULT_ERROR(HttpStatus.INTERNAL_SERVER_ERROR, "서버에 문제가 발생했습니다.", LogLevel.ERROR),
    INVALID_REQUEST(HttpStatus.BAD_REQUEST, "잘못된 값이 입력되었습니다.", LogLevel.DEBUG),
    NOT_FOUND(HttpStatus.NOT_FOUND, "해당 데이터를 찾을 수 없습니다.", LogLevel.DEBUG),

    RENEWAL_ALREADY_IN_PROGRESS(HttpStatus.CONFLICT, "갱신이 이미 진행 중입니다.", LogLevel.DEBUG),
    BRAWLSTARS_API_UNDER_MAINTENANCE(HttpStatus.SERVICE_UNAVAILABLE, "브롤스타즈 API가 점검 중입니다.", LogLevel.INFO),

    AUTHENTICATION_REQUIRED(HttpStatus.UNAUTHORIZED, "로그인이 필요합니다.", LogLevel.DEBUG),
    INVALID_GOOGLE_ID_TOKEN(HttpStatus.UNAUTHORIZED, "구글 로그인 정보를 확인할 수 없습니다.", LogLevel.DEBUG),
    AGE_CONFIRMATION_REQUIRED(HttpStatus.FORBIDDEN, "만 14세 이상 확인이 필요합니다.", LogLevel.DEBUG),
}
