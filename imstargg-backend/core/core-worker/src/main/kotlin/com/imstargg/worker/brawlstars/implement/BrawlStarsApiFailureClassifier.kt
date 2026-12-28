package com.imstargg.worker.brawlstars.implement

import com.imstargg.worker.brawlstars.implement.maintenance.BrawlStarsApiMaintenanceAutoRegistrar
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.stereotype.Component
import org.springframework.web.client.HttpClientErrorException
import org.springframework.web.client.HttpServerErrorException
import org.springframework.web.client.ResourceAccessException
import org.springframework.web.client.RestClientResponseException

private val log = KotlinLogging.logger {}

/**
 * 공식 API 예외를 [BrawlStarsApiFailure] 로 바꾸는 한 자리. 503 이면 여기서 점검을 등록한다 — 점검 중이면 새로고침과
 * 수집을 멈춘다는 규칙을 부르는 쪽마다 지키지 않아도 되게 한다.
 *
 * 예외를 값으로 받는다(축적은 가상 스레드에서 받은 예외를 들고 와 한 스레드에서 차례로 부른다). 등록은 동시에 일어날 수
 * 있다 — 스냅샷 순회는 새로 받기마다 가상 스레드에서 부르고, 스케줄러와 파드도 여럿이다. 등록은 이미 활성 점검이 있으면
 * 건너뛰지만 확인 뒤 저장이라 함께 불리면 점검 줄이 둘 생길 수 있다. 읽는 쪽이 모두 있는지만 보므로 무해하다.
 */
@Component
class BrawlStarsApiFailureClassifier(
    private val brawlStarsApiMaintenanceAutoRegistrar: BrawlStarsApiMaintenanceAutoRegistrar,
) {
    /**
     * 공식 API 예외가 아니면 null. 상태별 하위 타입을 [RestClientResponseException] 보다 먼저 가른다.
     */
    fun classify(ex: Throwable): BrawlStarsApiFailure? =
        when (ex) {
            is HttpClientErrorException.NotFound -> BrawlStarsApiFailure.NotFound(ex)
            is HttpServerErrorException.ServiceUnavailable -> {
                registerMaintenance()
                BrawlStarsApiFailure.UnderMaintenance(ex)
            }
            is RestClientResponseException -> BrawlStarsApiFailure.ResponseError(ex)
            is ResourceAccessException -> BrawlStarsApiFailure.CommunicationError(ex)
            else -> null
        }

    /** 등록(DB 쓰기)이 던져도 503 은 점검이다. 부르는 쪽이 실패가 아니라 점검으로 다루게 삼킨다. 등록은 다음 503 이 다시 한다. */
    private fun registerMaintenance() {
        try {
            brawlStarsApiMaintenanceAutoRegistrar.register()
        } catch (ex: Exception) {
            log.warn(ex) { "[BrawlStars API 점검] 점검 등록 실패 — 503 은 점검으로 다룬다" }
        }
    }
}
