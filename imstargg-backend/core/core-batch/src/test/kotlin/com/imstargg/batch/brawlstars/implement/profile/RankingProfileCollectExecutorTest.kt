package com.imstargg.batch.brawlstars.implement.profile

import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.catchThrowableOfType
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.extension.ExtendWith
import org.springframework.boot.test.system.CapturedOutput
import org.springframework.boot.test.system.OutputCaptureExtension
import org.springframework.http.HttpHeaders
import org.springframework.http.HttpStatus
import org.springframework.web.client.HttpServerErrorException
import java.util.concurrent.ConcurrentLinkedQueue
import java.util.concurrent.CyclicBarrier
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger

@ExtendWith(OutputCaptureExtension::class)
class RankingProfileCollectExecutorTest {
    private val sut = RankingProfileCollectExecutor()

    @Test
    fun `모든 대상을 한 번씩 부르고 결과를 세어 한 줄로 남긴다`(output: CapturedOutput) {
        // given
        val called = ConcurrentLinkedQueue<String>()

        // when
        sut.execute("step", listOf("#S1", "#S2", "#A", "#N", "#F")) { tag ->
            called += tag
            when (tag) {
                "#A" -> RankingProfileCollectOutcome.ALREADY_SAVED
                "#N" -> RankingProfileCollectOutcome.NOT_FOUND
                "#F" -> throw IllegalArgumentException("boom")
                else -> RankingProfileCollectOutcome.SAVED
            }
        }

        // then
        assertThat(called).containsExactlyInAnyOrder("#S1", "#S2", "#A", "#N", "#F")
        assertThat(output.out)
            .contains("[step] 대상 5건 - 저장 2건, 이미 있음 1건, 없음 1건, 실패 1건, 남음 0건")
            .contains("[step] 수집 실패 tag=#F")
    }

    @Test
    fun `네 개를 함께 처리한다`() {
        // given
        val barrier = CyclicBarrier(4)

        // when
        sut.execute("step", tags(4)) {
            barrier.await(5, TimeUnit.SECONDS)
            RankingProfileCollectOutcome.SAVED
        }

        // then - 넷이 함께 돌지 않으면 장벽이 깨져 넷 모두 실패한다
        assertThat(barrier.isBroken).isFalse()
    }

    @Test
    fun `넷보다 많이 함께 처리하지 않는다`() {
        // given
        val running = AtomicInteger()
        val maxRunning = AtomicInteger()

        // when
        sut.execute("step", tags(40)) {
            maxRunning.accumulateAndGet(running.incrementAndGet(), ::maxOf)
            Thread.sleep(5)
            running.decrementAndGet()
            RankingProfileCollectOutcome.SAVED
        }

        // then
        assertThat(maxRunning.get()).isLessThanOrEqualTo(4)
    }

    @Test
    fun `실패해도 다음 대상으로 넘어간다`(output: CapturedOutput) {
        // given - 다섯에 하나는 성공한다. 끝나는 차례가 섞여도 넷이 함께 도는 한 실패가 20번 이어질 수 없다
        val count = AtomicInteger()

        // when
        sut.execute("step", tags(100)) { tag ->
            count.incrementAndGet()
            if (tag.removePrefix("#").toInt() % 5 != 0) throw IllegalArgumentException("boom")
            RankingProfileCollectOutcome.SAVED
        }

        // then
        assertThat(count.get()).isEqualTo(100)
        assertThat(output.out).contains("저장 20건, 이미 있음 0건, 없음 0건, 실패 80건, 남음 0건")
    }

    @Test
    fun `잇달아 20번 실패하면 멈추고 실패로 끝낸다`(output: CapturedOutput) {
        // given
        val count = AtomicInteger()

        // when
        val ex =
            catchThrowableOfType(IllegalStateException::class.java) {
                sut.execute("step", tags(100)) {
                    count.incrementAndGet()
                    throw IllegalArgumentException("boom")
                }
            }

        // then
        assertThat(ex).isNotNull()
        assertThat(ex.cause).isInstanceOf(IllegalArgumentException::class.java)
        assertThat(count.get()).isBetween(20, 23)
        assertThat(output.out).contains("실패 ${count.get()}건, 남음 ${100 - count.get()}건")
    }

    @Test
    fun `점검이면 새 대상을 꺼내지 않고 그 예외를 올린다`(output: CapturedOutput) {
        // given
        val called = ConcurrentLinkedQueue<String>()

        // when
        val ex =
            catchThrowableOfType(HttpServerErrorException.ServiceUnavailable::class.java) {
                sut.execute("step", tags(100)) {
                    called += it
                    throw serviceUnavailable()
                }
            }

        // then
        assertThat(ex).isNotNull()
        assertThat(called.size).isLessThanOrEqualTo(4)
        assertThat(output.out).contains("[step] 대상 100건 - 저장 0건, 이미 있음 0건, 없음 0건, 실패 0건, 남음 100건")
    }

    @Test
    fun `점검으로 멈출 때 하던 것은 끝내고 센다`(output: CapturedOutput) {
        // given
        val barrier = CyclicBarrier(4)

        // when
        catchThrowableOfType(HttpServerErrorException.ServiceUnavailable::class.java) {
            sut.execute("step", tags(100)) { tag ->
                barrier.await(5, TimeUnit.SECONDS)
                if (tag == "#1") throw serviceUnavailable()
                Thread.sleep(50)
                RankingProfileCollectOutcome.SAVED
            }
        }

        // then
        assertThat(output.out).contains("저장 3건, 이미 있음 0건, 없음 0건, 실패 0건, 남음 97건")
    }

    @Test
    fun `Error 는 넘기지 않고 올린다`() {
        // given
        val count = AtomicInteger()

        // when
        val ex =
            catchThrowableOfType(OutOfMemoryError::class.java) {
                sut.execute("step", tags(100)) {
                    count.incrementAndGet()
                    throw OutOfMemoryError("boom")
                }
            }

        // then
        assertThat(ex).isNotNull()
        assertThat(count.get()).isLessThanOrEqualTo(4)
    }

    @Test
    fun `대상이 없으면 부르지 않고 끝난다`(output: CapturedOutput) {
        // when
        sut.execute("step", emptyList()) { error("부르지 않아야 한다") }

        // then
        assertThat(output.out).contains("[step] 대상 0건")
    }

    private fun tags(count: Int): List<String> = (1..count).map { "#$it" }

    private fun serviceUnavailable(): HttpServerErrorException =
        HttpServerErrorException.create(HttpStatus.SERVICE_UNAVAILABLE, "점검", HttpHeaders(), ByteArray(0), null)
}
