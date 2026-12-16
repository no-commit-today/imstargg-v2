package com.imstargg.worker.brawlstars.implement.collection

import com.imstargg.CoreWorkerContextTest
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionResultBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionResultBattleJpaRepository
import com.imstargg.worker.brawlstars.domain.Battle
import com.imstargg.worker.brawlstars.domain.BattleEvent
import com.ninjasquad.springmockk.MockkBean
import io.mockk.every
import io.mockk.verify
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.dao.DataIntegrityViolationException
import org.springframework.dao.QueryTimeoutException
import java.time.Instant

/**
 * 집계 재시도 경계를 고정한다. 빈 배틀 목록으로도 [CollectionBattleAggregateApplier] 는 기존 배틀 키를 조회하므로,
 * 그 조회에 DB 오류를 넣어 시도 횟수를 센다.
 */
class CollectionBattleRetryableAggregatorTest(
    private val sut: CollectionBattleRetryableAggregator,
) : CoreWorkerContextTest() {
    @MockkBean
    private lateinit var collectionResultBattleRepository: CollectionResultBattleJpaRepository

    @BeforeEach
    fun setUp() {
        every { collectionResultBattleRepository.saveAll(any<List<CollectionResultBattleEntity>>()) } returns emptyList()
    }

    @Test
    fun `일시적 DB 오류는 두 번까지 다시 시도한다`() {
        // given
        var attempts = 0
        every { collectionResultBattleRepository.findAllBattleKeysByCollectionResultBattles(any()) } answers {
            attempts++
            if (attempts < 3) throw QueryTimeoutException("lock timeout")
            emptySet()
        }

        // when
        sut.aggregate(emptyList())

        // then
        verify(exactly = 3) { collectionResultBattleRepository.findAllBattleKeysByCollectionResultBattles(any()) }
    }

    @Test
    fun `다시 시도해 성공하면 마지막 시도의 수집 필터 수만 돌려준다`() {
        // given - 7일보다 오래된 전투 하나. 세 번 시도해도 한 번만 센다
        var attempts = 0
        every { collectionResultBattleRepository.findAllBattleKeysByCollectionResultBattles(any()) } answers {
            attempts++
            if (attempts < 3) throw QueryTimeoutException("lock timeout")
            emptySet()
        }
        val staleBattle =
            Battle(
                battleKey = "stale-battle-key",
                battleAt = Instant.EPOCH,
                event = BattleEvent(brawlStarsId = 1L, modeBrawlStarsName = "knockout", modeBrawlStarsId = 20L, map = "map"),
                mode = "knockout",
                type = "ranked",
                result = "victory",
                duration = 100,
                starPlayerBrawlStarsTag = null,
                playerBrawlStarsTag = "#A1",
                battleRank = null,
                trophyChange = null,
                teams = emptyList(),
            )

        // when
        val actual = sut.aggregate(listOf(staleBattle))

        // then
        assertThat(attempts).isEqualTo(3)
        assertThat(
            actual.filterCounts.filteredBattles.values
                .sum(),
        ).isEqualTo(1)
    }

    @Test
    fun `세 번 모두 유니크 충돌이면 예외를 던진다`() {
        // given
        every { collectionResultBattleRepository.findAllBattleKeysByCollectionResultBattles(any()) } throws
            DataIntegrityViolationException("duplicate battle key")

        // when & then
        assertThatThrownBy { sut.aggregate(emptyList()) }
            .isInstanceOf(DataIntegrityViolationException::class.java)
        verify(exactly = 3) { collectionResultBattleRepository.findAllBattleKeysByCollectionResultBattles(any()) }
    }

    @Test
    fun `재시도 대상이 아닌 예외는 다시 시도하지 않는다`() {
        // given
        every { collectionResultBattleRepository.findAllBattleKeysByCollectionResultBattles(any()) } throws
            IllegalStateException("unexpected")

        // when & then
        assertThatThrownBy { sut.aggregate(emptyList()) }
            .isInstanceOf(IllegalStateException::class.java)
        verify(exactly = 1) { collectionResultBattleRepository.findAllBattleKeysByCollectionResultBattles(any()) }
    }
}
