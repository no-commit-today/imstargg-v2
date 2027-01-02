package com.imstargg.batch.operation.implement.task

import com.imstargg.CoreBatchContextTest
import com.imstargg.batch.support.alert.AlertCommand
import com.imstargg.batch.support.alert.AlertManager
import com.imstargg.core.enums.BattleResult
import com.imstargg.core.enums.BattleType
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionFullBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionRankBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionResultBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionFullBattleJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionRankBattleJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionResultBattleJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventRotationItemJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventRotationJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.infrastructure.db.core.test.fixture.BattleEventEntityFixture.Companion.aBattleEventEntity
import com.imstargg.infrastructure.db.core.test.fixture.BattleEventRotationEntityFixture.Companion.aBattleEventRotationEntity
import com.imstargg.infrastructure.db.core.test.fixture.BattleEventRotationItemEntityFixture.Companion.aBattleEventRotationItemEntity
import io.mockk.mockk
import io.mockk.slot
import io.mockk.verify
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import java.time.Instant
import java.time.LocalDate
import java.time.OffsetDateTime

class UnregisteredFullBattleEventAlertTaskTest(
    private val battleEventJpaRepository: BattleEventJpaRepository,
    private val battleEventRotationJpaRepository: BattleEventRotationJpaRepository,
    private val battleEventRotationItemJpaRepository: BattleEventRotationItemJpaRepository,
    private val collectionFullBattleJpaRepository: CollectionFullBattleJpaRepository,
    private val collectionRankBattleJpaRepository: CollectionRankBattleJpaRepository,
    private val collectionResultBattleJpaRepository: CollectionResultBattleJpaRepository,
    private val cleanUp: CleanUp,
) : CoreBatchContextTest() {
    private val alertManager = mockk<AlertManager>(relaxUnitFun = true)

    private val sut =
        UnregisteredFullBattleEventAlertTask(
            alertManager = alertManager,
            battleEventJpaRepository = battleEventJpaRepository,
            battleEventRotationJpaRepository = battleEventRotationJpaRepository,
            battleEventRotationItemJpaRepository = battleEventRotationItemJpaRepository,
            collectionFullBattleJpaRepository = collectionFullBattleJpaRepository,
            collectionRankBattleJpaRepository = collectionRankBattleJpaRepository,
            collectionResultBattleJpaRepository = collectionResultBattleJpaRepository,
        )

    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `로테이션과 통계 전투에 없는 미등록 이벤트를 이벤트마다 한 번 알린다`() {
        // given
        saveFullBattle(battleKey = "battle-1")
        saveFullBattle(battleKey = "battle-2")
        saveFullBattle(battleKey = "battle-3", eventMap = null)

        // when
        sut.alert(DATE)

        // then
        val alert = slot<AlertCommand>()
        verify(exactly = 1) { alertManager.alert(capture(alert)) }
        assertThat(alert.captured.title).contains("[battleEventRegistrationAlertJob] 미등록 배틀 이벤트 감지")
        assertThat(alert.captured.content).contains("eventBrawlStarsId=$EVENT_ID", "modeBrawlStarsId=$MODE_ID")
    }

    @Test
    fun `종류가 없는 전투의 이벤트도 알린다`() {
        // given
        saveFullBattle(battleKey = "battle-1", type = null)

        // when
        sut.alert(DATE)

        // then
        val alert = slot<AlertCommand>()
        verify(exactly = 1) { alertManager.alert(capture(alert)) }
        assertThat(alert.captured.content).contains("map=$MAP_NAME")
    }

    @Test
    fun `친선전에만 나온 이벤트는 알리지 않는다`() {
        // given
        saveFullBattle(battleKey = "battle-1", type = BattleType.FRIENDLY.code)

        // when
        sut.alert(DATE)

        // then
        verify(exactly = 0) { alertManager.alert(any()) }
    }

    @Test
    fun `이벤트 ID 가 없는 전투는 알리지 않는다`() {
        // given
        saveFullBattle(battleKey = "battle-1", eventBrawlStarsId = 0L, eventMap = null)

        // when
        sut.alert(DATE)

        // then
        verify(exactly = 0) { alertManager.alert(any()) }
    }

    @Test
    fun `등록된 이벤트는 알리지 않는다`() {
        // given
        battleEventJpaRepository.save(
            aBattleEventEntity()
                .withBrawlStarsId(EVENT_ID)
                .withMode(null)
                .withMapBrawlStarsName(MAP_NAME)
                .build(),
        )
        saveFullBattle(battleKey = "battle-1")

        // when
        sut.alert(DATE)

        // then
        verify(exactly = 0) { alertManager.alert(any()) }
    }

    @Test
    fun `그날 로테이션에 나온 이벤트는 로테이션 단계가 알리므로 알리지 않는다`() {
        // given
        saveFullBattle(battleKey = "battle-1")
        saveRotationWithEvent(collectedAt = at("2026-12-22T17:00+09:00"))

        // when
        sut.alert(DATE)

        // then
        verify(exactly = 0) { alertManager.alert(any()) }
    }

    @Test
    fun `다른 날 로테이션에만 나온 이벤트는 알린다`() {
        // given
        saveFullBattle(battleKey = "battle-1")
        saveRotationWithEvent(collectedAt = at("2026-12-21T23:59+09:00"))
        saveRotationWithEvent(collectedAt = at("2026-12-23T00:00+09:00"))

        // when
        sut.alert(DATE)

        // then
        verify(exactly = 1) { alertManager.alert(any()) }
    }

    @Test
    fun `같은 날 순위형 통계 전투에 나온 이벤트는 알리지 않는다`() {
        // given
        saveFullBattle(battleKey = "battle-1")
        collectionRankBattleJpaRepository.save(rankBattle())

        // when
        sut.alert(DATE)

        // then
        verify(exactly = 0) { alertManager.alert(any()) }
    }

    @Test
    fun `같은 날 결과형 통계 전투에 나온 이벤트는 알리지 않는다`() {
        // given
        saveFullBattle(battleKey = "battle-1")
        collectionResultBattleJpaRepository.save(resultBattle())

        // when
        sut.alert(DATE)

        // then
        verify(exactly = 0) { alertManager.alert(any()) }
    }

    @Test
    fun `다른 날 전투에만 나온 이벤트는 알리지 않는다`() {
        // given
        saveFullBattle(battleKey = "battle-1", battleAt = at("2026-12-21T23:59+09:00"))
        saveFullBattle(battleKey = "battle-2", battleAt = at("2026-12-23T00:00+09:00"))

        // when
        sut.alert(DATE)

        // then
        verify(exactly = 0) { alertManager.alert(any()) }
    }

    private fun saveFullBattle(
        battleKey: String,
        battleAt: Instant = BATTLE_AT,
        eventBrawlStarsId: Long = EVENT_ID,
        eventMap: String? = MAP_NAME,
        type: String? = BattleType.RANKED.code,
    ) {
        collectionFullBattleJpaRepository.save(
            CollectionFullBattleEntity(
                battleKey = battleKey,
                battleAt = battleAt,
                eventBrawlStarsId = eventBrawlStarsId,
                eventModeBrawlStarsId = MODE_ID,
                eventMode = "gemGrab2v2",
                eventMap = eventMap,
                mode = "gemGrab",
                type = type,
                result = BattleResult.VICTORY.code,
                battleRank = null,
                duration = null,
                trophyChange = null,
                starPlayerBrawlStarsTag = null,
                levelBrawlStarsId = null,
                levelName = null,
                hasBrawlerList = false,
                playerBrawlStarsTag = PLAYER_TAG,
            ),
        )
    }

    private fun saveRotationWithEvent(collectedAt: Instant) {
        val rotation =
            battleEventRotationJpaRepository.save(
                aBattleEventRotationEntity().withCollectedAt(collectedAt).build(),
            )
        battleEventRotationItemJpaRepository.save(
            aBattleEventRotationItemEntity()
                .withBattleEventRotation(rotation)
                .withEventBrawlStarsId(EVENT_ID)
                .withEventModeBrawlStarsId(MODE_ID)
                .withEventMapName(MAP_NAME)
                .build(),
        )
    }

    private fun rankBattle(): CollectionRankBattleEntity =
        CollectionRankBattleEntity(
            battleKey = "rank-battle",
            battleAt = BATTLE_AT,
            eventBrawlStarsId = EVENT_ID,
            eventModeBrawlStarsId = MODE_ID,
            eventMap = MAP_NAME,
            mode = "soloShowdown",
            type = BattleType.RANKED.code,
            playerBrawlStarsTag = PLAYER_TAG,
            teams = emptyList(),
            battleRank = 1,
        )

    private fun resultBattle(): CollectionResultBattleEntity =
        CollectionResultBattleEntity(
            battleKey = "result-battle",
            battleAt = BATTLE_AT,
            eventBrawlStarsId = EVENT_ID,
            eventModeBrawlStarsId = MODE_ID,
            eventMap = MAP_NAME,
            mode = "gemGrab",
            type = BattleType.RANKED.code,
            playerBrawlStarsTag = PLAYER_TAG,
            teams = emptyList(),
            starPlayerBrawlStarsTag = null,
            result = BattleResult.VICTORY.code,
        )

    private fun at(offsetDateTime: String): Instant = OffsetDateTime.parse(offsetDateTime).toInstant()

    companion object {
        private val DATE = LocalDate.of(2026, 12, 22)
        private val BATTLE_AT = Instant.parse("2026-12-22T09:00:00Z")
        private const val EVENT_ID = 15_009_998L
        private const val MODE_ID = 46L
        private const val MAP_NAME = "Buddy Brawl"
        private const val PLAYER_TAG = "#TAG1"
    }
}
