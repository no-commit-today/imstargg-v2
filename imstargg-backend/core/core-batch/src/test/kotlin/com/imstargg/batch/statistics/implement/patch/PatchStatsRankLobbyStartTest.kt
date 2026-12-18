package com.imstargg.batch.statistics.implement.patch

import com.imstargg.CoreBatchContextTest
import com.imstargg.batch.statistics.domain.StatsRankBattle
import com.imstargg.batch.statistics.domain.patch.PatchDateRange
import com.imstargg.batch.statistics.domain.showdown
import com.imstargg.batch.statistics.implement.StatsBattleAssembler
import com.imstargg.batch.statistics.job.patch.PatchStatsAggregations
import com.imstargg.core.enums.CollectionEventModeType
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionRankBattleJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionResultBattleJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.patch.BrawlStarsPatchEntity
import com.imstargg.infrastructure.db.core.brawlstars.patch.repository.BrawlStarsPatchJpaRepository
import com.imstargg.infrastructure.db.core.statistics.StatsCheckpointEntity
import com.imstargg.infrastructure.db.core.statistics.repository.StatsCheckpointJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.support.datetime.KOREA_ZONE
import io.mockk.mockk
import jakarta.persistence.EntityManager
import jakarta.persistence.EntityManagerFactory
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.transaction.PlatformTransactionManager
import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.time.LocalDate

class PatchStatsRankLobbyStartTest(
    entityManagerFactory: EntityManagerFactory,
    jdbcTemplate: JdbcTemplate,
    resultBattleJpaRepository: CollectionResultBattleJpaRepository,
    rankBattleJpaRepository: CollectionRankBattleJpaRepository,
    private val patchJpaRepository: BrawlStarsPatchJpaRepository,
    private val checkpointJpaRepository: StatsCheckpointJpaRepository,
    private val entityManager: EntityManager,
    private val txManager: PlatformTransactionManager,
    private val writer: PatchStatsWriter,
    private val rangeAligner: PatchStatsRangeAligner,
    assembler: StatsBattleAssembler,
    private val cleanUp: CleanUp,
) : CoreBatchContextTest() {
    private val support =
        PatchStatsTestSupport(
            jdbcTemplate = jdbcTemplate,
            resultBattleJpaRepository = resultBattleJpaRepository,
            rankBattleJpaRepository = rankBattleJpaRepository,
        )
    private val aggregations =
        PatchStatsAggregations(
            StatsResultBattleReader(entityManagerFactory = entityManagerFactory, pageSize = 2, assembler = assembler),
            StatsRankBattleReader(entityManagerFactory = entityManagerFactory, pageSize = 2, assembler = assembler),
        )
    private val rank = aggregations.brawlerBattleRank

    private val start: LocalDate = CollectionEventModeType.RANK_LOBBY_START_DATE
    private val startAt: Instant = start.atStartOfDay(KOREA_ZONE).toInstant()
    private val now: Instant = startAt.plus(Duration.ofDays(3)).plus(Duration.ofHours(10))
    private val createdAt: Instant = now.minus(Duration.ofHours(1))

    private val savedRanks = mutableListOf<StatsRankBattle>()
    private var battleKeySeq = 0

    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `시작일 앞뒤가 섞인 날을 범위 맞추기로 빼도 통계가 처음부터 집계한 값과 같다`() {
        saveBattles()
        val patchA = savePatch(start.minusDays(3))
        task().execute(rank)
        assertInvariant(patchA)
        assertThat(statsOf(patchA).keys.map { it[2] }.toSet()).isEqualTo((1..10).map { it.toString() }.toSet())

        val patchB = savePatch(start)
        task().execute(rank)

        assertInvariant(patchA) // 범위 [시작일 -2, 시작일 -1]
        assertInvariant(patchB) // 범위 [시작일 +1, 끝 없음]
        assertThat(statsOf(patchA).keys.map { it[2] }.toSet()).containsOnly("1")
        assertThat(statsOf(patchB).keys.map { it[2] }.toSet()).isEqualTo((1..10).map { it.toString() }.toSet())
    }

    @Test
    fun `시작일 앞뒤가 섞인 패치를 재집계해도 평소 잡의 값과 같다`() {
        saveBattles()
        val patchA = savePatch(start.minusDays(3))
        task().execute(rank)
        val before = statsOf(patchA)

        rebuildTask().execute(rank, start.minusDays(3))

        assertThat(statsOf(patchA)).isEqualTo(before)
        assertInvariant(patchA)
    }

    /** 시작일 -2일부터 +3일까지 날마다 09:00 에 솔로 쇼다운 두 판(기본 이름 없음 / 슬롯 5 가 기본 이름)을 넣는다. */
    private fun saveBattles() {
        (-2L..3L).forEach { offset ->
            val at = startAt.plus(Duration.ofDays(offset)).plus(Duration.ofHours(9))
            saveRank(at, names = emptyMap())
            saveRank(at, names = mapOf(5 to "Brawler"))
        }
    }

    private fun saveRank(
        at: Instant,
        names: Map<Int, String>,
    ) {
        val battle =
            showdown(
                modeType = CollectionEventModeType.SOLO_SHOWDOWN,
                teamTrophies = List(10) { listOf(2100) },
                battleKey = "k${++battleKeySeq}",
                battleAt = at,
                playerNames = names,
            )
        savedRanks.add(support.saveRankBattle(battle, createdAt))
    }

    private fun task(): PatchStatsTask =
        PatchStatsTask(
            patchJpaRepository = patchJpaRepository,
            checkpointJpaRepository = checkpointJpaRepository,
            entityManager = entityManager,
            writer = writer,
            rangeAligner = rangeAligner,
            alertManager = mockk(relaxUnitFun = true),
            clock = Clock.fixed(now, KOREA_ZONE),
            checkpointBattleCount = 4,
        )

    private fun rebuildTask(): PatchStatsRebuildTask =
        PatchStatsRebuildTask(
            patchJpaRepository = patchJpaRepository,
            checkpointJpaRepository = checkpointJpaRepository,
            txManager = txManager,
            writer = writer,
            checkpointBattleCount = 4,
            swapAttemptCountCap = 5,
            swapAttemptInterval = Duration.ZERO,
        )

    /** 통계가 체크포인트의 적용한 범위 안이고 id 가 체크포인트 이하인 전투를 처음부터 집계한 값과 같은지 본다. */
    private fun assertInvariant(patchId: Long) {
        val checkpoint = checkpointOf(patchId)
        val range = PatchDateRange(checkpoint.appliedStartDate, checkpoint.appliedEndDate)
        val battles = savedRanks.filter { range.contains(it.battleDate) && it.id <= checkpoint.lastReadBattleId }
        assertThat(statsOf(patchId))
            .describedAs("${rank.table.name} patch=$patchId")
            .isEqualTo(support.expectedOf(rank.createAggregator(), battles))
    }

    private fun statsOf(patchId: Long): Map<List<String>, List<Long>> =
        support.statsOf(
            tableName = rank.table.name,
            keyColumns = rank.table.keyColumns,
            countColumns = rank.table.countColumns,
            brawlStarsPatchId = patchId,
        )

    private fun checkpointOf(patchId: Long): StatsCheckpointEntity =
        checkNotNull(checkpointJpaRepository.findAllByStatsType(rank.statsType).find { it.brawlStarsPatchId == patchId }) {
            "체크포인트 줄이 없다. patch=$patchId"
        }

    private fun savePatch(patchDate: LocalDate): Long = patchJpaRepository.save(BrawlStarsPatchEntity(patchDate, "")).id!!
}
