package com.imstargg.infrastructure.db.core.statistics.repository

import com.imstargg.DbCoreContextTest
import com.imstargg.core.enums.StatsType
import com.imstargg.infrastructure.db.core.statistics.StatsCheckpointEntity
import jakarta.persistence.EntityManager
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.Test
import org.springframework.dao.DataIntegrityViolationException
import java.time.Instant
import java.time.LocalDate

class StatsCheckpointJpaRepositoryTest(
    private val sut: StatsCheckpointJpaRepository,
    private val entityManager: EntityManager,
) : DbCoreContextTest() {
    @Test
    fun `통계 유형으로 찾는다`() {
        // given
        sut.saveAll(
            listOf(
                aCheckpoint(StatsType.BRAWLER_BATTLE_RESULT, patchId = 1L),
                aCheckpoint(StatsType.BRAWLER_BATTLE_RESULT, patchId = 2L),
                aCheckpoint(StatsType.BRAWLER_BATTLE_RANK, patchId = 1L),
            ),
        )

        // when
        val result = sut.findAllByStatsType(StatsType.BRAWLER_BATTLE_RESULT)

        // then
        assertThat(result).hasSize(2)
        assertThat(result).allMatch { it.statsType == StatsType.BRAWLER_BATTLE_RESULT }
    }

    @Test
    fun `끝 날짜와 최근 전투 일시가 없어도 저장한다`() {
        // given
        val saved =
            sut.saveAndFlush(
                aCheckpoint(statsType = StatsType.BRAWLER_PAIR_BATTLE_RESULT, patchId = 1L, appliedEndDate = null, lastBattleAt = null),
            )

        // when
        val found = sut.findById(saved.id!!).get()

        // then
        assertThat(found.appliedEndDate).isNull()
        assertThat(found.lastBattleAt).isNull()
        assertThat(found.version).isEqualTo(0L)
    }

    @Test
    fun `같은 유형과 패치의 줄을 두 번 넣으면 실패한다`() {
        // given
        sut.saveAndFlush(aCheckpoint(StatsType.BRAWLER_TRIO_BATTLE_RESULT, patchId = 1L))

        // when & then
        assertThatThrownBy {
            sut.saveAndFlush(aCheckpoint(StatsType.BRAWLER_TRIO_BATTLE_RESULT, patchId = 1L))
        }.isInstanceOf(DataIntegrityViolationException::class.java)
    }

    @Test
    fun `유형 목록에 든 유형의 줄만 준다`() {
        sut.saveAll(
            listOf(
                aCheckpoint(StatsType.BRAWLER_BATTLE_RESULT, patchId = 1L),
                aCheckpoint(StatsType.BRAWLER_BATTLE_RANK, patchId = 1L),
                aCheckpoint(StatsType.BRAWLER_PAIR_BATTLE_RESULT, patchId = 1L),
            ),
        )

        val result = sut.findAllByStatsTypeIn(listOf(StatsType.BRAWLER_BATTLE_RESULT, StatsType.BRAWLER_BATTLE_RANK))

        assertThat(result.map { it.statsType })
            .containsExactlyInAnyOrder(StatsType.BRAWLER_BATTLE_RESULT, StatsType.BRAWLER_BATTLE_RANK)
    }

    @Test
    fun `모르는 유형 값이 든 줄이 있어도 유형 목록으로는 읽힌다`() {
        sut.saveAndFlush(aCheckpoint(StatsType.BRAWLER_BATTLE_RESULT, patchId = 1L))
        entityManager
            .createNativeQuery(
                "insert into stats_checkpoint " +
                    "(stats_type, brawlstars_patch_id, last_read_battle_id, applied_start_date, version, created_at, updated_at) " +
                    "values ('STATS_TYPE_FROM_THE_FUTURE', 1, 0, date '2026-11-12', 0, now(), now())",
            ).executeUpdate()
        entityManager.clear()

        val result = sut.findAllByStatsTypeIn(StatsType.entries)

        assertThat(result.map { it.statsType }).containsExactly(StatsType.BRAWLER_BATTLE_RESULT)
        assertThatThrownBy { sut.findAll() } // 전부 읽으면 실패한다는 것이 이 조회를 둔 까닭이다
    }

    @Test
    fun `빈 유형 목록이면 빈 결과를 준다`() {
        sut.saveAndFlush(aCheckpoint(StatsType.BRAWLER_BATTLE_RESULT, patchId = 1L))

        assertThat(sut.findAllByStatsTypeIn(emptyList())).isEmpty()
    }

    private fun aCheckpoint(
        statsType: StatsType,
        patchId: Long,
        appliedEndDate: LocalDate? = LocalDate.of(2026, 11, 30),
        lastBattleAt: Instant? = Instant.parse("2026-11-10T00:00:00Z"),
    ) = StatsCheckpointEntity(
        statsType = statsType,
        brawlStarsPatchId = patchId,
        lastReadBattleId = 100L,
        appliedStartDate = LocalDate.of(2026, 11, 1),
        appliedEndDate = appliedEndDate,
        lastBattleAt = lastBattleAt,
        version = 0L,
    )
}
