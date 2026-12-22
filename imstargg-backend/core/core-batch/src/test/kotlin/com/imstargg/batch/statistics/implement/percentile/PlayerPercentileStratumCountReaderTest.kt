package com.imstargg.batch.statistics.implement.percentile

import com.imstargg.CoreBatchContextTest
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionPlayerJpaRepository
import com.imstargg.infrastructure.db.core.statistics.percentile.repository.PlayerPercentileValueJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.infrastructure.db.core.test.fixture.CollectionPlayerEntityFixture.Companion.aCollectionPlayerEntity
import com.imstargg.infrastructure.db.core.test.fixture.PlayerPercentileValueEntityFixture.Companion.aPlayerPercentileValueEntity
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import java.time.Instant

class PlayerPercentileStratumCountReaderTest(
    private val sut: PlayerPercentileStratumCountReader,
    private val valueRepository: PlayerPercentileValueJpaRepository,
    private val collectionPlayerRepository: CollectionPlayerJpaRepository,
    private val cleanUp: CleanUp,
) : CoreBatchContextTest() {
    private val baseAt = Instant.parse("2026-12-11T00:00:00Z")

    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `창 안의 표본을 층마다 센다`() {
        // given
        listOf(1L, 499_999L, 500_000L).forEach {
            valueRepository.save(aPlayerPercentileValueEntity().withCollectionPlayerId(it).withReceivedAt(baseAt).build())
        }

        // when
        val result = sut.readSampleCounts(receivedAfter = baseAt.minusSeconds(1), receivedAtOrBefore = baseAt)

        // then
        assertThat(result).isEqualTo(mapOf(0 to 2L, 1 to 1L))
    }

    @Test
    fun `풀을 층마다 센다`() {
        // given
        listOf("#1", "#2", "#3").forEach {
            collectionPlayerRepository.save(aCollectionPlayerEntity().withBrawlStarsTag(it).build())
        }

        // when
        val result = sut.readPoolCounts()

        // then
        assertThat(result).isEqualTo(mapOf(0 to 3L))
    }
}
