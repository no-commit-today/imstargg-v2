package com.imstargg.worker.renewal.implement

import com.imstargg.CoreWorkerContextTest
import com.imstargg.core.enums.RenewalStatus
import com.imstargg.core.enums.RenewalType
import com.imstargg.infrastructure.db.core.renewal.repository.RenewalJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.infrastructure.db.core.test.fixture.RenewalEntityFixture.Companion.aRenewalEntity
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.orm.ObjectOptimisticLockingFailureException
import java.time.Clock
import java.util.concurrent.CyclicBarrier
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

class RenewalProcessorConcurrencyTest(
    private val sut: RenewalProcessor,
    private val renewalRepository: RenewalJpaRepository,
    private val jdbcTemplate: JdbcTemplate,
    private val clock: Clock,
    private val cleanUp: CleanUp,
) : CoreWorkerContextTest() {
    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `동시에 같은 renewal을 executing하면 하나만 성공하고 나머지는 ObjectOptimisticLockingFailureException이 발생한다`() {
        // given
        val tag = "#PLAYER_CONC"
        val entity = aRenewalEntity().withBrawlStarsTag(tag).build()
        entity.toPending()
        renewalRepository.save(entity)

        val readBarrier = CyclicBarrier(3)
        val executeBarrier = CyclicBarrier(3)
        val executor = Executors.newFixedThreadPool(2)

        // when
        val futures =
            (1..2).map {
                executor.submit<Exception?> {
                    // 두 스레드 모두 같은 version의 엔티티를 조회
                    val renewal = renewalRepository.findByBrawlStarsTagAndType(tag, RenewalType.PLAYER)!!
                    readBarrier.await(10, TimeUnit.SECONDS)

                    // 두 스레드 모두 조회 완료 후 동시에 executing 호출
                    executeBarrier.await(10, TimeUnit.SECONDS)
                    try {
                        sut.executing(renewal)
                        null
                    } catch (e: Exception) {
                        e
                    }
                }
            }

        // 메인 스레드도 barrier에 참여하여 동기화 제어
        readBarrier.await(10, TimeUnit.SECONDS)
        executeBarrier.await(10, TimeUnit.SECONDS)

        val results = futures.map { it.get(10, TimeUnit.SECONDS) }
        executor.shutdown()

        // then
        val successes = results.filter { it == null }
        val failures = results.filterNotNull()

        assertThat(successes).hasSize(1)
        assertThat(failures).hasSize(1)
        assertThat(failures[0]).isInstanceOf(ObjectOptimisticLockingFailureException::class.java)

        val saved = renewalRepository.findByBrawlStarsTagAndType(tag, RenewalType.PLAYER)!!
        assertThat(saved.status).isEqualTo(RenewalStatus.EXECUTING)
        assertThat(saved.version).isEqualTo(1L)
    }

    @Test
    fun `failIfUnchanged 는 그 사이 다른 실행이 갱신을 바꿨으면 덮어쓰지 않는다`() {
        // given - 우리가 든 실행 중 갱신(버전 1)과 달리, DB 에서는 재요청으로 시작된 다른 실행이 EXECUTING 으로 바꿔 두었다
        val tag = "#PLAYER_FAIL_STALE"
        val entity = aRenewalEntity().withBrawlStarsTag(tag).build()
        entity.toPending()
        renewalRepository.save(entity)
        val held = sut.executing(renewalRepository.findByBrawlStarsTagAndType(tag, RenewalType.PLAYER)!!)
        jdbcTemplate.update("update renewal set version = version + 1 where brawlstars_tag = ?", tag)

        // when
        sut.failIfUnchanged(held)

        // then
        val saved = renewalRepository.findByBrawlStarsTagAndType(tag, RenewalType.PLAYER)!!
        assertThat(saved.status).isEqualTo(RenewalStatus.EXECUTING)
        assertThat(saved.version).isEqualTo(held.version + 1)
    }

    @Test
    fun `failIfUnchanged 는 아무도 바꾸지 않은 진행 중 갱신을 FAILED 로 끝낸다 - 메모리 상태는 믿지 않는다`() {
        // given - 완료 전이가 메모리에서만 COMPLETED 로 바꿔 두고 커밋에 실패한 모양
        val tag = "#PLAYER_FAIL_SAME"
        val entity = aRenewalEntity().withBrawlStarsTag(tag).build()
        entity.toPending()
        renewalRepository.save(entity)
        val held = sut.executing(renewalRepository.findByBrawlStarsTagAndType(tag, RenewalType.PLAYER)!!)
        held.toCompleted(clock)

        // when
        sut.failIfUnchanged(held)

        // then
        val saved = renewalRepository.findByBrawlStarsTagAndType(tag, RenewalType.PLAYER)!!
        assertThat(saved.status).isEqualTo(RenewalStatus.FAILED)
    }
}
