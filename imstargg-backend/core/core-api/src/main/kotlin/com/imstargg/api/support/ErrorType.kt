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
    PLAYER_DELETED(HttpStatus.GONE, "삭제된 플레이어입니다.", LogLevel.DEBUG),
    CLUB_DELETED(HttpStatus.GONE, "삭제된 클럽입니다.", LogLevel.DEBUG),
    BRAWLSTARS_API_UNDER_MAINTENANCE(HttpStatus.SERVICE_UNAVAILABLE, "브롤스타즈 API가 점검 중입니다.", LogLevel.INFO),
}
