package com.imstargg.core.application.brawlstars

import com.imstargg.CoreApiContextTest
import com.imstargg.core.config.CacheNames
import com.imstargg.core.domain.brawlstars.BrawlStarsId
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageEntity
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageType
import com.imstargg.infrastructure.db.core.brawlstars.repository.BrawlStarsImageJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.cache.CacheManager

class BrawlStarsImageRepositoryTest(
    private val sut: BrawlStarsImageRepository,
    private val sutWithCache: BrawlStarsImageRepositoryWithCache,
    private val imageJpaRepository: BrawlStarsImageJpaRepository,
    private val cacheManager: CacheManager,
    private val cleanUp: CleanUp,
) : CoreApiContextTest() {
    @BeforeEach
    fun setUp() {
        cleanUp.all()
        clearCache()
    }

    @AfterEach
    fun tearDown() {
        clearCache()
    }

    @Test
    fun `아이콘 표는 PLAYER_ICON 행만 주소로 바꾼다`() {
        // given
        register(BrawlStarsImageType.PLAYER_ICON, 28000001L)
        register(BrawlStarsImageType.CLUB_BADGE, 8000001L)
        register(BrawlStarsImageType.GADGET, 28000001L)

        // when
        val iconImageUrls = sut.findPlayerIconImageUrls()
        val badgeImageUrls = sut.findClubBadgeImageUrls()

        // then
        assertThat(iconImageUrls).containsExactlyEntriesOf(
            mapOf(BrawlStarsId(28000001L) to "http://localhost:4566/imstargg-images-local/player/icon/28000001.png"),
        )
        assertThat(badgeImageUrls).containsExactlyEntriesOf(
            mapOf(BrawlStarsId(8000001L) to "http://localhost:4566/imstargg-images-local/club/badge/8000001.png"),
        )
    }

    @Test
    fun `캐시 래퍼는 표를 다시 읽지 않는다`() {
        // given
        register(BrawlStarsImageType.PLAYER_ICON, 28000001L)
        register(BrawlStarsImageType.CLUB_BADGE, 8000001L)
        val firstIcons = sutWithCache.findPlayerIconImageUrls()
        val firstBadges = sutWithCache.findClubBadgeImageUrls()

        // when
        register(BrawlStarsImageType.PLAYER_ICON, 28000002L)
        register(BrawlStarsImageType.CLUB_BADGE, 8000002L)

        // then
        assertThat(sutWithCache.findPlayerIconImageUrls()).isEqualTo(firstIcons).hasSize(1)
        assertThat(sutWithCache.findClubBadgeImageUrls()).isEqualTo(firstBadges).hasSize(1)

        clearCache()
        assertThat(sutWithCache.findPlayerIconImageUrls()).hasSize(2)
        assertThat(sutWithCache.findClubBadgeImageUrls()).hasSize(2)
    }

    private fun clearCache() {
        cacheManager.getCache(CacheNames.BRAWLSTARS_IMAGE)?.clear()
    }

    private fun register(
        type: BrawlStarsImageType,
        brawlStarsId: Long,
    ) {
        imageJpaRepository.save(
            BrawlStarsImageEntity(
                type = type,
                brawlStarsId = brawlStarsId,
                storedName = BrawlStarsImageEntity.storedName(type, brawlStarsId, "png"),
            ),
        )
    }
}
