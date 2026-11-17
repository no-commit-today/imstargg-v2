package com.imstargg.core.application.statistics

import com.imstargg.CoreApiContextTest
import com.imstargg.core.enums.StatsType
import com.imstargg.infrastructure.db.core.brawlstars.patch.BrawlStarsPatchEntity
import com.imstargg.infrastructure.db.core.brawlstars.patch.repository.BrawlStarsPatchJpaRepository
import com.imstargg.infrastructure.db.core.statistics.StatsCheckpointEntity
import com.imstargg.infrastructure.db.core.statistics.repository.StatsCheckpointJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import java.time.Instant
import java.time.LocalDate

class StatisticsPatchRepositoryTest(
    private val sut: StatisticsPatchRepository,
    private val cleanUp: CleanUp,
    private val brawlStarsPatchJpaRepository: BrawlStarsPatchJpaRepository,
    private val statsCheckpointJpaRepository: StatsCheckpointJpaRepository,
) : CoreApiContextTest() {
    @BeforeEach
    fun setUp() {
        cleanUp.all()
    }

    @Test
    fun `선택할 수 있는 패치만 최신순으로 준다`() {
        // given
        val ready = brawlStarsPatchJpaRepository.save(BrawlStarsPatchEntity(LocalDate.of(2026, 11, 11), ""))
        val notReady = brawlStarsPatchJpaRepository.save(BrawlStarsPatchEntity(LocalDate.of(2026, 11, 25), ""))
        val lastBattleAt = Instant.parse("2026-11-20T00:10:00Z")
        statsCheckpointJpaRepository.saveAll(
            StatsType.entries.map { checkpoint(it, ready.id!!, lastBattleAt) } +
                // 한 유형은 아직 반영된 전투가 없다
                StatsType.entries.map {
                    checkpoint(it, notReady.id!!, if (it == StatsType.BRAWLER_BATTLE_RANK) null else lastBattleAt)
                },
        )

        // when
        val result = sut.findStatisticsPatches()

        // then
        assertThat(result.patches).hasSize(1)
        assertThat(result.patches.single().id).isEqualTo(ready.id)
        assertThat(result.patches.single().patchDate).isEqualTo(LocalDate.of(2026, 11, 11))
        assertThat(result.patches.single().lastBattleAt).isEqualTo(lastBattleAt)
    }

    @Test
    fun `패치가 없으면 비어 있다`() {
        assertThat(sut.findStatisticsPatches().patches).isEmpty()
    }

    private fun checkpoint(
        statsType: StatsType,
        patchId: Long,
        lastBattleAt: Instant?,
    ) = StatsCheckpointEntity(
        statsType = statsType,
        brawlStarsPatchId = patchId,
        lastReadBattleId = 1L,
        appliedStartDate = LocalDate.of(2026, 11, 11),
        appliedEndDate = null,
        lastBattleAt = lastBattleAt,
        version = 0L,
    )
}
