package com.imstargg.batch.brawlstars.implement

import com.imstargg.CoreBatchContextTest
import com.imstargg.core.enums.BattleType
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleEntityTeamPlayer
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleEntityTeamPlayerBrawler
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionRankBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.event.BattleEventRankedEventEntity
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventModeJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventRankedEventJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.infrastructure.db.core.test.fixture.BattleEventEntityFixture.Companion.aBattleEventEntity
import com.imstargg.infrastructure.db.core.test.fixture.BattleEventModeEntityFixture.Companion.aBattleEventModeEntity
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.springframework.batch.infrastructure.item.Chunk
import java.time.Instant
import java.time.OffsetDateTime

class BattleEventSyncItemWriterTest(
    private val battleEventJpaRepository: BattleEventJpaRepository,
    private val battleEventModeJpaRepository: BattleEventModeJpaRepository,
    private val battleEventRankedEventJpaRepository: BattleEventRankedEventJpaRepository,
    private val cleanUp: CleanUp,
) : CoreBatchContextTest() {
    private val sut =
        BattleEventSyncItemWriter<CollectionRankBattleEntity>(
            battleEventRankedEventJpaRepository = battleEventRankedEventJpaRepository,
        )

    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `경쟁전 배틀의 이벤트를 배틀 시점의 시즌 id 로 저장한다`() {
        // given
        saveRegisteredEvent(EVENT_ID)

        // when
        sut.write(Chunk(listOf(soloRankedBattle(battleKey = "battle-1"))))

        // then
        val saved = battleEventRankedEventJpaRepository.findAllByRankedSeasonId(SEASON_35)
        assertThat(saved.map { it.eventBrawlStarsId }).containsExactly(EVENT_ID)
    }

    @Test
    fun `같은 청크에 같은 이벤트가 여러 번 있어도 한 번만 저장한다`() {
        // given
        saveRegisteredEvent(EVENT_ID)

        // when
        sut.write(
            Chunk(
                listOf(
                    soloRankedBattle(battleKey = "battle-1"),
                    soloRankedBattle(battleKey = "battle-2"),
                ),
            ),
        )

        // then
        val saved = battleEventRankedEventJpaRepository.findAllByRankedSeasonId(SEASON_35)
        assertThat(saved).hasSize(1)
    }

    @Test
    fun `이미 등록된 시즌과 이벤트 조합은 다시 저장하지 않는다`() {
        // given
        saveRegisteredEvent(EVENT_ID)
        battleEventRankedEventJpaRepository.save(
            BattleEventRankedEventEntity(rankedSeasonId = SEASON_35, eventBrawlStarsId = EVENT_ID),
        )

        // when
        sut.write(Chunk(listOf(soloRankedBattle(battleKey = "battle-1"))))

        // then
        val saved = battleEventRankedEventJpaRepository.findAllByRankedSeasonId(SEASON_35)
        assertThat(saved).hasSize(1)
    }

    @Test
    fun `경쟁전이 아닌 배틀의 이벤트는 저장하지 않는다`() {
        // given
        saveRegisteredEvent(EVENT_ID)

        // when
        sut.write(Chunk(listOf(soloRankedBattle(battleKey = "battle-1", type = BattleType.RANKED.code))))

        // then
        assertThat(battleEventRankedEventJpaRepository.findAll()).isEmpty()
    }

    @Test
    fun `같은 이벤트라도 배틀 시점이 다른 시즌이면 시즌별로 저장한다`() {
        saveRegisteredEvent(EVENT_ID)
        val season31EndAt = OffsetDateTime.parse("2025-04-16T18:00:00+09:00").toInstant()
        val season32StartAt = OffsetDateTime.parse("2025-04-17T18:00:00+09:00").toInstant()

        // when
        sut.write(
            Chunk(
                listOf(
                    soloRankedBattle(battleKey = "battle-1", battleAt = season31EndAt),
                    soloRankedBattle(battleKey = "battle-2", battleAt = season32StartAt),
                ),
            ),
        )

        // then
        assertThat(battleEventRankedEventJpaRepository.findAllByRankedSeasonId(31))
            .extracting<Long> { it.eventBrawlStarsId }
            .containsExactly(EVENT_ID)
        assertThat(battleEventRankedEventJpaRepository.findAllByRankedSeasonId(32))
            .extracting<Long> { it.eventBrawlStarsId }
            .containsExactly(EVENT_ID)
    }

    @Test
    fun `시즌 사이 공백 구간의 배틀은 다음 시즌으로 귀속시킨다`() {
        saveRegisteredEvent(EVENT_ID)
        val betweenSeasons = OffsetDateTime.parse("2025-04-17T00:00:00+09:00").toInstant()

        // when
        sut.write(Chunk(listOf(soloRankedBattle(battleKey = "battle-1", battleAt = betweenSeasons))))

        // then
        assertThat(battleEventRankedEventJpaRepository.findAllByRankedSeasonId(32))
            .extracting<Long> { it.eventBrawlStarsId }
            .containsExactly(EVENT_ID)
    }

    @Test
    fun `등록되지 않은 이벤트의 경쟁전 전투도 저장한다`() {
        // when
        sut.write(Chunk(listOf(soloRankedBattle(battleKey = "battle-1"))))

        // then
        val saved = battleEventRankedEventJpaRepository.findAllByRankedSeasonId(SEASON_35)
        assertThat(saved.map { it.eventBrawlStarsId }).containsExactly(EVENT_ID)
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
