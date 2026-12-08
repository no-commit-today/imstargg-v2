package com.imstargg.batch.brawlstars.implement.task

import com.imstargg.CoreBatchContextTest
import com.imstargg.client.brawlstars.BrawlStarsClient
import com.imstargg.client.brawlstars.response.AccessoryResponse
import com.imstargg.client.brawlstars.response.BrawlerResponse
import com.imstargg.client.brawlstars.response.GearStatResponse
import com.imstargg.client.brawlstars.response.HyperChargeResponse
import com.imstargg.client.brawlstars.response.ListResponse
import com.imstargg.client.brawlstars.response.StarPowerResponse
import com.imstargg.infrastructure.db.core.brawlstars.brawler.BrawlStarsApiBrawlerEntity
import com.imstargg.infrastructure.db.core.brawlstars.brawler.BrawlStarsApiBrawlerItemEntity
import com.imstargg.infrastructure.db.core.brawlstars.brawler.BrawlStarsApiBrawlerItemType
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.BrawlStarsApiBrawlerItemJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.BrawlStarsApiBrawlerJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import io.mockk.every
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import java.time.Instant

class BrawlerListCollectTaskTest(
    private val sut: BrawlerListCollectTask,
    private val brawlStarsClient: BrawlStarsClient,
    private val brawlerRepository: BrawlStarsApiBrawlerJpaRepository,
    private val itemRepository: BrawlStarsApiBrawlerItemJpaRepository,
    private val cleanUp: CleanUp,
) : CoreBatchContextTest() {
    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `비어 있지 않은 응답이 오면 표를 응답으로 통째로 바꾼다`() {
        // given
        brawlerRepository.save(
            BrawlStarsApiBrawlerEntity(brawlStarsId = 16999999, name = "GONE", collectedAt = Instant.parse("2026-12-01T00:00:00Z")),
        )
        itemRepository.save(
            BrawlStarsApiBrawlerItemEntity(
                brawlerBrawlStarsId = 16999999,
                type = BrawlStarsApiBrawlerItemType.GADGET,
                brawlStarsId = 23999999,
                name = "GONE GADGET",
                collectedAt = Instant.parse("2026-12-01T00:00:00Z"),
            ),
        )
        every { brawlStarsClient.getBrawlers() } returns
            ListResponse(
                items =
                    listOf(
                        brawler(id = 16000000, name = "SHELLY", gearIds = listOf(62000001, 62000002)),
                        brawler(id = 16000001, name = "COLT", gearIds = listOf(62000001)),
                    ),
                paging = null,
            )

        // when
        sut.collect()

        // then
        val brawlers = brawlerRepository.findAll()
        assertThat(brawlers.map { it.brawlStarsId }).containsExactlyInAnyOrder(16000000, 16000001)
        assertThat(brawlers.first { it.brawlStarsId == 16000000L }.name).isEqualTo("SHELLY")
        assertThat(brawlers.map { it.collectedAt }.toSet()).hasSize(1)

        val items = itemRepository.findAll()
        assertThat(items).hasSize(9)
        assertThat(items.filter { it.type == BrawlStarsApiBrawlerItemType.GEAR }.map { it.brawlerBrawlStarsId to it.brawlStarsId })
            .containsExactlyInAnyOrder(16000000L to 62000001L, 16000000L to 62000002L, 16000001L to 62000001L)
        val shellyItems = items.filter { it.brawlerBrawlStarsId == 16000000L }
        assertThat(shellyItems.map { it.type }).containsExactlyInAnyOrder(
            BrawlStarsApiBrawlerItemType.STAR_POWER,
            BrawlStarsApiBrawlerItemType.GADGET,
            BrawlStarsApiBrawlerItemType.HYPER_CHARGE,
            BrawlStarsApiBrawlerItemType.GEAR,
            BrawlStarsApiBrawlerItemType.GEAR,
        )
    }

    @Test
    fun `응답에 같은 항목이 겹쳐 와도 하나만 저장한다`() {
        // given
        every { brawlStarsClient.getBrawlers() } returns
            ListResponse(
                items =
                    listOf(
                        brawler(id = 16000000, name = "SHELLY", gearIds = listOf(62000001, 62000001)),
                        brawler(id = 16000000, name = "SHELLY", gearIds = emptyList()),
                    ),
                paging = null,
            )

        // when
        sut.collect()

        // then
        assertThat(brawlerRepository.findAll()).hasSize(1)
        assertThat(itemRepository.findAll().filter { it.type == BrawlStarsApiBrawlerItemType.GEAR }).hasSize(1)
    }

    @Test
    fun `응답이 비어 있으면 표를 그대로 둔다`() {
        // given
        brawlerRepository.save(
            BrawlStarsApiBrawlerEntity(brawlStarsId = 16000000, name = "SHELLY", collectedAt = Instant.parse("2026-12-01T00:00:00Z")),
        )
        itemRepository.save(
            BrawlStarsApiBrawlerItemEntity(
                brawlerBrawlStarsId = 16000000,
                type = BrawlStarsApiBrawlerItemType.GADGET,
                brawlStarsId = 23000001,
                name = "FAST FORWARD",
                collectedAt = Instant.parse("2026-12-01T00:00:00Z"),
            ),
        )
        every { brawlStarsClient.getBrawlers() } returns ListResponse(items = emptyList(), paging = null)

        // when
        sut.collect()

        // then
        assertThat(brawlerRepository.findAll().map { it.brawlStarsId }).containsExactly(16000000)
        assertThat(itemRepository.findAll().map { it.brawlStarsId }).containsExactly(23000001)
    }

    @Test
    fun `저장이 실패하면 기존 표가 그대로 남는다`() {
        // given
        brawlerRepository.save(
            BrawlStarsApiBrawlerEntity(brawlStarsId = 16000000, name = "SHELLY", collectedAt = Instant.parse("2026-12-01T00:00:00Z")),
        )
        itemRepository.save(
            BrawlStarsApiBrawlerItemEntity(
                brawlerBrawlStarsId = 16000000,
                type = BrawlStarsApiBrawlerItemType.GADGET,
                brawlStarsId = 23000001,
                name = "FAST FORWARD",
                collectedAt = Instant.parse("2026-12-01T00:00:00Z"),
            ),
        )
        every { brawlStarsClient.getBrawlers() } returns
            ListResponse(
                items =
                    listOf(
                        brawler(id = 16000001, name = "COLT", gearIds = emptyList())
                            .copy(gadgets = listOf(AccessoryResponse(id = 23000002, name = "X".repeat(300)))),
                    ),
                paging = null,
            )

        // when & then
        assertThatThrownBy { sut.collect() }.isInstanceOf(Exception::class.java)
        assertThat(brawlerRepository.findAll().map { it.brawlStarsId }).containsExactly(16000000)
        assertThat(itemRepository.findAll().map { it.brawlStarsId }).containsExactly(23000001)
    }

    private fun brawler(
        id: Long,
        name: String,
        gearIds: List<Long>,
    ) = BrawlerResponse(
        id = id,
        name = name,
        starPowers = listOf(StarPowerResponse(id = id + 7000000, name = "$name SP")),
        gadgets = listOf(AccessoryResponse(id = id + 7000001, name = "$name GADGET")),
        hyperCharges = listOf(HyperChargeResponse(id = id + 7000002, name = "$name HC")),
        gears = gearIds.map { GearStatResponse(id = it, name = "GEAR $it", level = 1) },
    )
}
