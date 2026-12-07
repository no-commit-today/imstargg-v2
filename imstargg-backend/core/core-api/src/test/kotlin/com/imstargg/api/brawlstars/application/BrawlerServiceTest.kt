package com.imstargg.api.brawlstars.application

import com.imstargg.CoreApiContextTest
import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.api.brawlstars.implement.CloudFrontProperties
import com.imstargg.api.support.CacheNames
import com.imstargg.api.support.CoreException
import com.imstargg.api.support.ErrorType
import com.imstargg.core.enums.BrawlerRarity
import com.imstargg.core.enums.BrawlerRole
import com.imstargg.core.enums.GearRarity
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageEntity
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageType
import com.imstargg.infrastructure.db.core.brawlstars.brawler.BrawlerEntity
import com.imstargg.infrastructure.db.core.brawlstars.brawler.BrawlerGearEntity
import com.imstargg.infrastructure.db.core.brawlstars.brawler.GadgetEntity
import com.imstargg.infrastructure.db.core.brawlstars.brawler.GearEntity
import com.imstargg.infrastructure.db.core.brawlstars.brawler.HyperChargeEntity
import com.imstargg.infrastructure.db.core.brawlstars.brawler.StarPowerEntity
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.BrawlerGearJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.BrawlerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.GadgetJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.GearJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.HyperChargeJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.StarPowerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.repository.BrawlStarsImageJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.catchThrowableOfType
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.cache.CacheManager
import java.time.Clock

class BrawlerServiceTest(
    private val sut: BrawlerService,
    private val cleanUp: CleanUp,
    private val brawlerJpaRepository: BrawlerJpaRepository,
    private val gearJpaRepository: GearJpaRepository,
    private val brawlerGearJpaRepository: BrawlerGearJpaRepository,
    private val gadgetJpaRepository: GadgetJpaRepository,
    private val starPowerJpaRepository: StarPowerJpaRepository,
    private val hyperChargeJpaRepository: HyperChargeJpaRepository,
    private val brawlStarsImageJpaRepository: BrawlStarsImageJpaRepository,
    private val cloudFrontProperties: CloudFrontProperties,
    private val cacheManager: CacheManager,
) : CoreApiContextTest() {
    @BeforeEach
    fun setUp() {
        cleanUp.all()
        cacheManager.getCache(CacheNames.BRAWLER)?.clear()
    }

    @Test
    fun `getAll 은 저장된 모든 brawler 를 id 오름차순으로 반환한다`() {
        // given
        brawlerJpaRepository.save(brawler(id = 16_000_002L))
        brawlerJpaRepository.save(brawler(id = 16_000_000L))
        brawlerJpaRepository.save(brawler(id = 16_000_001L))

        // when
        val result = sut.getAll()

        // then
        assertThat(result)
            .extracting<Long> { it.id.value }
            .containsExactly(16_000_000L, 16_000_001L, 16_000_002L)
    }

    @Test
    fun `getAll 은 브롤러마다 초상과 핀 이미지 주소를 따로 싣고 없으면 null 이다`() {
        // given
        brawlerJpaRepository.save(brawler(id = 16_000_000L))
        brawlerJpaRepository.save(brawler(id = 16_000_001L))
        brawlerJpaRepository.save(brawler(id = 16_000_002L))
        saveImage(BrawlStarsImageType.BRAWLER_PORTRAIT, 16_000_000L)
        saveImage(BrawlStarsImageType.BRAWLER_PIN, 16_000_000L)
        saveImage(BrawlStarsImageType.BRAWLER_PORTRAIT, 16_000_001L)
        saveImage(BrawlStarsImageType.BRAWLER_PIN, 16_000_002L)

        // when
        val result = sut.getAll().associateBy { it.id.value }

        // then
        val base = cloudFrontProperties.baseUrl
        assertThat(result.getValue(16_000_000L).portraitImageUrl).isEqualTo("$base/brawler/portrait/16000000.webp")
        assertThat(result.getValue(16_000_000L).pinImageUrl).isEqualTo("$base/brawler/pin/16000000.webp")
        assertThat(result.getValue(16_000_001L).portraitImageUrl).isEqualTo("$base/brawler/portrait/16000001.webp")
        assertThat(result.getValue(16_000_001L).pinImageUrl).isNull()
        assertThat(result.getValue(16_000_002L).portraitImageUrl).isNull()
        assertThat(result.getValue(16_000_002L).pinImageUrl).isEqualTo("$base/brawler/pin/16000002.webp")
    }

    @Test
    fun `get 은 존재하는 id 면 brawler 를 반환하고, 미존재 id 면 NOT_FOUND 예외가 발생한다`() {
        // given
        brawlerJpaRepository.save(brawler(id = 16_000_000L))

        // when
        val found = sut.get(BrawlStarsId(16_000_000L))
        val ex =
            catchThrowableOfType(CoreException::class.java) {
                sut.get(BrawlStarsId(99_999_999L))
            }

        // then
        assertThat(found.id.value).isEqualTo(16_000_000L)
        assertThat(ex.errorType).isEqualTo(ErrorType.NOT_FOUND)
    }

    @Test
    fun `search 는 name 이 blank 면 전체 brawler 를 반환한다`() {
        // given
        brawlerJpaRepository.save(brawler(id = 16_000_000L))
        brawlerJpaRepository.save(brawler(id = 16_000_001L))

        // when
        val result = sut.search("   ")

        // then
        assertThat(result).hasSize(2)
    }

    @Test
    fun `getBrawlerWithItems 는 items 가 없을 때 빈 BrawlerItems 로 채워서 반환한다`() {
        // given
        brawlerJpaRepository.save(brawler(id = 16_000_000L))

        // when
        val result = sut.getBrawlerWithItems(BrawlStarsId(16_000_000L))

        // then
        assertThat(result.brawler.id.value).isEqualTo(16_000_000L)
        assertThat(result.items.gadgets).isEmpty()
        assertThat(result.items.gears).isEmpty()
        assertThat(result.items.starPowers).isEmpty()
        assertThat(result.items.hyperCharge).isNull()
        assertThat(result.items.buffies).isNull()
    }

    @Test
    fun `getBrawlerWithItems 는 soft-delete 된 하위 항목을 제외한다`() {
        // given
        brawlerJpaRepository.save(brawler(id = 16_000_000L))
        gearJpaRepository.save(GearEntity(brawlStarsId = 62_000_000L, rarity = GearRarity.SUPER_RARE))
        gearJpaRepository.save(GearEntity(brawlStarsId = 62_000_005L, rarity = GearRarity.SUPER_RARE))
        brawlerGearJpaRepository.save(BrawlerGearEntity(brawlerBrawlStarsId = 16_000_000L, gearBrawlStarsId = 62_000_000L))
        brawlerGearJpaRepository.save(
            BrawlerGearEntity(brawlerBrawlStarsId = 16_000_000L, gearBrawlStarsId = 62_000_005L).apply { delete(Clock.systemUTC()) },
        )
        gadgetJpaRepository.save(GadgetEntity(brawlStarsId = 23_000_255L, brawlerBrawlStarsId = 16_000_000L))
        gadgetJpaRepository.save(
            GadgetEntity(brawlStarsId = 23_000_256L, brawlerBrawlStarsId = 16_000_000L).apply { delete(Clock.systemUTC()) },
        )

        // when
        val result = sut.getBrawlerWithItems(BrawlStarsId(16_000_000L))

        // then
        assertThat(result.items.gears).extracting<Long> { it.id.value }.containsExactly(62_000_000L)
        assertThat(result.items.gadgets).extracting<Long> { it.id.value }.containsExactly(23_000_255L)
    }

    @Test
    fun `getBrawlerWithItems 는 아이템마다 그 유형의 버피 상태 이미지 주소를 싣고 없으면 null 이다`() {
        // given
        brawlerJpaRepository.save(brawler(id = 16_000_061L))
        gadgetJpaRepository.save(GadgetEntity(brawlStarsId = 23_000_513L, brawlerBrawlStarsId = 16_000_061L))
        gadgetJpaRepository.save(GadgetEntity(brawlStarsId = 23_000_514L, brawlerBrawlStarsId = 16_000_061L))
        starPowerJpaRepository.save(StarPowerEntity(brawlStarsId = 23_000_511L, brawlerBrawlStarsId = 16_000_061L))
        hyperChargeJpaRepository.save(HyperChargeEntity(brawlStarsId = 23_000_919L, brawlerBrawlStarsId = 16_000_061L))
        saveImage(BrawlStarsImageType.GADGET, 23_000_513L)
        saveImage(BrawlStarsImageType.GADGET_BUFFY_STATE, 23_000_513L)
        saveImage(BrawlStarsImageType.GADGET, 23_000_514L)
        saveImage(BrawlStarsImageType.GADGET_BUFFY_STATE, 23_000_511L)
        saveImage(BrawlStarsImageType.STAR_POWER_BUFFY_STATE, 23_000_511L)
        saveImage(BrawlStarsImageType.HYPER_CHARGE_BUFFY_STATE, 23_000_919L)

        // when
        val items = sut.getBrawlerWithItems(BrawlStarsId(16_000_061L)).items

        // then
        val base = cloudFrontProperties.baseUrl
        val gadget513 = items.gadgets.first { it.id.value == 23_000_513L }
        assertThat(gadget513.buffyStateImageUrl).isEqualTo("$base/gadget/buffy/23000513.webp")
        assertThat(gadget513.imageUrl).isEqualTo("$base/gadget/23000513.webp")
        assertThat(items.gadgets.first { it.id.value == 23_000_514L }.buffyStateImageUrl).isNull()
        assertThat(items.starPowers.single().buffyStateImageUrl).isEqualTo("$base/starpower/buffy/23000511.webp")
        assertThat(items.hyperCharge?.buffyStateImageUrl).isEqualTo("$base/hypercharge/buffy/23000919.webp")
    }

    private fun saveImage(
        type: BrawlStarsImageType,
        brawlStarsId: Long,
    ) {
        brawlStarsImageJpaRepository.save(
            BrawlStarsImageEntity(
                type = type,
                brawlStarsId = brawlStarsId,
                storedName = BrawlStarsImageEntity.storedName(type = type, brawlStarsId = brawlStarsId, ext = "webp"),
            ),
        )
    }

    private fun brawler(id: Long) =
        BrawlerEntity(
            brawlStarsId = id,
            rarity = BrawlerRarity.STARTING_BRAWLER,
            role = BrawlerRole.DAMAGE_DEALER,
        )
}
