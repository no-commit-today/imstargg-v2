package com.imstargg.batch.statistics.implement.patch

import com.imstargg.CoreBatchContextTest
import com.imstargg.batch.statistics.domain.StatsRankBattle
import com.imstargg.batch.statistics.domain.StatsResultBattle
import com.imstargg.batch.statistics.domain.patch.PatchDateRange
import com.imstargg.batch.statistics.domain.showdown
import com.imstargg.batch.statistics.domain.threeVsThree
import com.imstargg.batch.statistics.implement.StatsBattleAssembler
import com.imstargg.core.enums.CollectionEventModeType
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionRankBattleJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionResultBattleJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import jakarta.persistence.EntityManagerFactory
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.springframework.jdbc.core.JdbcTemplate
import java.time.Instant
import java.time.LocalDate
import java.time.OffsetDateTime

class StatsBattleReaderTest(
    entityManagerFactory: EntityManagerFactory,
    jdbcTemplate: JdbcTemplate,
    resultBattleJpaRepository: CollectionResultBattleJpaRepository,
    rankBattleJpaRepository: CollectionRankBattleJpaRepository,
    assembler: StatsBattleAssembler,
    private val cleanUp: CleanUp,
) : CoreBatchContextTest() {
    private val support =
        PatchStatsTestSupport(
            jdbcTemplate = jdbcTemplate,
            resultBattleJpaRepository = resultBattleJpaRepository,
            rankBattleJpaRepository = rankBattleJpaRepository,
        )
    private val resultReader = StatsResultBattleReader(entityManagerFactory = entityManagerFactory, pageSize = 2, assembler = assembler)
    private val rankReader = StatsRankBattleReader(entityManagerFactory = entityManagerFactory, pageSize = 2, assembler = assembler)
    private val createdAt = Instant.parse("2026-11-10T00:00:00Z")

    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `저장된 지 오래된 전투 중 가장 큰 id 가 상한이다`() {
        // given: 저장 순서와 created_at 순서를 엇갈리게 둔다. created_at 이 가장 늦은 줄은 old1 이다.
        val date = LocalDate.of(2026, 11, 5)
        val old1 = saveResult(date = date, key = "k1", createdAt = createdAt.minusSeconds(100))
        val old2 = saveResult(date = date, key = "k2", createdAt = createdAt.minusSeconds(900))
        saveResult(date = date, key = "k3", createdAt = createdAt.plusSeconds(60))

        // when
        val cap = resultReader.findBattleIdCap(createdAt, date)

        // then
        assertThat(old1.id).isLessThan(old2.id)
        assertThat(cap).isEqualTo(old2.id)
    }

    @Test
    fun `기준 날짜보다 앞선 전투만 있으면 상한이 없다`() {
        // given
        saveResult(date = LocalDate.of(2026, 11, 1), key = "k1", createdAt = createdAt.minusSeconds(900))

        // when
        val cap = resultReader.findBattleIdCap(createdAt, LocalDate.of(2026, 11, 2))

        // then
        assertThat(cap).isNull()
    }

    @Test
    fun `남아 있는 가장 이른 전투 날짜를 준다`() {
        // given
        saveResult(date = LocalDate.of(2026, 11, 5), key = "k1", createdAt = createdAt)
        saveResult(date = LocalDate.of(2026, 11, 3), key = "k2", createdAt = createdAt)
        saveResult(date = LocalDate.of(2026, 11, 8), key = "k3", createdAt = createdAt)

        // when
        val earliest = resultReader.findEarliestBattleDate()

        // then
        assertThat(earliest).isEqualTo(LocalDate.of(2026, 11, 3))
    }

    @Test
    fun `원본이 없으면 가장 이른 날짜가 없다`() {
        assertThat(resultReader.findEarliestBattleDate()).isNull()
    }

    @Test
    fun `날짜 범위 안에서 체크포인트 뒤부터 상한까지 id 순으로 읽는다`() {
        // given
        val before = saveResult(date = LocalDate.of(2026, 11, 2), key = "k0", createdAt = createdAt)
        val atCheckpoint = saveResult(date = LocalDate.of(2026, 11, 4), key = "k1", createdAt = createdAt)
        val inRange1 = saveResult(date = LocalDate.of(2026, 11, 5), key = "k2", createdAt = createdAt)
        val outOfRange = saveResult(date = LocalDate.of(2026, 11, 9), key = "k3", createdAt = createdAt)
        val inRange2 = saveResult(date = LocalDate.of(2026, 11, 6), key = "k4", createdAt = createdAt)
        val atCap = saveResult(date = LocalDate.of(2026, 11, 8), key = "k5", createdAt = createdAt)
        val overCap = saveResult(date = LocalDate.of(2026, 11, 7), key = "k6", createdAt = createdAt)
        val range = PatchDateRange(LocalDate.of(2026, 11, 3), LocalDate.of(2026, 11, 8))

        // when
        val ids = readIds(range = range, afterBattleId = atCheckpoint.id, battleIdCap = atCap.id)

        // then
        assertThat(ids).containsExactly(inRange1.id, inRange2.id, atCap.id)
        assertThat(ids).doesNotContain(before.id, outOfRange.id, overCap.id)
    }

    @Test
    fun `끝이 없는 범위는 시작 날짜 뒤를 모두 읽는다`() {
        // given
        saveResult(date = LocalDate.of(2026, 11, 2), key = "k0", createdAt = createdAt)
        val a = saveResult(date = LocalDate.of(2026, 11, 3), key = "k1", createdAt = createdAt)
        val b = saveResult(date = LocalDate.of(2026, 12, 25), key = "k2", createdAt = createdAt)
        val range = PatchDateRange(LocalDate.of(2026, 11, 3), null)

        // when
        val ids = readIds(range = range, afterBattleId = 0L, battleIdCap = b.id)

        // then
        assertThat(ids).containsExactly(a.id, b.id)
    }

    @Test
    fun `쪽 경계를 넘겨도 빠지거나 겹치지 않는다`() {
        // given
        val saved = (1..5).map { saveResult(date = LocalDate.of(2026, 11, 5), key = "k$it", createdAt = createdAt) }
        val range = PatchDateRange(LocalDate.of(2026, 11, 3), null)
        val pages = mutableListOf<List<Long>>()

        // when
        resultReader.read(
            dateRange = range,
            afterBattleId = 0L,
            battleIdCap = saved.last().id,
        ) { battles -> pages.add(battles.map { it.id }) }

        // then
        assertThat(pages).hasSize(3)
        assertThat(pages.flatten()).containsExactlyElementsOf(saved.map { it.id })
    }

    @Test
    fun `문서로 저장된 전투와 팀원 행으로 저장된 전투를 id 순으로 함께 읽는다`() {
        val date = LocalDate.of(2026, 11, 5)
        val saved =
            (1..4).map { i ->
                val battle =
                    threeVsThree(
                        collectorTeam = List(3) { 1000 + i },
                        enemies = List(3) { 1100 + i },
                        battleKey = "k$i",
                        battleAt = noonOf(date),
                    )
                if (i % 2 == 1) support.saveResultBattleAsDocument(battle, createdAt) else support.saveResultBattle(battle, createdAt)
            }
        val pages = mutableListOf<List<StatsResultBattle>>()

        resultReader.read(
            dateRange = PatchDateRange(date, date),
            afterBattleId = 0L,
            battleIdCap = saved.last().id,
        ) { battles -> pages.add(battles) }

        assertThat(pages).hasSize(2)
        val read = pages.flatten()
        assertThat(read.map { it.id }).containsExactlyElementsOf(saved.map { it.id })
        assertThat(read.map { it.teams }).containsExactlyElementsOf(saved.map { it.teams })
        assertThat(read).allSatisfy { assertThat(it.teams.map { team -> team.size }).containsExactly(3, 3) }
    }

    @Test
    fun `순위형 원본도 같은 규칙으로 읽는다`() {
        // given
        val before = saveRank(date = LocalDate.of(2026, 11, 2), key = "k0", createdAt = createdAt.minusSeconds(900))
        val checkpoint = saveRank(date = LocalDate.of(2026, 11, 4), key = "k1", createdAt = createdAt.minusSeconds(800))
        val inRange = saveRank(date = LocalDate.of(2026, 11, 5), key = "k2", createdAt = createdAt.minusSeconds(700))
        val cap = saveRank(date = LocalDate.of(2026, 11, 6), key = "k3", createdAt = createdAt.minusSeconds(600))
        saveRank(date = LocalDate.of(2026, 11, 6), key = "k4", createdAt = createdAt.plusSeconds(60))
        val range = PatchDateRange(LocalDate.of(2026, 11, 3), LocalDate.of(2026, 11, 8))

        // when
        val foundCap = rankReader.findBattleIdCap(createdAt, LocalDate.of(2026, 11, 3))
        val ids = mutableListOf<Long>()
        rankReader.read(
            dateRange = range,
            afterBattleId = checkpoint.id,
            battleIdCap = cap.id,
        ) { battles -> ids.addAll(battles.map { it.id }) }

        // then
        assertThat(foundCap).isEqualTo(cap.id)
        assertThat(rankReader.findEarliestBattleDate()).isEqualTo(LocalDate.of(2026, 11, 2))
        assertThat(ids).containsExactly(inRange.id, cap.id)
        assertThat(ids).doesNotContain(before.id)
    }

    @Test
    fun `순위형도 저장된 지 오래된 전투 중 가장 큰 id 가 상한이다`() {
        // given: 저장 순서와 created_at 순서를 엇갈리게 둔다. created_at 이 가장 늦은 줄은 old1 이다.
        val date = LocalDate.of(2026, 11, 5)
        val old1 = saveRank(date = date, key = "k1", createdAt = createdAt.minusSeconds(100))
        val old2 = saveRank(date = date, key = "k2", createdAt = createdAt.minusSeconds(900))
        saveRank(date = date, key = "k3", createdAt = createdAt.plusSeconds(60))

        // when
        val cap = rankReader.findBattleIdCap(createdAt, date)

        // then
        assertThat(old1.id).isLessThan(old2.id)
        assertThat(cap).isEqualTo(old2.id)
    }

    @Test
    fun `순위형도 기준 날짜보다 앞선 전투만 있으면 상한이 없다`() {
        // given
        saveRank(date = LocalDate.of(2026, 11, 1), key = "k1", createdAt = createdAt.minusSeconds(900))

        // when
        val cap = rankReader.findBattleIdCap(createdAt, LocalDate.of(2026, 11, 2))

        // then
        assertThat(cap).isNull()
    }

    @Test
    fun `순위형도 남아 있는 가장 이른 전투 날짜를 준다`() {
        // given
        saveRank(date = LocalDate.of(2026, 11, 5), key = "k1", createdAt = createdAt)
        saveRank(date = LocalDate.of(2026, 11, 3), key = "k2", createdAt = createdAt)
        saveRank(date = LocalDate.of(2026, 11, 8), key = "k3", createdAt = createdAt)

        // when
        val earliest = rankReader.findEarliestBattleDate()

        // then
        assertThat(earliest).isEqualTo(LocalDate.of(2026, 11, 3))
    }

    @Test
    fun `순위형도 원본이 없으면 가장 이른 날짜가 없다`() {
        assertThat(rankReader.findEarliestBattleDate()).isNull()
    }

    @Test
    fun `순위형도 날짜 범위 안에서 체크포인트 뒤부터 상한까지 id 순으로 읽는다`() {
        // given
        val before = saveRank(date = LocalDate.of(2026, 11, 2), key = "k0", createdAt = createdAt)
        val atCheckpoint = saveRank(date = LocalDate.of(2026, 11, 4), key = "k1", createdAt = createdAt)
        val inRange1 = saveRank(date = LocalDate.of(2026, 11, 5), key = "k2", createdAt = createdAt)
        val outOfRange = saveRank(date = LocalDate.of(2026, 11, 9), key = "k3", createdAt = createdAt)
        val inRange2 = saveRank(date = LocalDate.of(2026, 11, 6), key = "k4", createdAt = createdAt)
        val atCap = saveRank(date = LocalDate.of(2026, 11, 8), key = "k5", createdAt = createdAt)
        val overCap = saveRank(date = LocalDate.of(2026, 11, 7), key = "k6", createdAt = createdAt)
        val range = PatchDateRange(LocalDate.of(2026, 11, 3), LocalDate.of(2026, 11, 8))

        // when
        val ids = readRankIds(range = range, afterBattleId = atCheckpoint.id, battleIdCap = atCap.id)

        // then
        assertThat(ids).containsExactly(inRange1.id, inRange2.id, atCap.id)
        assertThat(ids).doesNotContain(before.id, outOfRange.id, overCap.id)
    }

    @Test
    fun `순위형도 끝이 없는 범위는 시작 날짜 뒤를 모두 읽는다`() {
        // given
        saveRank(date = LocalDate.of(2026, 11, 2), key = "k0", createdAt = createdAt)
        val a = saveRank(date = LocalDate.of(2026, 11, 3), key = "k1", createdAt = createdAt)
        val b = saveRank(date = LocalDate.of(2026, 12, 25), key = "k2", createdAt = createdAt)
        val range = PatchDateRange(LocalDate.of(2026, 11, 3), null)

        // when
        val ids = readRankIds(range = range, afterBattleId = 0L, battleIdCap = b.id)

        // then
        assertThat(ids).containsExactly(a.id, b.id)
    }

    @Test
    fun `순위형도 쪽 경계를 넘겨도 빠지거나 겹치지 않는다`() {
        // given
        val saved = (1..5).map { saveRank(date = LocalDate.of(2026, 11, 5), key = "k$it", createdAt = createdAt) }
        val range = PatchDateRange(LocalDate.of(2026, 11, 3), null)
        val pages = mutableListOf<List<Long>>()

        // when
        rankReader.read(
            dateRange = range,
            afterBattleId = 0L,
            battleIdCap = saved.last().id,
        ) { battles -> pages.add(battles.map { it.id }) }

        // then
        assertThat(pages).hasSize(3)
        assertThat(pages.flatten()).containsExactlyElementsOf(saved.map { it.id })
    }

    private fun readRankIds(
        range: PatchDateRange,
        afterBattleId: Long,
        battleIdCap: Long,
    ): List<Long> {
        val ids = mutableListOf<Long>()
        rankReader.read(dateRange = range, afterBattleId = afterBattleId, battleIdCap = battleIdCap) { battles ->
            ids.addAll(
                battles.map {
                    it.id
                },
            )
        }
        return ids
    }

    private fun readIds(
        range: PatchDateRange,
        afterBattleId: Long,
        battleIdCap: Long,
    ): List<Long> {
        val ids = mutableListOf<Long>()
        resultReader.read(dateRange = range, afterBattleId = afterBattleId, battleIdCap = battleIdCap) { battles ->
            ids.addAll(
                battles.map {
                    it.id
                },
            )
        }
        return ids
    }

    private fun saveResult(
        date: LocalDate,
        key: String,
        createdAt: Instant,
    ): StatsResultBattle =
        support.saveResultBattle(
            threeVsThree(
                collectorTeam = listOf(1000, 1000, 1000),
                enemies = listOf(1000, 1000, 1000),
                battleKey = key,
                battleAt = noonOf(date),
            ),
            createdAt,
        )

    private fun saveRank(
        date: LocalDate,
        key: String,
        createdAt: Instant,
    ): StatsRankBattle =
        support.saveRankBattle(
            showdown(
                modeType = CollectionEventModeType.SOLO_SHOWDOWN,
                teamTrophies = listOf(listOf(1000), listOf(1000)),
                battleKey = key,
                battleAt = noonOf(date),
            ),
            createdAt,
        )

    private fun noonOf(date: LocalDate): Instant = OffsetDateTime.parse("${date}T12:00:00+09:00").toInstant()
}
