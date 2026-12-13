package com.imstargg.batch.brawlstars.job.collection

import com.imstargg.CoreBatchContextTest
import com.imstargg.batch.brawlstars.implement.collection.CollectionBattleTestSupport
import com.imstargg.batch.brawlstars.implement.collection.CollectionBattleTestSupport.TeamsStorage
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionBattleTeamPlayerJdbcRepository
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
    private val cleanUp: CleanUp,
) : CoreBatchContextTest() {
    private val support = CollectionBattleTestSupport(resultBattleJpaRepository, rankBattleJpaRepository, teamPlayerRepository)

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
    fun `잡을 돌리면 스텝마다 요약이 한 줄씩 남고 날짜가 그 스텝의 날짜다`(output: CapturedOutput) {
        // given
        val date = LocalDate.of(2026, 11, 22)
        val lookbackDate = date.minusDays(CollectionPlayerSyncJobConfig.LOOKBACK_DAYS)
        saveBattles(date, "D")

        // when
        val execution = jobOperator.start(sut, jobParameters(date))

        // then
        assertThat(execution.status).isEqualTo(BatchStatus.COMPLETED)
        val summaries =
            output
                .lines()
                .filter { it.contains("[statsPlayerSyncJob] 요약 ") }
                .map { it.substringAfter("[statsPlayerSyncJob] 요약 ").split(" ") }
        assertThat(summaries.map { it.take(2) }).containsExactly(
            listOf("step=${CollectionPlayerSyncJobConfig.RANK_BATTLE_STEP_NAME}", "date=$date"),
            listOf("step=${CollectionPlayerSyncJobConfig.RESULT_BATTLE_STEP_NAME}", "date=$date"),
            listOf("step=${CollectionPlayerSyncJobConfig.RANK_BATTLE_LOOKBACK_STEP_NAME}", "date=$lookbackDate"),
            listOf("step=${CollectionPlayerSyncJobConfig.RESULT_BATTLE_LOOKBACK_STEP_NAME}", "date=$lookbackDate"),
        )
        assertThat(summaries.map { it[2] }).containsExactly("tags=2", "tags=2", "tags=0", "tags=0")
    }

    /** 그 날짜 한낮(KST)에 순위형 · 결과형 전투를 하나씩 넣는다. 태그는 [tagsOf] 다. */
    private fun saveBattles(
        date: LocalDate,
        prefix: String,
    ) {
        val battleAt: Instant = date.atTime(LocalTime.NOON).atZone(KOREA_ZONE).toInstant()
        support.saveRankBattle("rank-$prefix", listOf(listOf("#${prefix}R1"), listOf("#${prefix}R2")), TeamsStorage.ROWS, battleAt)
        support.saveResultBattle("result-$prefix", listOf(listOf("#${prefix}S1"), listOf("#${prefix}S2")), TeamsStorage.ROWS, battleAt)
    }

    private fun tagsOf(prefix: String): List<String> = listOf("R1", "R2", "S1", "S2").map { "#$prefix$it" }

    private fun jobParameters(date: LocalDate) =
        JobParametersBuilder()
            .addString("date", date.toString())
            .toJobParameters()
}
