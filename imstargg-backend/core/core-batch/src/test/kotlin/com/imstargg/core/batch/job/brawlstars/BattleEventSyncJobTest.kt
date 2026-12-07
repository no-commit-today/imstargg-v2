package com.imstargg.core.batch.job.brawlstars

import com.imstargg.CoreBatchContextTest
import com.imstargg.core.batch.support.alert.AlertManager
import com.imstargg.core.enums.BattleType
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleEntityTeamPlayer
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleEntityTeamPlayerBrawler
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionResultBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionResultBattleJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventModeJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventRankedEventJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventRotationItemJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventRotationJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.infrastructure.db.core.test.fixture.BattleEventEntityFixture.Companion.aBattleEventEntity
import com.imstargg.infrastructure.db.core.test.fixture.BattleEventModeEntityFixture.Companion.aBattleEventModeEntity
import com.imstargg.infrastructure.db.core.test.fixture.BattleEventRotationEntityFixture.Companion.aBattleEventRotationEntity
import com.imstargg.infrastructure.db.core.test.fixture.BattleEventRotationItemEntityFixture.Companion.aBattleEventRotationItemEntity
import com.ninjasquad.springmockk.MockkBean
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
 * 운영 CronJob 은 `--job.name=battleEventSyncJob date=yyyy-MM-dd` 로 띄우고,
 * Spring Boot 의 `JobLauncherApplicationRunner` 는 그 인자를 [JobOperator.start] 에 그대로 넘긴다.
 * 이 테스트는 같은 경로로 잡을 실행해, 실행 인자 `date` 가 잡까지 전달되는지 고정한다.
 */
class BattleEventSyncJobTest(
    private val jobOperator: JobOperator,
    @param:Qualifier(BattleEventSyncJobConfig.JOB_NAME) private val battleEventSyncJob: Job,
    private val battleEventJpaRepository: BattleEventJpaRepository,
    private val battleEventModeJpaRepository: BattleEventModeJpaRepository,
    private val battleEventRankedEventJpaRepository: BattleEventRankedEventJpaRepository,
    private val collectionResultBattleJpaRepository: CollectionResultBattleJpaRepository,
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
    fun `실행 인자로 받은 날짜의 경쟁전 배틀 이벤트를 시즌 맵으로 저장한다`() {
        // given
        val mode = battleEventModeJpaRepository.save(aBattleEventModeEntity().withBrawlStarsId(MODE_ID).build())
        battleEventJpaRepository.save(
            aBattleEventEntity()
                .withBrawlStarsId(EVENT_ID)
                .withMode(mode)
                .withMapBrawlStarsName(MAP_NAME)
                .build(),
        )
        collectionResultBattleJpaRepository.save(soloRankedResultBattle())
        val jobParameters =
            JobParametersBuilder()
                .addString("date", BATTLE_DATE)
                .toJobParameters()

        // when
        val execution = jobOperator.start(battleEventSyncJob, jobParameters)

        // then
        assertThat(execution.status).isEqualTo(BatchStatus.COMPLETED)
        assertThat(battleEventRankedEventJpaRepository.findAllByRankedSeasonId(SEASON_35))
            .extracting<Long> { it.eventBrawlStarsId }
            .containsExactly(EVENT_ID)
    }

    @Test
    fun `미등록 이벤트가 있어도 알리지 않는다`() {
        // given
        collectionResultBattleJpaRepository.save(soloRankedResultBattle(UNREGISTERED_BATTLE_DATE))
        val rotation =
            battleEventRotationJpaRepository.save(
                aBattleEventRotationEntity()
                    .withCollectedAt(OffsetDateTime.parse("${UNREGISTERED_BATTLE_DATE}T12:00:00+09:00").toInstant())
                    .build(),
            )
        battleEventRotationItemJpaRepository.save(
            aBattleEventRotationItemEntity()
                .withBattleEventRotation(rotation)
                .withEventBrawlStarsId(ROTATION_ONLY_EVENT_ID)
                .build(),
        )
        val jobParameters =
            JobParametersBuilder()
                .addString("date", UNREGISTERED_BATTLE_DATE)
                .toJobParameters()

        // when
        val execution = jobOperator.start(battleEventSyncJob, jobParameters)

        // then
        assertThat(execution.status).isEqualTo(BatchStatus.COMPLETED)
        assertThat(battleEventRankedEventJpaRepository.findAll())
            .extracting<Long> { it.eventBrawlStarsId }
            .containsExactly(EVENT_ID)
        verify(exactly = 0) { alertManager.alert(any()) }
    }

    private fun soloRankedResultBattle(battleDate: String = BATTLE_DATE): CollectionResultBattleEntity {
        val playerTag = "#TAG1"
        return CollectionResultBattleEntity(
            battleKey = "battle-1",
            battleAt = OffsetDateTime.parse("${battleDate}T12:00:00+09:00").toInstant(),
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

        /** 잡 실행 기록은 테스트 사이에 지워지지 않으므로 다른 테스트와 다른 날짜로 실행한다. */
        private const val UNREGISTERED_BATTLE_DATE = "2025-08-02"
        private const val ROTATION_ONLY_EVENT_ID = 15_000_002L
        private const val SEASON_35 = 35
    }
}
