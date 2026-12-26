package com.imstargg.api.brawlstars.application

import com.imstargg.CoreApiContextTest
import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.api.support.CacheNames
import com.imstargg.api.support.CoreException
import com.imstargg.api.support.ErrorType
import com.imstargg.core.enums.Language
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageEntity
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageType
import com.imstargg.infrastructure.db.core.brawlstars.MessageEntity
import com.imstargg.infrastructure.db.core.brawlstars.MessageType
import com.imstargg.infrastructure.db.core.brawlstars.event.BattleEventEntity
import com.imstargg.infrastructure.db.core.brawlstars.event.BattleEventModeEntity
import com.imstargg.infrastructure.db.core.brawlstars.event.BattleEventRankedEventEntity
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventModeJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventRankedEventJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventRotationItemJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventRotationJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.repository.BrawlStarsImageJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.repository.MessageJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.infrastructure.db.core.test.fixture.BattleEventEntityFixture.Companion.aBattleEventEntity
import com.imstargg.infrastructure.db.core.test.fixture.BattleEventModeEntityFixture.Companion.aBattleEventModeEntity
import com.imstargg.infrastructure.db.core.test.fixture.BattleEventRotationEntityFixture.Companion.aBattleEventRotationEntity
import com.imstargg.infrastructure.db.core.test.fixture.BattleEventRotationItemEntityFixture.Companion.aBattleEventRotationItemEntity
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.catchThrowableOfType
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.boot.test.context.TestConfiguration
import org.springframework.cache.CacheManager
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Import
import org.springframework.context.annotation.Primary
import java.time.Clock
import java.time.OffsetDateTime
import java.time.ZoneId

@Import(BattleEventServiceTest.FixedClockConfig::class)
class BattleEventServiceTest(
    private val sut: BattleEventService,
    private val cleanUp: CleanUp,
    private val battleEventJpaRepository: BattleEventJpaRepository,
    private val battleEventModeJpaRepository: BattleEventModeJpaRepository,
    private val battleEventRankedEventJpaRepository: BattleEventRankedEventJpaRepository,
    private val rotationJpaRepository: BattleEventRotationJpaRepository,
    private val rotationItemJpaRepository: BattleEventRotationItemJpaRepository,
    private val messageJpaRepository: MessageJpaRepository,
    private val imageJpaRepository: BrawlStarsImageJpaRepository,
    private val cacheManager: CacheManager,
) : CoreApiContextTest() {
    @TestConfiguration
    class FixedClockConfig {
        @Bean
        @Primary
        fun fixedClock(): Clock = Clock.fixed(NOW.toInstant(), ZoneId.of("Asia/Seoul"))
    }

    companion object {
        val NOW: OffsetDateTime = OffsetDateTime.parse("2025-08-01T12:00:00+09:00")
        const val CURRENT_SEASON_ID = 35
        const val PAST_SEASON_ID = 32
    }

    @BeforeEach
    fun setUp() {
        cleanUp.all()
        cacheManager.getCache(CacheNames.BATTLE_EVENT)?.clear()
    }

    @Test
    fun `get 은 존재하는 id 면 BattleEvent 를 반환한다`() {
        // given
        battleEventJpaRepository.save(
            aBattleEventEntity()
                .withBrawlStarsId(15_000_001L)
                .withMode(null)
                .build(),
        )

        // when
        val result = sut.get(BrawlStarsId(15_000_001L))

        // then
        assertThat(result.id.value).isEqualTo(15_000_001L)
        assertThat(result.mode).isNull()
        assertThat(result.mapImageUrl).isNull()
    }

    @Test
    fun `단건 조회와 검색에서 이벤트의 맵 이미지와 모드 아이콘을 각각 반환한다`() {
        // given
        val eventId = 15_000_008L
        val modeId = 20L
        val mode = battleEventModeJpaRepository.save(aBattleEventModeEntity().withBrawlStarsId(modeId).build())
        battleEventJpaRepository.save(BattleEventEntity(brawlStarsId = eventId, mode = mode, mapName = "Hard Rock Mine"))
        messageJpaRepository.save(
            MessageEntity(type = MessageType.BATTLE_EVENT_NAME, brawlStarsId = eventId, lang = Language.KOREAN, content = "광산 분쟁"),
        )
        imageJpaRepository.saveAll(
            listOf(
                BrawlStarsImageEntity(
                    type = BrawlStarsImageType.BATTLE_EVENT_MAP,
                    brawlStarsId = eventId,
                    storedName = "event/map/hard-rock-mine.webp",
                ),
                BrawlStarsImageEntity(
                    type = BrawlStarsImageType.BATTLE_EVENT_MODE_ICON,
                    brawlStarsId = modeId,
                    storedName = "event/mode/icon/gem-grab.webp",
                ),
            ),
        )

        // when
        val detail = sut.get(BrawlStarsId(eventId))
        val searchResult = sut.search("광산").single()

        // then
        assertThat(listOf(detail, searchResult)).allSatisfy { event ->
            assertThat(event.mapImageUrl).isEqualTo("http://localhost:4566/imstargg-images-local/event/map/hard-rock-mine.webp")
            assertThat(event.mode?.iconImageUrl).isEqualTo("http://localhost:4566/imstargg-images-local/event/mode/icon/gem-grab.webp")
        }
    }

    @Test
    fun `get 은 미존재 id 면 NOT_FOUND 예외가 발생한다`() {
        // when
        val ex =
            catchThrowableOfType(CoreException::class.java) {
                sut.get(BrawlStarsId(99_999_999L))
            }

        // then
        assertThat(ex.errorType).isEqualTo(ErrorType.NOT_FOUND)
    }

    @Test
    fun `search 는 매칭되는 BATTLE_EVENT_NAME 메시지가 없으면 빈 리스트를 반환한다`() {
        // when
        val result = sut.search("아무이름")

        // then
        assertThat(result).isEmpty()
    }

    @Test
    fun `search 는 맵 이름 메시지에 부분 일치(대소문자 무시)하는 이벤트를 반환한다`() {
        // given
        battleEventJpaRepository.save(
            BattleEventEntity(brawlStarsId = 15_000_777L, mode = null, mapName = "Hard Rock Mine"),
        )
        battleEventJpaRepository.save(
            BattleEventEntity(brawlStarsId = 15_000_778L, mode = null, mapName = "Snake Prairie"),
        )
        messageJpaRepository.save(
            MessageEntity(
                type = MessageType.BATTLE_EVENT_NAME,
                brawlStarsId = 15_000_777L,
                lang = Language.DEFAULT,
                content = "Hard Rock Mine",
            ),
        )
        messageJpaRepository.save(
            MessageEntity(
                type = MessageType.BATTLE_EVENT_NAME,
                brawlStarsId = 15_000_778L,
                lang = Language.DEFAULT,
                content = "Snake Prairie",
            ),
        )

        // when
        val result = sut.search("rock")

        // then
        assertThat(result).hasSize(1)
        assertThat(result.first().id.value).isEqualTo(15_000_777L)
    }

    @Test
    fun `get 은 이름 메시지가 없어도 원본 맵 이름을 함께 돌려준다`() {
        // given
        battleEventJpaRepository.save(
            BattleEventEntity(brawlStarsId = 15_000_780L, mode = null, mapName = "Hard Rock Mine"),
        )

        // when
        val result = sut.get(BrawlStarsId(15_000_780L))

        // then
        assertThat(result.mapName.messages).isEmpty()
        assertThat(result.brawlStarsMapName).isEqualTo("Hard Rock Mine")
    }

    @Test
    fun `search 결과에도 원본 맵 이름이 실린다`() {
        // given
        battleEventJpaRepository.save(
            BattleEventEntity(brawlStarsId = 15_000_781L, mode = null, mapName = "Hard Rock Mine"),
        )
        messageJpaRepository.save(
            MessageEntity(
                type = MessageType.BATTLE_EVENT_NAME,
                brawlStarsId = 15_000_781L,
                lang = Language.KOREAN,
                content = "광산 분쟁",
            ),
        )

        // when
        val result = sut.search("광산")

        // then
        assertThat(result).hasSize(1)
        assertThat(result.first().brawlStarsMapName).isEqualTo("Hard Rock Mine")
    }

    @Test
    fun `search 는 map_name 컬럼이 null 인 이벤트를 이름 메시지가 있어도 노출하지 않는다`() {
        // given - map_name null + 이름 메시지 존재 (admin 의 mapName null 게이팅과 동일 규약)
        battleEventJpaRepository.save(
            BattleEventEntity(brawlStarsId = 15_000_779L, mode = null, mapName = null),
        )
        messageJpaRepository.save(
            MessageEntity(
                type = MessageType.BATTLE_EVENT_NAME,
                brawlStarsId = 15_000_779L,
                lang = Language.DEFAULT,
                content = "Hidden Cave",
            ),
        )

        // when
        val result = sut.search("cave")

        // then
        assertThat(result).isEmpty()
    }

    @Test
    fun `getCurrentRotationEvents 는 로테이션 데이터가 없으면 빈 리스트를 반환한다`() {
        // when
        val result = sut.getCurrentRotationEvents()

        // then
        assertThat(result).isEmpty()
    }

    @Test
    fun `로테이션을 조회한 뒤 등록한 맵 이미지가 다음 조회에 바로 나타난다`() {
        // given
        val eventId = 15_000_872L
        battleEventJpaRepository.save(BattleEventEntity(brawlStarsId = eventId, mode = null, mapName = "Hard Rock Mine"))
        val rotation = rotationJpaRepository.save(aBattleEventRotationEntity().build())
        rotationItemJpaRepository.save(
            aBattleEventRotationItemEntity()
                .withBattleEventRotation(rotation)
                .withEventBrawlStarsId(eventId)
                .build(),
        )
        val before = sut.getCurrentRotationEvents().single()
        assertThat(before.event.mapImageUrl).isNull()
        imageJpaRepository.save(
            BrawlStarsImageEntity(
                type = BrawlStarsImageType.BATTLE_EVENT_MAP,
                brawlStarsId = eventId,
                storedName = "event/map/hard-rock-mine.webp",
            ),
        )

        // when
        val after = sut.getCurrentRotationEvents().single()

        // then
        assertThat(after.event.mapImageUrl).isEqualTo("http://localhost:4566/imstargg-images-local/event/map/hard-rock-mine.webp")
    }

    @Test
    fun `getRankedEvents 는 현재 시즌에 등록된 이벤트가 없으면 빈 리스트를 반환한다`() {
        // when
        val result = sut.getRankedEvents()

        // then
        assertThat(result).isEmpty()
    }

    @Test
    fun `getRankedEvents 는 seasonId 가 없으면 현재 시즌 이벤트를 반환한다`() {
        // given
        saveRankedEvent(seasonId = CURRENT_SEASON_ID, eventBrawlStarsId = 15_000_101L)
        saveRankedEvent(seasonId = PAST_SEASON_ID, eventBrawlStarsId = 15_000_102L)

        // when
        val result = sut.getRankedEvents()

        // then
        assertThat(result).hasSize(1)
        assertThat(result.first().id.value).isEqualTo(15_000_101L)
    }

    @Test
    fun `전체 이벤트를 캐시한 뒤 새로 등록한 맵도 경쟁전 목록에 바로 나타난다`() {
        // given
        saveRankedEvent(CURRENT_SEASON_ID, 15_000_101L)
        sut.search("광산")
        sut.getRankedEvents()
        saveRankedEvent(CURRENT_SEASON_ID, 15_000_102L)

        // when
        val result = sut.getRankedEvents()

        // then
        assertThat(result.map { it.id.value }).containsExactlyInAnyOrder(15_000_101L, 15_000_102L)
    }

    @Test
    fun `getRankedEvents 는 모드 번호순, 같은 모드 안에서는 맵 번호순으로 반환하고 모드 없는 맵은 맨 뒤에 둔다`() {
        // given
        val gemGrab = battleEventModeJpaRepository.save(aBattleEventModeEntity().withBrawlStarsId(0L).build())
        val knockout = battleEventModeJpaRepository.save(aBattleEventModeEntity().withBrawlStarsId(20L).build())
        saveRankedEvent(seasonId = CURRENT_SEASON_ID, eventBrawlStarsId = 15_000_101L, mode = null)
        saveRankedEvent(seasonId = CURRENT_SEASON_ID, eventBrawlStarsId = 15_000_102L, mode = knockout)
        saveRankedEvent(seasonId = CURRENT_SEASON_ID, eventBrawlStarsId = 15_000_105L, mode = gemGrab)
        saveRankedEvent(seasonId = CURRENT_SEASON_ID, eventBrawlStarsId = 15_000_104L, mode = knockout)
        saveRankedEvent(seasonId = CURRENT_SEASON_ID, eventBrawlStarsId = 15_000_103L, mode = gemGrab)

        // when
        val result = sut.getRankedEvents()

        // then
        assertThat(result.map { it.id.value })
            .containsExactly(15_000_103L, 15_000_105L, 15_000_102L, 15_000_104L, 15_000_101L)
    }

    @Test
    fun `getRankedEvents 는 seasonId 로 과거 시즌 이벤트를 반환한다`() {
        // given
        saveRankedEvent(seasonId = CURRENT_SEASON_ID, eventBrawlStarsId = 15_000_101L)
        saveRankedEvent(seasonId = PAST_SEASON_ID, eventBrawlStarsId = 15_000_102L)

        // when
        val result = sut.getRankedEvents(PAST_SEASON_ID)

        // then
        assertThat(result).hasSize(1)
        assertThat(result.first().id.value).isEqualTo(15_000_102L)
    }

    @Test
    fun `getRankedEvents 는 아직 오지 않은 시즌의 seasonId 면 INVALID_REQUEST 예외가 발생한다`() {
        // when
        val ex =
            catchThrowableOfType(CoreException::class.java) {
                sut.getRankedEvents(CURRENT_SEASON_ID + 1)
            }

        // then
        assertThat(ex.errorType).isEqualTo(ErrorType.INVALID_REQUEST)
    }

    @Test
    fun `getRankedEvents 는 2_0 이전 시즌의 seasonId 면 INVALID_REQUEST 예외가 발생한다`() {
        // when
        val ex =
            catchThrowableOfType(CoreException::class.java) {
                sut.getRankedEvents(30)
            }

        // then
        assertThat(ex.errorType).isEqualTo(ErrorType.INVALID_REQUEST)
    }

    @Test
    fun `getRankedEvents 는 비정상적으로 큰 seasonId 도 즉시 INVALID_REQUEST 로 거부한다`() {
        val ex =
            catchThrowableOfType(CoreException::class.java) {
                sut.getRankedEvents(Int.MAX_VALUE)
            }

        // then
        assertThat(ex.errorType).isEqualTo(ErrorType.INVALID_REQUEST)
    }

    private fun saveRankedEvent(
        seasonId: Int,
        eventBrawlStarsId: Long,
        mode: BattleEventModeEntity? = null,
    ) {
        battleEventJpaRepository.save(
            aBattleEventEntity()
                .withBrawlStarsId(eventBrawlStarsId)
                .withMode(mode)
                .build(),
        )
        battleEventRankedEventJpaRepository.save(
            BattleEventRankedEventEntity(
                rankedSeasonId = seasonId,
                eventBrawlStarsId = eventBrawlStarsId,
            ),
        )
    }
}
