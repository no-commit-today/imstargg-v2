package com.imstargg.worker.brawlstars.implement.collection

import io.mockk.every
import io.mockk.mockk
import io.mockk.verify
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.assertj.core.api.Assertions.catchThrowableOfType
import org.junit.jupiter.api.Test
import org.springframework.dao.DataIntegrityViolationException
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
}
