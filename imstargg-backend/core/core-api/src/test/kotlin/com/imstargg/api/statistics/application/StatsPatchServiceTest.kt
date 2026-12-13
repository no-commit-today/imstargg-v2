package com.imstargg.api.statistics.application

import com.imstargg.CoreApiContextTest
import com.imstargg.api.statistics.domain.StatsPatches
import com.imstargg.api.support.CacheNames
import com.imstargg.api.support.CoreException
import com.imstargg.api.support.ErrorType
import com.imstargg.infrastructure.db.core.brawlstars.patch.BrawlStarsPatchEntity
import com.imstargg.infrastructure.db.core.brawlstars.patch.repository.BrawlStarsPatchJpaRepository
import com.imstargg.infrastructure.db.core.statistics.StatsCheckpointEntity
import com.imstargg.infrastructure.db.core.statistics.repository.StatsCheckpointJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.cache.CacheManager
import java.time.Instant
import java.time.LocalDate

class StatsPatchServiceTest(
    private val sut: StatsPatchService,
    private val cleanUp: CleanUp,
    private val cacheManager: CacheManager,
    private val brawlStarsPatchJpaRepository: BrawlStarsPatchJpaRepository,
    private val statsCheckpointJpaRepository: StatsCheckpointJpaRepository,
) : CoreApiContextTest() {
    @BeforeEach
    fun setUp() {
        cleanUp.all()
        cacheManager.getCache(CacheNames.STATISTICS)?.clear()
    }

    @AfterEach
    fun tearDown() {
        cacheManager.getCache(CacheNames.STATISTICS)?.clear()
    }

    @Test
    fun `없는 패치일이면 NOT_FOUND 다`() {
        assertThatThrownBy { sut.getPatch(LocalDate.of(2026, 1, 1)) }
            .isInstanceOfSatisfying(CoreException::class.java) {
                assertThat(it.errorType).isEqualTo(ErrorType.NOT_FOUND)
            }
    }

    @Test
    fun `선택할 수 없는 패치일이면 NOT_FOUND 다`() {
        // given
        brawlStarsPatchJpaRepository.save(BrawlStarsPatchEntity(LocalDate.of(2026, 11, 11), ""))

        // then
        assertThatThrownBy { sut.getPatch(LocalDate.of(2026, 11, 11)) }
            .isInstanceOfSatisfying(CoreException::class.java) {
                assertThat(it.errorType).isEqualTo(ErrorType.NOT_FOUND)
            }
    }

    @Test
    fun `3개 밖의 패치일은 받는다`() {
        // given
        val dates = listOf(LocalDate.of(2026, 8, 1), LocalDate.of(2026, 9, 1), LocalDate.of(2026, 10, 1), LocalDate.of(2026, 11, 1))
        dates.forEach { date ->
            val patch = brawlStarsPatchJpaRepository.save(BrawlStarsPatchEntity(date, ""))
            statsCheckpointJpaRepository.saveAll(
                StatsPatches.REQUIRED_STATS_TYPES.map {
                    StatsCheckpointEntity(
                        statsType = it,
                        brawlStarsPatchId = patch.id!!,
                        lastReadBattleId = 1L,
                        appliedStartDate = date,
                        appliedEndDate = null,
                        lastBattleAt = Instant.parse("2026-11-20T00:00:00Z"),
                        version = 0L,
                    )
                },
            )
        }

        // when
        val recent = sut.getRecentPatches()
        val oldest = sut.getPatch(LocalDate.of(2026, 8, 1))

        // then
        assertThat(recent.map { it.patchDate }).doesNotContain(LocalDate.of(2026, 8, 1))
        assertThat(recent).hasSize(3)
        assertThat(oldest.patchDate).isEqualTo(LocalDate.of(2026, 8, 1))
    }
}
