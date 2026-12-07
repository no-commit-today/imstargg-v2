package com.imstargg.core.batch.job.operation

import com.imstargg.CoreBatchContextTest
import com.imstargg.core.batch.support.alert.AlertCommand
import com.imstargg.core.batch.support.alert.AlertManager
import com.imstargg.core.enums.BattleType
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleEntityTeamPlayer
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleEntityTeamPlayerBrawler
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionRankBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventModeJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.infrastructure.db.core.test.fixture.BattleEventEntityFixture.Companion.aBattleEventEntity
import com.imstargg.infrastructure.db.core.test.fixture.BattleEventModeEntityFixture.Companion.aBattleEventModeEntity
import io.mockk.mockk
import io.mockk.slot
import io.mockk.verify
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.springframework.batch.infrastructure.item.Chunk
import java.time.Instant
import java.time.OffsetDateTime

class BattleEventRegistrationAlertItemWriterTest(
    private val battleEventJpaRepository: BattleEventJpaRepository,
    private val battleEventModeJpaRepository: BattleEventModeJpaRepository,
    private val cleanUp: CleanUp,
) : CoreBatchContextTest() {
    private val alertManager = mockk<AlertManager>(relaxUnitFun = true)

    private val sut =
        BattleEventRegistrationAlertItemWriter<CollectionRankBattleEntity>(
            alertManager = alertManager,
            battleEventJpaRepository = battleEventJpaRepository,
        )

    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `등록되지 않은 이벤트를 발견하면 경고를 발송한다`() {
        // when
        sut.write(Chunk(listOf(soloRankedBattle(battleKey = "battle-1"))))

        // then
        val alert = slot<AlertCommand>()
        verify(exactly = 1) { alertManager.alert(capture(alert)) }
        assertThat(alert.captured.title).contains("[battleEventRegistrationAlertJob] 미등록 배틀 이벤트 감지")
        assertThat(alert.captured.content).contains(EVENT_ID.toString())
    }

    @Test
    fun `이미 확인한 이벤트는 다음 청크에서 다시 경고하지 않는다`() {
        // given
        sut.write(Chunk(listOf(soloRankedBattle(battleKey = "battle-1"))))

        // when
        sut.write(Chunk(listOf(soloRankedBattle(battleKey = "battle-2"))))

        // then
        verify(exactly = 1) { alertManager.alert(any()) }
    }

    @Test
    fun `등록된 이벤트와 맵이 다르면 불일치 경고를 발송한다`() {
        // given
        battleEventJpaRepository.save(
            aBattleEventEntity()
                .withBrawlStarsId(EVENT_ID)
                .withMode(null)
                .withMapBrawlStarsName(MAP_NAME)
                .build(),
        )

        // when
        sut.write(Chunk(listOf(soloRankedBattle(battleKey = "battle-1", eventMap = "Another Map"))))

        // then
        val alert = slot<AlertCommand>()
        verify(exactly = 1) { alertManager.alert(capture(alert)) }
        assertThat(alert.captured.title).contains("[battleEventRegistrationAlertJob] 배틀 이벤트 불일치")
    }

    @Test
    fun `등록된 이벤트와 모드가 다르면 불일치 경고를 발송한다`() {
        // given
        val mode = battleEventModeJpaRepository.save(aBattleEventModeEntity().withBrawlStarsId(MODE_ID).build())
        battleEventJpaRepository.save(
            aBattleEventEntity()
                .withBrawlStarsId(EVENT_ID)
                .withMode(mode)
                .withMapBrawlStarsName(MAP_NAME)
                .build(),
        )

        // when
        sut.write(Chunk(listOf(soloRankedBattle(battleKey = "battle-1", eventModeBrawlStarsId = MODE_ID + 1))))

        // then
        val alert = slot<AlertCommand>()
        verify(exactly = 1) { alertManager.alert(capture(alert)) }
        assertThat(alert.captured.title).contains("배틀 이벤트 불일치")
    }

    @Test
    fun `같은 청크에 같은 미등록 이벤트의 전투가 여러 번 있어도 한 번만 경고한다`() {
        // when
        sut.write(
            Chunk(
                listOf(
                    soloRankedBattle(battleKey = "battle-1"),
                    soloRankedBattle(battleKey = "battle-2"),
                    soloRankedBattle(battleKey = "battle-3"),
                ),
            ),
        )

        // then
        verify(exactly = 1) { alertManager.alert(any()) }
    }

    @Test
    fun `같은 청크에 미등록 이벤트가 둘이면 이벤트마다 한 번씩 경고한다`() {
        // when
        sut.write(
            Chunk(
                listOf(
                    soloRankedBattle(battleKey = "battle-1"),
                    soloRankedBattle(battleKey = "battle-2"),
                    soloRankedBattle(battleKey = "battle-3", eventBrawlStarsId = OTHER_EVENT_ID),
                ),
            ),
        )

        // then
        val alerts = mutableListOf<AlertCommand>()
        verify(exactly = 2) { alertManager.alert(capture(alerts)) }
        assertThat(alerts.map { it.content })
            .anySatisfy { assertThat(it).contains("eventBrawlStarsId=$EVENT_ID,") }
            .anySatisfy { assertThat(it).contains("eventBrawlStarsId=$OTHER_EVENT_ID,") }
    }

    @Test
    fun `같은 청크에 같은 이벤트의 불일치 전투가 여러 번 있어도 한 번만 경고한다`() {
        // given
        battleEventJpaRepository.save(
            aBattleEventEntity()
                .withBrawlStarsId(EVENT_ID)
                .withMode(null)
                .withMapBrawlStarsName(MAP_NAME)
                .build(),
        )

        // when
        sut.write(
            Chunk(
                listOf(
                    soloRankedBattle(battleKey = "battle-1", eventMap = "Another Map"),
                    soloRankedBattle(battleKey = "battle-2", eventMap = "Another Map"),
                ),
            ),
        )

        // then
        verify(exactly = 1) { alertManager.alert(any()) }
    }

    @Test
    fun `같은 청크에서 앞 전투가 일치해도 뒤 전투가 다르면 불일치를 경고한다`() {
        // given
        battleEventJpaRepository.save(
            aBattleEventEntity()
                .withBrawlStarsId(EVENT_ID)
                .withMode(null)
                .withMapBrawlStarsName(MAP_NAME)
                .build(),
        )

        // when
        sut.write(
            Chunk(
                listOf(
                    soloRankedBattle(battleKey = "battle-1"),
                    soloRankedBattle(battleKey = "battle-2", eventMap = "Another Map"),
                ),
            ),
        )

        // then
        val alert = slot<AlertCommand>()
        verify(exactly = 1) { alertManager.alert(capture(alert)) }
        assertThat(alert.captured.title).contains("배틀 이벤트 불일치")
        assertThat(alert.captured.content).contains("map=Another Map")
    }

    /** 모드·맵이 배틀과 일치해 불일치 경고가 나가지 않는 이벤트를 등록한다. */
    private fun saveRegisteredEvent(eventBrawlStarsId: Long) {
        val mode = battleEventModeJpaRepository.save(aBattleEventModeEntity().withBrawlStarsId(MODE_ID).build())
        battleEventJpaRepository.save(
            aBattleEventEntity()
                .withBrawlStarsId(eventBrawlStarsId)
                .withMode(mode)
                .withMapBrawlStarsName(MAP_NAME)
                .build(),
        )
    }

    private fun soloRankedBattle(
        battleKey: String,
        eventBrawlStarsId: Long = EVENT_ID,
        battleAt: Instant = BATTLE_AT_SEASON_35,
        type: String = BattleType.SOLO_RANKED.code,
        eventMap: String = MAP_NAME,
        eventModeBrawlStarsId: Long = MODE_ID,
    ): CollectionRankBattleEntity {
        val playerTag = "#TAG1"
        return CollectionRankBattleEntity(
            battleKey = battleKey,
            battleAt = battleAt,
            eventBrawlStarsId = eventBrawlStarsId,
            eventModeBrawlStarsId = eventModeBrawlStarsId,
            eventMap = eventMap,
            mode = "gemGrab",
            type = type,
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
            battleRank = 1,
        )
    }

    companion object {
        private const val EVENT_ID = 15_000_001L
        private const val OTHER_EVENT_ID = 15_000_002L
        private const val MODE_ID = 1L
        private const val MAP_NAME = "Hard Rock Mine"
        private const val SEASON_35 = 35

        private val BATTLE_AT_SEASON_35: Instant = OffsetDateTime.parse("2025-08-01T12:00:00+09:00").toInstant()
    }
}
