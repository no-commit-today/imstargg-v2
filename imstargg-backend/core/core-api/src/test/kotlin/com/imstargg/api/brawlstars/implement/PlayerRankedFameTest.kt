package com.imstargg.api.brawlstars.implement

import com.imstargg.CoreApiContextTest
import com.imstargg.api.brawlstars.domain.BrawlStarsTag
import com.imstargg.api.support.CacheNames
import com.imstargg.api.support.OffsetLimit
import com.imstargg.core.enums.FameTier
import com.imstargg.core.enums.RankedRank
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageEntity
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageType
import com.imstargg.infrastructure.db.core.brawlstars.player.PlayerRankedRankEmbeddable
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.PlayerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.repository.BrawlStarsImageJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.infrastructure.db.core.test.fixture.PlayerEntityFixture.Companion.aPlayerEntity
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.cache.CacheManager

class PlayerRankedFameTest(
    private val playerRepository: PlayerRepository,
    private val playerJpaRepository: PlayerJpaRepository,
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
    fun `명성과 경쟁전 값을 옮기고 등급의 아이콘 주소를 싣는다`() {
        register(BrawlStarsImageType.PLAYER_ICON, 28000402L)
        saveFullPlayer()

        val player = playerRepository.find(BrawlStarsTag("#AAA1"))

        assertThat(player?.fame).isEqualTo(66242)
        assertThat(player?.fameTierName).isEqualTo("SOLAR FAME II")
        assertThat(player?.fameTier).isEqualTo(FameTier.SOLAR)
        assertThat(player?.fameTierLevel).isEqualTo(2)
        assertThat(player?.fameTierImageUrl).isEqualTo(iconUrl(28000402L))
        assertThat(player?.rankedSeasonId).isEqualTo(51)
        assertThat(player?.rankedRank).isEqualTo(RankedRank.MASTERS_2)
        assertThat(player?.rankedElo).isEqualTo(9250)
        assertThat(player?.highestSeasonRankedRank).isEqualTo(RankedRank.MASTERS_3)
        assertThat(player?.highestSeasonRankedElo).isEqualTo(9512)
        assertThat(player?.highestAllTimeRankedRank).isEqualTo(RankedRank.PRO)
        assertThat(player?.highestAllTimeRankedElo).isEqualTo(11979)
    }

    @Test
    fun `랭크 값 0 은 null 이고 브론즈 I 은 그대로다`() {
        playerJpaRepository.save(
            aPlayerEntity()
                .withBrawlStarsTag("#AAA1")
                .withRankedRank(PlayerRankedRankEmbeddable(value = 0, name = ""))
                .withRankedElo(0)
                .withHighestSeasonRankedRank(PlayerRankedRankEmbeddable(value = 1, name = "BRONZE I"))
                .withHighestSeasonRankedElo(0)
                .withHighestAllTimeRankedRank(PlayerRankedRankEmbeddable(value = 23, name = "NEW RANK"))
                .withHighestAllTimeRankedElo(12000)
                .build(),
        )

        val player = playerRepository.find(BrawlStarsTag("#AAA1"))

        assertThat(player?.rankedRank).isNull()
        assertThat(player?.highestSeasonRankedRank).isEqualTo(RankedRank.BRONZE_1)
        assertThat(player?.highestAllTimeRankedRank).isEqualTo(RankedRank.PRO)
    }

    @Test
    fun `그림이 등록되지 않은 등급은 주소가 null 이다`() {
        playerJpaRepository.save(
            aPlayerEntity().withBrawlStarsTag("#AAA1").withFameTierName("SOLAR FAME II").build(),
        )

        val player = playerRepository.find(BrawlStarsTag("#AAA1"))

        assertThat(player?.fameTier).isEqualTo(FameTier.SOLAR)
        assertThat(player?.fameTierLevel).isEqualTo(2)
        assertThat(player?.fameTierImageUrl).isNull()
    }

    @Test
    fun `빈 이름과 모르는 이름은 등급이 null 이고 원문은 그대로다`() {
        playerJpaRepository.save(aPlayerEntity().withBrawlStarsTag("#AAA1").withFameTierName("").build())
        playerJpaRepository.save(
            aPlayerEntity()
                .withBrawlStarsTag("#AAA2")
                .withFameTierName("COSMIC FAME I")
                .withFame(400000)
                .build(),
        )

        val empty = playerRepository.find(BrawlStarsTag("#AAA1"))
        val unknown = playerRepository.find(BrawlStarsTag("#AAA2"))

        assertThat(empty?.fameTier).isNull()
        assertThat(empty?.fameTierLevel).isNull()
        assertThat(empty?.fameTierImageUrl).isNull()
        assertThat(empty?.fameTierName).isEmpty()
        assertThat(unknown?.fameTier).isNull()
        assertThat(unknown?.fameTierLevel).isNull()
        assertThat(unknown?.fameTierImageUrl).isNull()
        assertThat(unknown?.fameTierName).isEqualTo("COSMIC FAME I")
        assertThat(unknown?.fame).isEqualTo(400000)
    }

    @Test
    fun `검색 결과도 같은 값을 싣는다`() {
        register(BrawlStarsImageType.PLAYER_ICON, 28000402L)
        saveFullPlayer()

        val found = playerRepository.searchByName("alpha", OffsetLimit(offset = 0, limit = 10)).content.single()

        assertThat(found.fameTier).isEqualTo(FameTier.SOLAR)
        assertThat(found.rankedRank).isEqualTo(RankedRank.MASTERS_2)
    }

    private fun saveFullPlayer() {
        playerJpaRepository.save(
            aPlayerEntity()
                .withBrawlStarsTag("#AAA1")
                .withName("alpha1")
                .withFame(66242)
                .withFameTierName("SOLAR FAME II")
                .withRankedSeasonId(51)
                .withRankedRank(PlayerRankedRankEmbeddable(value = 20, name = "MASTERS II"))
                .withRankedElo(9250)
                .withHighestSeasonRankedRank(PlayerRankedRankEmbeddable(value = 21, name = "MASTERS III"))
                .withHighestSeasonRankedElo(9512)
                .withHighestAllTimeRankedRank(PlayerRankedRankEmbeddable(value = 22, name = "PRO"))
                .withHighestAllTimeRankedElo(11979)
                .build(),
        )
    }

    private fun clearCache() {
        cacheManager.getCache(CacheNames.BRAWLSTARS_IMAGE)?.clear()
    }

    private fun iconUrl(id: Long) = "http://localhost:4566/imstargg-images-local/player/icon/$id.png"

    private fun register(
        type: BrawlStarsImageType,
        brawlStarsId: Long,
    ) {
        imageJpaRepository.save(
            BrawlStarsImageEntity(
                type = type,
                brawlStarsId = brawlStarsId,
                storedName = BrawlStarsImageEntity.storedName(type = type, brawlStarsId = brawlStarsId, ext = "png"),
            ),
        )
    }
}
