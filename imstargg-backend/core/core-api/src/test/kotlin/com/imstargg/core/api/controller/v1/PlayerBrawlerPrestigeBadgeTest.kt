package com.imstargg.core.api.controller.v1

import com.imstargg.CoreApiContextTest
import com.imstargg.core.config.CacheNames
import com.imstargg.core.enums.BrawlerRarity
import com.imstargg.core.enums.BrawlerRole
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageEntity
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageType
import com.imstargg.infrastructure.db.core.brawlstars.brawler.BrawlerEntity
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.BrawlerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.PlayerBrawlerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.PlayerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.repository.BrawlStarsImageJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.infrastructure.db.core.test.fixture.PlayerBrawlerEntityFixture.Companion.aPlayerBrawlerEntity
import com.imstargg.infrastructure.db.core.test.fixture.PlayerEntityFixture.Companion.aPlayerEntity
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.cache.CacheManager

class PlayerBrawlerPrestigeBadgeTest(
    private val sut: PlayerController,
    private val players: PlayerJpaRepository,
    private val playerBrawlers: PlayerBrawlerJpaRepository,
    private val brawlers: BrawlerJpaRepository,
    private val images: BrawlStarsImageJpaRepository,
    private val cacheManager: CacheManager,
    private val cleanUp: CleanUp,
) : CoreApiContextTest() {
    @BeforeEach
    fun setUp() {
        cleanUp.all()
        clearCaches()
    }

    @AfterEach
    fun clearCaches() {
        cacheManager.getCache(CacheNames.BRAWLER)?.clear()
        cacheManager.getCache(CacheNames.BRAWLSTARS_IMAGE)?.clear()
    }

    @Test
    fun `보유 브롤러 응답에는 현재 단계에 등록된 배지 주소만 싣는다`() {
        // given
        val player = players.save(aPlayerEntity().withBrawlStarsTag("#ABC").build())

        fun owned(
            id: Long,
            level: Int,
            trophies: Int,
        ) {
            brawlers.save(BrawlerEntity(brawlStarsId = id, rarity = BrawlerRarity.EPIC, role = BrawlerRole.TANK))
            playerBrawlers.save(
                aPlayerBrawlerEntity()
                    .withPlayer(player)
                    .withBrawlerBrawlStarsId(id)
                    .withPrestigeLevel(level)
                    .withTrophies(trophies)
                    .build(),
            )
        }
        owned(id = 16000066L, level = 1, trophies = 1143)
        owned(id = 16000002L, level = 0, trophies = 853)
        owned(id = 16000043L, level = 1, trophies = 1040)
        owned(id = 16000081L, level = 11, trophies = 11029)
        registerBadge(id = 16000066L, tier = 4)
        registerBadge(id = 16000002L, tier = 3)
        registerBadge(id = 16000043L, tier = 5)
        registerBadge(id = 16000081L, tier = 13)

        // when
        val urls =
            sut
                .getPlayerBrawlers("#ABC")
                .body!!
                .content
                .associate { it.brawler!!.id to it.prestigeBadgeImageUrl }

        // then
        val baseUrl = "http://localhost:4566/imstargg-images-local/brawler/prestige"
        assertThat(urls).containsExactlyInAnyOrderEntriesOf(
            mapOf(16000066L to "$baseUrl/16000066/4.png", 16000002L to "$baseUrl/16000002/3.png", 16000043L to null, 16000081L to null),
        )
    }

    private fun registerBadge(
        id: Long,
        tier: Int,
    ) {
        val type = checkNotNull(BrawlStarsImageType.forPrestigeBadgeTier(tier))
        images.save(BrawlStarsImageEntity(type = type, brawlStarsId = id, storedName = "brawler/prestige/$id/$tier.png"))
    }
}
