package com.imstargg.api.brawlstars.application

import com.imstargg.CoreApiContextTest
import com.imstargg.api.brawlstars.domain.BrawlStarsTag
import com.imstargg.api.support.CacheNames
import com.imstargg.api.support.CoreException
import com.imstargg.api.support.ErrorType
import com.imstargg.api.support.OffsetLimit
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageEntity
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageType
import com.imstargg.infrastructure.db.core.brawlstars.battle.repository.BattleJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.event.BattleEventEntity
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.PlayerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.repository.BrawlStarsImageJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.infrastructure.db.core.test.fixture.BattleEntityFixture.Companion.aBattleEntity
import com.imstargg.infrastructure.db.core.test.fixture.BattleEntityFixture.Companion.defaultBattleEventEmbeddable
import com.imstargg.infrastructure.db.core.test.fixture.PlayerEntityFixture.Companion.aPlayerEntity
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.catchThrowableOfType
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.cache.CacheManager

class BattleServiceTest(
    private val sut: BattleService,
    private val cleanUp: CleanUp,
    private val playerJpaRepository: PlayerJpaRepository,
    private val battleJpaRepository: BattleJpaRepository,
    private val eventJpaRepository: BattleEventJpaRepository,
    private val imageJpaRepository: BrawlStarsImageJpaRepository,
    private val eventService: BattleEventService,
    private val cacheManager: CacheManager,
) : CoreApiContextTest() {
    @BeforeEach
    fun setUp() {
        cleanUp.all()
        cacheManager.getCache(CacheNames.BATTLE_EVENT)?.clear()
    }

    @Test
    fun `존재하지 않는 플레이어 태그면 NOT_FOUND 예외가 발생한다`() {
        // when
        val ex =
            catchThrowableOfType(CoreException::class.java) {
                sut.getBattles(BrawlStarsTag("#NONE"), OffsetLimit(offset = 0, limit = 20))
            }

        // then
        assertThat(ex.errorType).isEqualTo(ErrorType.NOT_FOUND)
    }

    @Test
    fun `이벤트 검색 후 추가된 맵 이미지가 플레이어의 전투 기록에 표시된다`() {
        // given
        val tag = BrawlStarsTag("#LOGMAP")
        val player = playerJpaRepository.save(aPlayerEntity().withBrawlStarsTag(tag.value).build())
        eventService.search("광산")
        val eventId = 15_000_876L
        eventJpaRepository.save(BattleEventEntity(brawlStarsId = eventId, mode = null, mapName = "Hard Rock Mine"))
        imageJpaRepository.save(
            BrawlStarsImageEntity(
                type = BrawlStarsImageType.BATTLE_EVENT_MAP,
                brawlStarsId = eventId,
                storedName = "event/map/hard-rock-mine.webp",
            ),
        )
        battleJpaRepository.save(
            aBattleEntity().withPlayer(player).withEvent(defaultBattleEventEmbeddable().copy(brawlStarsId = eventId)).build(),
        )

        // when
        val result = sut.getBattles(tag, OffsetLimit(offset = 0, limit = 20))

        // then
        val battle = result.content.single()
        assertThat(battle.event?.mapImageUrl).isEqualTo("http://localhost:4566/imstargg-images-local/event/map/hard-rock-mine.webp")
    }

    @Test
    fun `존재하는 플레이어이고 전투가 없으면 빈 Slice 가 반환된다`() {
        // given
        val tag = BrawlStarsTag("#BSTOK")
        playerJpaRepository.save(aPlayerEntity().withBrawlStarsTag(tag.value).build())

        // when
        val result = sut.getBattles(tag, OffsetLimit(offset = 0, limit = 20))

        // then
        assertThat(result.content).isEmpty()
        assertThat(result.hasNext).isFalse()
    }
}
