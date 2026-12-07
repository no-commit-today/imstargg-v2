package com.imstargg.worker.brawlstars.implement.club

import com.imstargg.CoreWorkerContextTest
import com.imstargg.client.brawlstars.response.ClubResponse
import com.ninjasquad.springmockk.MockkBean
import io.mockk.every
import io.mockk.verify
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.Test
import org.springframework.dao.DataIntegrityViolationException
import org.springframework.transaction.TransactionStatus
import org.springframework.transaction.interceptor.TransactionAspectSupport

/**
 * 재시도 경계를 결정적으로 고정한다. 실제 동시 INSERT 경합은 [ClubUpdaterConcurrencyTest] 가 본다 — 그 테스트는
 * 충돌이 실제로 나야만 재시도를 거치므로, 재시도가 꺼져도 통과할 수 있다.
 */
class ClubUpdaterRetryTest(
    private val sut: ClubUpdater,
) : CoreWorkerContextTest() {
    @MockkBean
    private lateinit var clubRepository: ClubRepository

    @Test
    fun `유니크 충돌이 나면 새 트랜잭션에서 한 번 더 시도한다`() {
        // given
        val transactions = mutableListOf<TransactionStatus>()
        every { clubRepository.findWithLockByBrawlStarsTag(any()) } returns null
        every { clubRepository.save(any()) } answers {
            transactions += TransactionAspectSupport.currentTransactionStatus()
            if (transactions.size == 1) throw DataIntegrityViolationException("duplicate club tag")
            firstArg()
        }

        // when
        sut.update(createClubResponse("#RETRY1"))

        // then
        verify(exactly = 2) { clubRepository.save(any()) }
        assertThat(transactions[1]).isNotSameAs(transactions[0])
        assertThat(transactions).allMatch { it.isNewTransaction }
    }

    @Test
    fun `다시 시도해도 유니크 충돌이면 예외를 던진다`() {
        // given
        every { clubRepository.findWithLockByBrawlStarsTag(any()) } returns null
        every { clubRepository.save(any()) } throws DataIntegrityViolationException("duplicate club tag")

        // when & then
        assertThatThrownBy { sut.update(createClubResponse("#RETRY2")) }
            .isInstanceOf(DataIntegrityViolationException::class.java)
        verify(exactly = 2) { clubRepository.save(any()) }
    }

    private fun createClubResponse(tag: String) =
        ClubResponse(
            tag = tag,
            name = "Test Club",
            description = "desc",
            type = "open",
            badgeId = 1L,
            requiredTrophies = 0,
            trophies = 100,
            members = emptyList(),
        )
}
