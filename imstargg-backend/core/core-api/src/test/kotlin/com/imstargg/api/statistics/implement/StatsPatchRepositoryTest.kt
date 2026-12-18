package com.imstargg.api.statistics.implement

import com.imstargg.CoreApiContextTest
import com.imstargg.api.statistics.domain.StatsPatches
import com.imstargg.core.enums.StatsType
import com.imstargg.infrastructure.db.core.brawlstars.patch.BrawlStarsPatchEntity
import com.imstargg.infrastructure.db.core.brawlstars.patch.repository.BrawlStarsPatchJpaRepository
import com.imstargg.infrastructure.db.core.statistics.StatsCheckpointEntity
import com.imstargg.infrastructure.db.core.statistics.repository.StatsCheckpointJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import jakarta.persistence.EntityManager
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.transaction.support.TransactionTemplate
import java.time.Instant
import java.time.LocalDate

class StatsPatchRepositoryTest(
    private val sut: StatsPatchRepository,
    private val cleanUp: CleanUp,
    private val brawlStarsPatchJpaRepository: BrawlStarsPatchJpaRepository,
    private val statsCheckpointJpaRepository: StatsCheckpointJpaRepository,
    private val entityManager: EntityManager,
    private val transactionTemplate: TransactionTemplate,
) : CoreApiContextTest() {
    @BeforeEach
    fun setUp() {
        cleanUp.all()
    }

    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `선택할 수 있는 패치만 최신순으로 준다`() {
        // given
        val ready = brawlStarsPatchJpaRepository.save(BrawlStarsPatchEntity(LocalDate.of(2026, 11, 11), ""))
        val notReady = brawlStarsPatchJpaRepository.save(BrawlStarsPatchEntity(LocalDate.of(2026, 11, 25), ""))
        val lastBattleAt = Instant.parse("2026-11-20T00:10:00Z")
        statsCheckpointJpaRepository.saveAll(
            StatsPatches.REQUIRED_STATS_TYPES.map { checkpoint(statsType = it, patchId = ready.id!!, lastBattleAt = lastBattleAt) } +
                // 한 유형은 아직 반영된 전투가 없다
                StatsPatches.REQUIRED_STATS_TYPES.map {
                    checkpoint(
                        statsType = it,
                        patchId = notReady.id!!,
                        lastBattleAt =
                            if (it ==
                                StatsType.BRAWLER_BATTLE_RANK
                            ) {
                                null
                            } else {
                                lastBattleAt
                            },
                    )
                },
        )

        // when
        val result = sut.findStatsPatches()

        // then
        assertThat(result.patches).hasSize(1)
        assertThat(result.patches.single().id).isEqualTo(ready.id)
        assertThat(result.patches.single().patchDate).isEqualTo(LocalDate.of(2026, 11, 11))
        assertThat(result.patches.single().lastBattleAt).isEqualTo(lastBattleAt)
    }

    @Test
    fun `모르는 유형 값이 든 체크포인트 줄이 있어도 패치 목록이 읽힌다`() {
        val ready = brawlStarsPatchJpaRepository.save(BrawlStarsPatchEntity(LocalDate.of(2026, 11, 11), ""))
        val lastBattleAt = Instant.parse("2026-11-20T00:10:00Z")
        statsCheckpointJpaRepository.saveAll(
            StatsPatches.REQUIRED_STATS_TYPES.map {
                checkpoint(statsType = it, patchId = ready.id!!, lastBattleAt = lastBattleAt)
            },
        )
        insertCheckpointOfUnknownType(patchId = ready.id!!)

        val result = sut.findStatsPatches()

        assertThat(result.patches.map { it.id }).containsExactly(ready.id)
        assertThat(result.patches.single().lastBattleAt).isEqualTo(lastBattleAt)
    }

    @Test
    fun `패치가 없으면 비어 있다`() {
        assertThat(sut.findStatsPatches().patches).isEmpty()
    }

    /** 이 앱이 모르는 통계 유형 값이 든 줄을 넣는다. 다음 릴리스가 더할 유형을 흉내 낸다. */
    private fun insertCheckpointOfUnknownType(patchId: Long) {
        transactionTemplate.executeWithoutResult {
            entityManager
                .createNativeQuery(
                    "insert into stats_checkpoint " +
                        "(stats_type, brawlstars_patch_id, last_read_battle_id, applied_start_date, version, created_at, updated_at) " +
                        "values ('STATS_TYPE_FROM_THE_FUTURE', :patchId, 0, date '2026-11-12', 0, now(), now())",
                ).setParameter("patchId", patchId)
                .executeUpdate()
        }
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
