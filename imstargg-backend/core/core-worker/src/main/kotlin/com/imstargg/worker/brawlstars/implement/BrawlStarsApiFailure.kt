package com.imstargg.worker.brawlstars.implement

import org.springframework.web.client.HttpClientErrorException
import org.springframework.web.client.HttpServerErrorException
import org.springframework.web.client.ResourceAccessException
import org.springframework.web.client.RestClientResponseException

/**
 * 공식 API 예외를 뜻으로 바꾼 것. [BrawlStarsApiFailureClassifier] 가 만든다. 뒤따르는 동작(삭제 표시·중단·경고 등)은
 * 부르는 쪽이 고르고, 원인 예외는 로그와 다시 던지기에 쓰도록 [exception] 에 둔다.
 */
sealed interface BrawlStarsApiFailure {
    val exception: Exception

    /** 대상이 없다(404) */
    data class NotFound(
        override val exception: HttpClientErrorException.NotFound,
    ) : BrawlStarsApiFailure

    /** 공식 API 가 점검 중이다(503). 점검 등록은 분류기가 이미 했다(등록이 실패해도 이 값이다) */
    data class UnderMaintenance(
        override val exception: HttpServerErrorException.ServiceUnavailable,
    ) : BrawlStarsApiFailure

    /** 404·503 밖의 오류 응답 */
    data class ResponseError(
        override val exception: RestClientResponseException,
    ) : BrawlStarsApiFailure

    /** 응답을 받지 못했다(연결·읽기 시간 초과 등) */
    data class CommunicationError(
        override val exception: ResourceAccessException,
    ) : BrawlStarsApiFailure
}
