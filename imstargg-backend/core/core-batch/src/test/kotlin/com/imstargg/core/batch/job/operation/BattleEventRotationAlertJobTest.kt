package com.imstargg.core.batch.job.operation

import com.imstargg.CoreBatchContextTest
import com.imstargg.core.batch.support.alert.AlertManager
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventRotationItemJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventRotationJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.infrastructure.db.core.test.fixture.BattleEventRotationEntityFixture.Companion.aBattleEventRotationEntity
import com.imstargg.infrastructure.db.core.test.fixture.BattleEventRotationItemEntityFixture.Companion.aBattleEventRotationItemEntity
import com.ninjasquad.springmockk.MockkBean
import io.mockk.verify
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.springframework.batch.core.BatchStatus
import org.springframework.batch.core.job.Job
import org.springframework.batch.core.job.parameters.InvalidJobParametersException
import org.springframework.batch.core.job.parameters.JobParameters
import org.springframework.batch.core.job.parameters.JobParametersBuilder
import org.springframework.batch.core.launch.JobInstanceAlreadyCompleteException
import org.springframework.batch.core.launch.JobOperator
import org.springframework.beans.factory.annotation.Qualifier
import java.time.OffsetDateTime

/**
 * 운영 CronJob 은 `--job.name=battleEventRotationAlertJob window=<UTC epoch 초 / 3600>` 로 띄운다.
 * 잡의 배선과 실행 인자만 본다. 알림 로직은 `BattleEventRotationAlertTaskTest` 가 맡는다.
 */
class BattleEventRotationAlertJobTest(
    private val jobOperator: JobOperator,
    @param:Qualifier(BattleEventRotationAlertJobConfig.JOB_NAME) private val battleEventRotationAlertJob: Job,
    private val battleEventRotationJpaRepository: BattleEventRotationJpaRepository,
    private val battleEventRotationItemJpaRepository: BattleEventRotationItemJpaRepository,
    private val cleanUp: CleanUp,
) : CoreBatchContextTest() {
    @MockkBean(relaxUnitFun = true)
    private lateinit var alertManager: AlertManager

    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `실행 인자로 받은 window 구간의 첫 등장 미등록 이벤트를 알린다`() {
        // given
        saveRotation("2026-11-28T09:00:00+09:00", REGISTERED_LATER_EVENT_ID)
        saveRotation("2026-11-28T10:00:00+09:00", REGISTERED_LATER_EVENT_ID, EVENT_ID)

        // when
        val execution = jobOperator.start(battleEventRotationAlertJob, windowParameters(WINDOW))

        // then
        assertThat(execution.status).isEqualTo(BatchStatus.COMPLETED)
        verify(exactly = 1) { alertManager.alert(any()) }
    }

    @Test
    fun `window 없이 실행하면 인자 검증에서 실패한다`() {
        assertThatThrownBy { jobOperator.start(battleEventRotationAlertJob, JobParameters()) }
            .isInstanceOf(InvalidJobParametersException::class.java)
    }

    @Test
    fun `같은 window 로 다시 실행하면 이미 끝난 실행이라 다시 돌지 않는다`() {
        // given
        saveRotation("2026-11-28T10:00:00+09:00", REGISTERED_LATER_EVENT_ID)
        saveRotation("2026-11-28T11:00:00+09:00", REGISTERED_LATER_EVENT_ID, EVENT_ID)
        jobOperator.start(battleEventRotationAlertJob, windowParameters(NEXT_WINDOW))

        // when, then
        assertThatThrownBy { jobOperator.start(battleEventRotationAlertJob, windowParameters(NEXT_WINDOW)) }
            .isInstanceOf(JobInstanceAlreadyCompleteException::class.java)
        verify(exactly = 1) { alertManager.alert(any()) }
    }

    private fun windowParameters(window: String): JobParameters =
        JobParametersBuilder()
            .addString("window", window)
            .toJobParameters()

    private fun saveRotation(
        collectedAt: String,
        vararg eventBrawlStarsIds: Long,
    ) {
        val rotation =
            battleEventRotationJpaRepository.save(
                aBattleEventRotationEntity().withCollectedAt(OffsetDateTime.parse(collectedAt).toInstant()).build(),
            )
        eventBrawlStarsIds.forEachIndexed { index, eventBrawlStarsId ->
            battleEventRotationItemJpaRepository.save(
                aBattleEventRotationItemEntity()
                    .withBattleEventRotation(rotation)
                    .withEventBrawlStarsId(eventBrawlStarsId)
                    .withSlotId(index + 1)
                    .build(),
            )
        }
    }

    companion object {
        /** 2026-11-28 KST 09:10 ~ 10:10 구간 */
        private const val WINDOW = "498841"

        /**
         * 2026-11-28 KST 10:10 ~ 11:10 구간. 잡 실행 기록은 테스트 사이에 지워지지 않으므로 같은 window 를 쓰는
         * 다른 테스트와 겹치지 않게 다른 값을 쓴다.
         */
        private const val NEXT_WINDOW = "498842"
        private const val EVENT_ID = 15_009_001L

        /** 두 수집분에 모두 있어 새로 나온 것이 아니므로 등록 여부와 상관없이 알리지 않는다. */
        private const val REGISTERED_LATER_EVENT_ID = 15_009_999L
    }
}
