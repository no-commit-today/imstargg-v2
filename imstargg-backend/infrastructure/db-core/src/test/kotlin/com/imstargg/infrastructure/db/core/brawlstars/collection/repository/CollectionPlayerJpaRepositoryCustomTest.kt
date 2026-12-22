package com.imstargg.infrastructure.db.core.brawlstars.collection.repository

import com.imstargg.DbCoreContextTest
import com.imstargg.core.enums.CollectionPlayerStatus
import com.imstargg.infrastructure.db.core.test.fixture.CollectionPlayerEntityFixture.Companion.aCollectionPlayerEntity
import jakarta.persistence.EntityManager
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class CollectionPlayerJpaRepositoryCustomTest(
    private val sut: CollectionPlayerJpaRepository,
    private val entityManager: EntityManager,
) : DbCoreContextTest() {
    @Test
    fun `표시와 상태를 가리지 않고 층마다 센다`() {
        // given
        val entities =
            listOf(
                aCollectionPlayerEntity().withBrawlStarsTag("#1").withStatsTarget(true).build(),
                aCollectionPlayerEntity().withBrawlStarsTag("#2").withStatsTarget(true).build(),
                aCollectionPlayerEntity().withBrawlStarsTag("#3").withStatsTarget(true).build(),
                aCollectionPlayerEntity().withBrawlStarsTag("#4").withStatsTarget(false).build(),
                aCollectionPlayerEntity()
                    .withBrawlStarsTag("#5")
                    .withStatsTarget(false)
                    .withStatus(CollectionPlayerStatus.BATTLE_LOG_UNAVAILABLE)
                    .build(),
            )
        val ids = sut.saveAllAndFlush(entities).map { it.id!! }
        entityManager.clear()

        // when
        val result = sut.countAllByStratum(stratumSize = 2)

        // then
        assertThat(result.values.sum()).isEqualTo(5)
        assertThat(result).isEqualTo(ids.groupingBy { it / 2 }.eachCount().mapValues { it.value.toLong() })
    }
}
