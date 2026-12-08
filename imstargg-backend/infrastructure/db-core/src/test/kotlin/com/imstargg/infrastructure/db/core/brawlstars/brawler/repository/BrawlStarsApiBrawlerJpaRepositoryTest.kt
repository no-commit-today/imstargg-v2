package com.imstargg.infrastructure.db.core.brawlstars.brawler.repository

import com.imstargg.DbCoreContextTest
import com.imstargg.infrastructure.db.core.brawlstars.brawler.BrawlStarsApiBrawlerEntity
import com.imstargg.infrastructure.db.core.brawlstars.brawler.BrawlStarsApiBrawlerItemEntity
import com.imstargg.infrastructure.db.core.brawlstars.brawler.BrawlStarsApiBrawlerItemType
import com.imstargg.infrastructure.db.core.test.CleanUp
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import java.time.Instant

class BrawlStarsApiBrawlerJpaRepositoryTest(
    private val brawlerRepository: BrawlStarsApiBrawlerJpaRepository,
    private val itemRepository: BrawlStarsApiBrawlerItemJpaRepository,
    private val cleanUp: CleanUp,
) : DbCoreContextTest() {
    private val collectedAt = Instant.parse("2026-12-09T22:30:00Z")

    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `브롤러를 저장하고 다시 읽는다`() {
        brawlerRepository.saveAndFlush(
            BrawlStarsApiBrawlerEntity(brawlStarsId = 16000000, name = "SHELLY", collectedAt = collectedAt),
        )

        val found = brawlerRepository.findAll()

        assertThat(found).hasSize(1)
        assertThat(found[0].id).isNotNull()
        assertThat(found[0].brawlStarsId).isEqualTo(16000000)
        assertThat(found[0].name).isEqualTo("SHELLY")
        assertThat(found[0].collectedAt).isEqualTo(collectedAt)
    }

    @Test
    fun `같은 기어 id 를 여러 브롤러가 함께 쓸 수 있다`() {
        itemRepository.saveAndFlush(item(brawlerId = 16000000, type = BrawlStarsApiBrawlerItemType.GEAR, id = 62000001))
        itemRepository.saveAndFlush(item(brawlerId = 16000001, type = BrawlStarsApiBrawlerItemType.GEAR, id = 62000001))
        itemRepository.saveAndFlush(item(brawlerId = 16000000, type = BrawlStarsApiBrawlerItemType.GADGET, id = 23000001))

        val found = itemRepository.findAll()

        assertThat(found).hasSize(3)
        assertThat(found.map { it.type }).containsExactlyInAnyOrder(
            BrawlStarsApiBrawlerItemType.GEAR,
            BrawlStarsApiBrawlerItemType.GEAR,
            BrawlStarsApiBrawlerItemType.GADGET,
        )
    }

    private fun item(
        brawlerId: Long,
        type: BrawlStarsApiBrawlerItemType,
        id: Long,
    ) = BrawlStarsApiBrawlerItemEntity(
        brawlerBrawlStarsId = brawlerId,
        type = type,
        brawlStarsId = id,
        name = "ITEM $id",
        collectedAt = collectedAt,
    )
}
