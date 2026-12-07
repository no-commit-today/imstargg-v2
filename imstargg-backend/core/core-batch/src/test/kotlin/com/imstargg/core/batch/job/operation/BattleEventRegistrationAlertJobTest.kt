package com.imstargg.core.batch.job.operation

import com.imstargg.CoreBatchContextTest
import com.imstargg.core.batch.support.alert.AlertCommand
import com.imstargg.core.batch.support.alert.AlertManager
import com.imstargg.core.enums.BattleType
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleEntityTeamPlayer
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleEntityTeamPlayerBrawler
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionResultBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionResultBattleJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventRankedEventJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.ninjasquad.springmockk.MockkBean
import io.mockk.slot
import io.mockk.verify
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.springframework.batch.core.BatchStatus
import org.springframework.batch.core.job.Job
import org.springframework.batch.core.job.parameters.JobParametersBuilder
import org.springframework.batch.core.launch.JobOperator
import org.springframework.beans.factory.annotation.Qualifier
import java.time.OffsetDateTime

/**
 * 운영 CronJob 은 `--job.name=battleEventRegistrationAlertJob date=yyyy-MM-dd` 로 띄운다.
 * 잡의 배선과 실행 인자만 본다. 알림 로직은 라이터와 로테이션 태스크의 테스트가 맡는다.
 */
class BattleEventRegistrationAlertJobTest(
    private val jobOperator: JobOperator,
    @param:Qualifier(BattleEventRegistrationAlertJobConfig.JOB_NAME) private val battleEventRegistrationAlertJob: Job,
    private val battleEventRankedEventJpaRepository: BattleEventRankedEventJpaRepository,
    private val collectionResultBattleJpaRepository: CollectionResultBattleJpaRepository,
    private val cleanUp: CleanUp,
) : CoreBatchContextTest() {
    @MockkBean(relaxUnitFun = true)
    private lateinit var alertManager: AlertManager

    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `실행 인자로 받은 날짜의 미등록 이벤트를 알리고 경쟁전 이벤트는 저장하지 않는다`() {
        // given
        collectionResultBattleJpaRepository.save(soloRankedResultBattle())
        val jobParameters =
            JobParametersBuilder()
                .addString("date", BATTLE_DATE)
                .toJobParameters()

        // when
        val execution = jobOperator.start(battleEventRegistrationAlertJob, jobParameters)

        // then
        assertThat(execution.status).isEqualTo(BatchStatus.COMPLETED)
        val alert = slot<AlertCommand>()
        verify(exactly = 1) { alertManager.alert(capture(alert)) }
        assertThat(alert.captured.title).contains("[battleEventRegistrationAlertJob] 미등록 배틀 이벤트 감지")
        assertThat(battleEventRankedEventJpaRepository.findAllByRankedSeasonId(SEASON_35)).isEmpty()
    }

    private fun soloRankedResultBattle(): CollectionResultBattleEntity {
        val playerTag = "#TAG1"
        return CollectionResultBattleEntity(
            battleKey = "battle-1",
            battleAt = OffsetDateTime.parse("${BATTLE_DATE}T12:00:00+09:00").toInstant(),
            eventBrawlStarsId = EVENT_ID,
            eventModeBrawlStarsId = MODE_ID,
            eventMap = MAP_NAME,
            mode = "gemGrab",
            type = BattleType.SOLO_RANKED.code,
            playerBrawlStarsTag = playerTag,
            teams =
                listOf(
                    listOf(
                        CollectionBattleEntityTeamPlayer(
                            brawlStarsTag = playerTag,
                            name = "Player1",
                            brawler =
                                CollectionBattleEntityTeamPlayerBrawler(
                                    brawlStarsId = 16_000_000L,
                                    name = "SHELLY",
                                    power = 11,
                                    trophies = 1000,
                                ),
                        ),
                    ),
                ),
            starPlayerBrawlStarsTag = null,
            result = "victory",
        )
    }

    companion object {
        private const val EVENT_ID = 15_000_001L
        private const val MODE_ID = 1L
        private const val MAP_NAME = "Hard Rock Mine"

        private const val BATTLE_DATE = "2025-08-01"
        private const val SEASON_35 = 35
    }
}
