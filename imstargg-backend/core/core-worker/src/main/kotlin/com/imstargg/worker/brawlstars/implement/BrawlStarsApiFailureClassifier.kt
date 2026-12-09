package com.imstargg.worker.brawlstars.implement

import com.imstargg.worker.brawlstars.implement.maintenance.BrawlStarsApiMaintenanceAutoRegistrar
import org.springframework.stereotype.Component
import org.springframework.web.client.HttpClientErrorException
import org.springframework.web.client.HttpServerErrorException
import org.springframework.web.client.ResourceAccessException
import org.springframework.web.client.RestClientResponseException

/**
 * 공식 API 예외를 [BrawlStarsApiFailure] 로 바꾸는 한 자리. 503 이면 여기서 점검을 등록한다 — 점검 중이면 새로고침과
 * 수집을 멈춘다는 규칙을 부르는 쪽마다 지키지 않아도 되게 한다.
 *
 * 예외를 값으로 받는다. 축적은 가상 스레드에서 받은 예외를 들고 와 한 스레드에서 차례로 부르므로 등록이 동시에 일어나지
 * 않는다. 등록은 이미 활성 점검이 있으면 건너뛰므로 같은 틱에 여러 번 불려도 점검은 하나다.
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
                brawlStarsApiMaintenanceAutoRegistrar.register()
                BrawlStarsApiFailure.UnderMaintenance(ex)
            }
            is RestClientResponseException -> BrawlStarsApiFailure.ResponseError(ex)
            is ResourceAccessException -> BrawlStarsApiFailure.CommunicationError(ex)
            else -> null
        }
}
