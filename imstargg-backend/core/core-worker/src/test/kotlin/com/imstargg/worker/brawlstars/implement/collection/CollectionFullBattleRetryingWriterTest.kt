package com.imstargg.worker.brawlstars.implement.collection

import io.mockk.every
import io.mockk.mockk
import io.mockk.verify
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.assertj.core.api.Assertions.catchThrowableOfType
import org.junit.jupiter.api.Test
import org.springframework.dao.DataIntegrityViolationException
import org.springframework.dao.InvalidDataAccessResourceUsageException
import org.springframework.dao.QueryTimeoutException

class CollectionFullBattleRetryingWriterTest {
    private val writer = mockk<CollectionFullBattleWriter>()
    private val sut = CollectionFullBattleRetryingWriter(writer)

    @Test
    fun `유니크 충돌이면 다시 해서 성공한 결과와 다시 한 수를 준다`() {
        // given
        every { writer.write(any()) } throws DataIntegrityViolationException("duplicate battle key") andThen 3

        // when
        val actual = sut.write(emptyList())

        // then
        assertThat(actual).isEqualTo(CollectionFullBattleWriteResult(insertedCount = 3, retryCount = 1))
        verify(exactly = 2) { writer.write(any()) }
    }

    @Test
    fun `세 번 모두 실패하면 재시도 수 2 를 담은 예외를 던진다`() {
        // given
        val last = QueryTimeoutException("lock timeout 3")
        every { writer.write(any()) } throws
            DataIntegrityViolationException("duplicate battle key") andThenThrows
            QueryTimeoutException("lock timeout 2") andThenThrows
            last

        // when
        val actual = catchThrowableOfType(CollectionFullBattleWriteFailedException::class.java) { sut.write(emptyList()) }

        // then
        assertThat(actual.retryCount).isEqualTo(2)
        assertThat(actual.cause).isSameAs(last)
        verify(exactly = 3) { writer.write(any()) }
    }

    @Test
    fun `다른 예외는 다시 하지 않는다`() {
        // given
        every { writer.write(any()) } throws IllegalStateException("unexpected")

        // when & then
        assertThatThrownBy { sut.write(emptyList()) }
            .isInstanceOf(IllegalStateException::class.java)
        verify(exactly = 1) { writer.write(any()) }
    }

    @Test
    fun `다시 한 뒤에 다시 하지 않는 예외가 나면 그때까지 다시 한 수를 담아 감싼다`() {
        // given
        val last = InvalidDataAccessResourceUsageException("bad sql")
        every { writer.write(any()) } throws DataIntegrityViolationException("duplicate battle key") andThenThrows last

        // when
        val actual = catchThrowableOfType(CollectionFullBattleWriteFailedException::class.java) { sut.write(emptyList()) }

        // then
        assertThat(actual.retryCount).isEqualTo(1)
        assertThat(actual.interrupted).isFalse()
        assertThat(actual.cause).isSameAs(last)
        verify(exactly = 2) { writer.write(any()) }
    }

    @Test
    fun `기다리다 인터럽트되면 인터럽트 표시를 되살리고 감싸서 던진다`() {
        // given - 인터럽트 표시가 선 채로 들어가면 첫 쉼에서 InterruptedException 이 난다
        val first = DataIntegrityViolationException("duplicate battle key")
        every { writer.write(any()) } throws first
        Thread.currentThread().interrupt()

        // when
        val actual =
            try {
                catchThrowableOfType(CollectionFullBattleWriteFailedException::class.java) { sut.write(emptyList()) }
            } finally {
                // 표시를 읽으며 지운다 — 남기면 같은 스레드의 다음 테스트로 샌다
                assertThat(Thread.interrupted()).isTrue()
            }

        // then
        assertThat(actual.retryCount).isZero()
        assertThat(actual.interrupted).isTrue()
        assertThat(actual.message).contains("인터럽트")
        assertThat(actual.cause).isSameAs(first)
        assertThat(actual.suppressed).singleElement().isInstanceOf(InterruptedException::class.java)
        verify(exactly = 1) { writer.write(any()) }
    }
}
