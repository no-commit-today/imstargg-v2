package com.imstargg.batch.brawlstars.job.collection

import com.imstargg.CoreBatchContextTest
import com.imstargg.batch.brawlstars.implement.collection.CollectionBattleTestSupport
import com.imstargg.batch.brawlstars.implement.collection.CollectionBattleTestSupport.TeamsStorage
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionBattleTeamPlayerJdbcRepository
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionFullBattleJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionPlayerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionRankBattleJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionResultBattleJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.infrastructure.db.core.test.fixture.CollectionPlayerEntityFixture.Companion.aCollectionPlayerEntity
import com.imstargg.support.datetime.KOREA_ZONE
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.extension.ExtendWith
import org.springframework.batch.core.BatchStatus
import org.springframework.batch.core.job.Job
import org.springframework.batch.core.job.parameters.JobParametersBuilder
import org.springframework.batch.core.launch.JobOperator
import org.springframework.beans.factory.annotation.Qualifier
import org.springframework.boot.test.system.CapturedOutput
import org.springframework.boot.test.system.OutputCaptureExtension
import org.springframework.jdbc.core.JdbcTemplate
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime

/**
 * 등록 잡을 운영과 같은 경로([JobOperator.start])로 돌린다.
 *
 * 한 JVM 의 잡 저장소에 끝난 실행이 남아 같은 `date` 로 두 번 시작하면 거부된다. 그래서 테스트마다 다른 `date` 를 쓴다.
 */
@ExtendWith(OutputCaptureExtension::class)
class CollectionPlayerSyncJobConfigTest(
    private val jobOperator: JobOperator,
    @param:Qualifier(CollectionPlayerSyncJobConfig.JOB_NAME) private val sut: Job,
    private val collectionPlayerJpaRepository: CollectionPlayerJpaRepository,
    resultBattleJpaRepository: CollectionResultBattleJpaRepository,
    rankBattleJpaRepository: CollectionRankBattleJpaRepository,
    teamPlayerRepository: CollectionBattleTeamPlayerJdbcRepository,
    fullBattleJpaRepository: CollectionFullBattleJpaRepository,
    private val jdbcTemplate: JdbcTemplate,
    private val cleanUp: CleanUp,
) : CoreBatchContextTest() {
    private val support =
        CollectionBattleTestSupport(
            resultBattleJpaRepository = resultBattleJpaRepository,
            rankBattleJpaRepository = rankBattleJpaRepository,
            teamPlayerRepository = teamPlayerRepository,
            fullBattleJpaRepository = fullBattleJpaRepository,
        )

    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `인자 날짜와 7일 전 날짜의 전투에서 태그를 등록한다`() {
        // given
        val date = LocalDate.of(2026, 11, 20)
        saveBattles(date, "D")
        saveBattles(date.minusDays(7), "L")
        saveBattles(date.minusDays(3), "M")

        // when
        val execution = jobOperator.start(sut, jobParameters(date))

        // then
        assertThat(execution.status).isEqualTo(BatchStatus.COMPLETED)
        val targetByTag = collectionPlayerJpaRepository.findAll().associate { it.brawlStarsTag to it.statsTarget }
        assertThat(targetByTag).isEqualTo(
            listOf("D", "L").flatMap { tagsOf(it) }.associateWith { true },
        )
    }

    @Test
    fun `7일 전 날짜에만 있는 표시 없는 태그의 표시를 켠다`() {
        // given
        val date = LocalDate.of(2026, 11, 21)
        collectionPlayerJpaRepository.save(aCollectionPlayerEntity().withBrawlStarsTag("#LR1").withStatsTarget(false).build())
        collectionPlayerJpaRepository.save(aCollectionPlayerEntity().withBrawlStarsTag("#LS1").withStatsTarget(false).build())
        collectionPlayerJpaRepository.save(aCollectionPlayerEntity().withBrawlStarsTag("#OTHER").withStatsTarget(false).build())
        saveBattles(date.minusDays(7), "L")

        // when
        val execution = jobOperator.start(sut, jobParameters(date))

        // then
        assertThat(execution.status).isEqualTo(BatchStatus.COMPLETED)
        val targetByTag = collectionPlayerJpaRepository.findAll().associate { it.brawlStarsTag to it.statsTarget }
        assertThat(targetByTag["#LR1"]).isTrue()
        assertThat(targetByTag["#LS1"]).isTrue()
        assertThat(targetByTag["#OTHER"]).isFalse()
    }

    @Test
    fun `넣을 줄 없이 표시만 켜는 청크도 표시가 DB 에 남는다`(output: CapturedOutput) {
        // given
        val date = LocalDate.of(2026, 11, 23)
        tagsOf("D").forEach {
            collectionPlayerJpaRepository.save(aCollectionPlayerEntity().withBrawlStarsTag(it).withStatsTarget(false).build())
        }
        saveBattles(date, "D")

        // when
        val execution = jobOperator.start(sut, jobParameters(date))

        // then
        assertThat(execution.status).isEqualTo(BatchStatus.COMPLETED)
        val targetByTag =
            jdbcTemplate
                .queryForList("select brawlstars_tag, statistics_target from stats_player")
                .associate { it["brawlstars_tag"] to it["statistics_target"] }
        assertThat(targetByTag).isEqualTo(tagsOf("D").associateWith { true })
        assertThat(summaryOf(output, CollectionPlayerSyncJobConfig.RANK_BATTLE_STEP_NAME)).contains("inserted=0", "marked=2")
        assertThat(summaryOf(output, CollectionPlayerSyncJobConfig.RESULT_BATTLE_STEP_NAME)).contains("inserted=0", "marked=2")
    }

    @Test
    fun `전체 수집 전투에만 나온 태그는 표시 없이 등록된다`() {
        // given
        val date = LocalDate.of(2026, 11, 24)
        support.saveFullBattle(battleKey = "full-D", teams = listOf(listOf("#F1"), listOf("#F2")), battleAt = noonOf(date))

        // when
        val execution = jobOperator.start(sut, jobParameters(date))

        // then
        assertThat(execution.status).isEqualTo(BatchStatus.COMPLETED)
        assertThat(targetByTag()).isEqualTo(mapOf("#F1" to false, "#F2" to false))
    }

    @Test
    fun `통계 원본과 전체 수집 전투에 모두 나온 태그는 표시된 채 등록된다`(output: CapturedOutput) {
        // given
        val date = LocalDate.of(2026, 11, 25)
        saveBattles(date, "D")
        support.saveFullBattle(battleKey = "full-D", teams = listOf(listOf("#DR1"), listOf("#F1")), battleAt = noonOf(date))

        // when
        val execution = jobOperator.start(sut, jobParameters(date))

        // then
        assertThat(execution.status).isEqualTo(BatchStatus.COMPLETED)
        assertThat(targetByTag()).isEqualTo(tagsOf("D").associateWith { true } + ("#F1" to false))
        // 통계 원본 스텝이 먼저 돌아 표시해서 넣는다. 나중에 켠 것이 아니다
        assertThat(summaryOf(output, CollectionPlayerSyncJobConfig.RANK_BATTLE_STEP_NAME)).contains("inserted=2", "marked=0")
        assertThat(summaryOf(output, CollectionPlayerSyncJobConfig.FULL_BATTLE_STEP_NAME))
            .contains("tags=2", "inserted=1", "marked=0")
    }

    @Test
    fun `전체 수집 전투에 나온 태그가 이미 표시된 줄이면 표시가 그대로다`(output: CapturedOutput) {
        // given
        val date = LocalDate.of(2026, 11, 26)
        collectionPlayerJpaRepository.save(aCollectionPlayerEntity().withBrawlStarsTag("#M1").withStatsTarget(true).build())
        collectionPlayerJpaRepository.save(aCollectionPlayerEntity().withBrawlStarsTag("#U1").withStatsTarget(false).build())
        support.saveFullBattle(battleKey = "full-D", teams = listOf(listOf("#M1"), listOf("#U1")), battleAt = noonOf(date))

        // when
        val execution = jobOperator.start(sut, jobParameters(date))

        // then
        assertThat(execution.status).isEqualTo(BatchStatus.COMPLETED)
        assertThat(targetByTag()).isEqualTo(mapOf("#M1" to true, "#U1" to false))
        assertThat(summaryOf(output, CollectionPlayerSyncJobConfig.FULL_BATTLE_STEP_NAME))
            .contains("tags=2", "inserted=0", "marked=0")
    }

    @Test
    fun `전체 수집 전투의 7일 전 날짜도 읽는다`() {
        // given
        val date = LocalDate.of(2026, 11, 27)
        support.saveFullBattle(battleKey = "full-L", teams = listOf(listOf("#L1"), listOf("#L2")), battleAt = noonOf(date.minusDays(7)))
        support.saveFullBattle(battleKey = "full-M", teams = listOf(listOf("#M1"), listOf("#M2")), battleAt = noonOf(date.minusDays(3)))

        // when
        val execution = jobOperator.start(sut, jobParameters(date))

        // then
        assertThat(execution.status).isEqualTo(BatchStatus.COMPLETED)
        assertThat(targetByTag()).isEqualTo(mapOf("#L1" to false, "#L2" to false))
    }

    @Test
    fun `전체 수집 전투가 한 건도 없어도 잡이 성공한다`(output: CapturedOutput) {
        // given
        val date = LocalDate.of(2026, 11, 28)
        saveBattles(date, "D")

        // when
        val execution = jobOperator.start(sut, jobParameters(date))

        // then
        assertThat(execution.status).isEqualTo(BatchStatus.COMPLETED)
        assertThat(targetByTag()).isEqualTo(tagsOf("D").associateWith { true })
        assertThat(summaryOf(output, CollectionPlayerSyncJobConfig.FULL_BATTLE_STEP_NAME)).contains("tags=0", "inserted=0")
        assertThat(summaryOf(output, CollectionPlayerSyncJobConfig.FULL_BATTLE_LOOKBACK_STEP_NAME)).contains("tags=0", "inserted=0")
    }

    @Test
    fun `잡을 돌리면 요약이 스텝마다 한 줄씩 여섯 줄 남는다`(output: CapturedOutput) {
        // given
        val date = LocalDate.of(2026, 11, 22)
        val lookbackDate = date.minusDays(CollectionPlayerSyncJobConfig.LOOKBACK_DAYS)
        saveBattles(date, "D")
        support.saveFullBattle(
            battleKey = "full-D",
            teams = listOf(listOf("#FD1"), listOf("#FD2"), listOf("#FD3")),
            battleAt = noonOf(date),
        )
        support.saveFullBattle(battleKey = "full-L", teams = listOf(listOf("#FL1")), battleAt = noonOf(lookbackDate))

        // when
        val execution = jobOperator.start(sut, jobParameters(date))

        // then
        assertThat(execution.status).isEqualTo(BatchStatus.COMPLETED)
        val summaries =
            output
                .lines()
                .filter { it.contains(SUMMARY_PREFIX) }
                .map { it.substringAfter(SUMMARY_PREFIX).split(" ") }
        assertThat(summaries.map { it.take(2) }).containsExactly(
            listOf("step=${CollectionPlayerSyncJobConfig.RANK_BATTLE_STEP_NAME}", "date=$date"),
            listOf("step=${CollectionPlayerSyncJobConfig.RESULT_BATTLE_STEP_NAME}", "date=$date"),
            listOf("step=${CollectionPlayerSyncJobConfig.RANK_BATTLE_LOOKBACK_STEP_NAME}", "date=$lookbackDate"),
            listOf("step=${CollectionPlayerSyncJobConfig.RESULT_BATTLE_LOOKBACK_STEP_NAME}", "date=$lookbackDate"),
            listOf("step=${CollectionPlayerSyncJobConfig.FULL_BATTLE_STEP_NAME}", "date=$date"),
            listOf("step=${CollectionPlayerSyncJobConfig.FULL_BATTLE_LOOKBACK_STEP_NAME}", "date=$lookbackDate"),
        )
        assertThat(summaries.map { it[2] }).containsExactly("tags=2", "tags=2", "tags=0", "tags=0", "tags=3", "tags=1")
    }

    /** 그 날짜 한낮(KST)에 순위형 · 결과형 전투를 하나씩 넣는다. 태그는 [tagsOf] 다. */
    private fun saveBattles(
        date: LocalDate,
        prefix: String,
    ) {
        val battleAt = noonOf(date)
        support.saveRankBattle(
            battleKey = "rank-$prefix",
            teams = listOf(listOf("#${prefix}R1"), listOf("#${prefix}R2")),
            storage = TeamsStorage.ROWS,
            battleAt = battleAt,
        )
        support.saveResultBattle(
            battleKey = "result-$prefix",
            teams = listOf(listOf("#${prefix}S1"), listOf("#${prefix}S2")),
            storage = TeamsStorage.ROWS,
            battleAt = battleAt,
        )
    }

    private fun tagsOf(prefix: String): List<String> = listOf("R1", "R2", "S1", "S2").map { "#$prefix$it" }

    private fun noonOf(date: LocalDate): Instant = date.atTime(LocalTime.NOON).atZone(KOREA_ZONE).toInstant()

    private fun targetByTag(): Map<String, Boolean> =
        collectionPlayerJpaRepository.findAll().associate { it.brawlStarsTag to it.statsTarget }

    /** 그 스텝의 요약 한 줄 */
    private fun summaryOf(
        output: CapturedOutput,
        stepName: String,
    ): String = output.lines().single { it.contains("${SUMMARY_PREFIX}step=$stepName ") }

    private fun jobParameters(date: LocalDate) =
        JobParametersBuilder()
            .addString("date", date.toString())
            .toJobParameters()

    companion object {
        private const val SUMMARY_PREFIX = "[statsPlayerSyncJob] 요약 "
    }
}
