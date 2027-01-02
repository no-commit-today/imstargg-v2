package com.imstargg.worker.brawlstars.implement

import com.imstargg.CoreWorkerContextTest
import com.imstargg.infrastructure.db.core.brawlstars.system.repository.BrawlStarsApiMaintenanceJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.worker.brawlstars.implement.maintenance.BrawlStarsApiMaintenanceAutoRegistrar
import io.mockk.every
import io.mockk.mockk
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.springframework.http.HttpHeaders
import org.springframework.http.HttpStatus
import org.springframework.transaction.CannotCreateTransactionException
import org.springframework.web.client.HttpClientErrorException
import org.springframework.web.client.HttpServerErrorException
import org.springframework.web.client.ResourceAccessException
import java.net.SocketTimeoutException

class BrawlStarsApiFailureClassifierTest(
    private val sut: BrawlStarsApiFailureClassifier,
    private val brawlStarsApiMaintenanceRepository: BrawlStarsApiMaintenanceJpaRepository,
    private val cleanUp: CleanUp,
) : CoreWorkerContextTest() {
    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `404 는 오류 응답이 아니라 NotFound 로 가른다`() {
        // given
        val ex = HttpClientErrorException.create(HttpStatus.NOT_FOUND, "Not Found", HttpHeaders(), ByteArray(0), null)

        // when
        val result = sut.classify(ex)

        // then
        assertThat(result).isEqualTo(BrawlStarsApiFailure.NotFound(ex as HttpClientErrorException.NotFound))
        assertThat(brawlStarsApiMaintenanceRepository.count()).isEqualTo(0)
    }

    @Test
    fun `503 은 오류 응답이 아니라 UnderMaintenance 로 가르고 점검을 등록한다`() {
        // given
        val ex = serviceUnavailable()

        // when
        val result = sut.classify(ex)

        // then
        assertThat(result).isEqualTo(BrawlStarsApiFailure.UnderMaintenance(ex as HttpServerErrorException.ServiceUnavailable))
        assertThat(brawlStarsApiMaintenanceRepository.count()).isEqualTo(1)
    }

    @Test
    fun `503 을 여러 번 갈라도 활성 점검은 하나다`() {
        // when
        repeat(3) { sut.classify(serviceUnavailable()) }

        // then
        assertThat(brawlStarsApiMaintenanceRepository.count()).isEqualTo(1)
    }

    @Test
    fun `503 에서 점검 등록이 던져도 UnderMaintenance 로 가른다`() {
        // given
        val registrar = mockk<BrawlStarsApiMaintenanceAutoRegistrar>()
        every { registrar.register() } throws CannotCreateTransactionException("connection timeout")
        val ex = serviceUnavailable()

        // when
        val result = BrawlStarsApiFailureClassifier(registrar).classify(ex)

        // then
        assertThat(result).isEqualTo(BrawlStarsApiFailure.UnderMaintenance(ex as HttpServerErrorException.ServiceUnavailable))
    }

    @Test
    fun `404·503 밖의 오류 응답은 ResponseError 로 가르고 점검을 등록하지 않는다`() {
        // given
        val ex = HttpServerErrorException.create(HttpStatus.BAD_GATEWAY, "Bad Gateway", HttpHeaders(), ByteArray(0), null)

        // when
        val result = sut.classify(ex)

        // then
        assertThat(result).isEqualTo(BrawlStarsApiFailure.ResponseError(ex))
        assertThat(brawlStarsApiMaintenanceRepository.count()).isEqualTo(0)
    }

    @Test
    fun `응답을 받지 못하면 CommunicationError 로 가른다`() {
        // given
        val ex = ResourceAccessException("I/O error on GET request: Read timed out", SocketTimeoutException("Read timed out"))

        // when
        val result = sut.classify(ex)

        // then
        assertThat(result).isEqualTo(BrawlStarsApiFailure.CommunicationError(ex))
    }

    @Test
    fun `공식 API 예외가 아니면 null 이다`() {
        // when
        val result = sut.classify(IllegalArgumentException("전투를 만들 수 없다"))

        // then
        assertThat(result).isNull()
        assertThat(brawlStarsApiMaintenanceRepository.count()).isEqualTo(0)
    }

    private fun serviceUnavailable(): HttpServerErrorException =
        HttpServerErrorException.create(HttpStatus.SERVICE_UNAVAILABLE, "Service Unavailable", HttpHeaders(), ByteArray(0), null)
}
