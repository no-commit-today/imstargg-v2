package com.imstargg.infrastructure.db.core.brawlstars.collection.repository

import com.imstargg.DbCoreContextTest
import com.imstargg.core.enums.CollectionPlayerSnapshotResult
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionPlayerSnapshotBrawler
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionPlayerSnapshotEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionPlayerSnapshotGear
import com.imstargg.infrastructure.db.core.test.fixture.CollectionPlayerSnapshotEntityFixture.Companion.aBrawler
import com.imstargg.infrastructure.db.core.test.fixture.CollectionPlayerSnapshotEntityFixture.Companion.aCollectionPlayerSnapshotEntity
import com.imstargg.infrastructure.db.core.test.fixture.CollectionPlayerSnapshotEntityFixture.Companion.aProfile
import jakarta.persistence.EntityManager
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.springframework.test.context.TestPropertySource
import java.time.Instant

@TestPropertySource(
    properties = [
        "spring.jpa.properties.hibernate.session_factory.statement_inspector=" +
            "com.imstargg.infrastructure.db.core.brawlstars.collection.repository.SelectCapturingStatementInspector",
    ],
)
class CollectionPlayerSnapshotJpaRepositoryTest(
    private val sut: CollectionPlayerSnapshotJpaRepository,
    private val entityManager: EntityManager,
) : DbCoreContextTest() {
    private val firstReceivedAt = Instant.parse("2026-12-11T00:00:00Z")
    private val laterReceivedAt = Instant.parse("2026-12-12T03:04:05Z")

    @Test
    fun `키를 직접 넣은 줄을 저장하고 같은 값으로 읽는다`() {
        // given
        val brawlers = listOf(aBrawler(16000000L), aBrawler(16000001L))
        sut.saveAndFlush(
            aCollectionPlayerSnapshotEntity()
                .withCollectionPlayerId(77L)
                .withReceivedAt(firstReceivedAt)
                .withBrawlers(brawlers)
                .build(),
        )
        entityManager.clear()

        // when
        val result = sut.findById(77L).get()

        // then
        assertThat(result.collectionPlayerId).isEqualTo(77L)
        assertThat(result.result).isEqualTo(CollectionPlayerSnapshotResult.FOUND)
        assertThat(result.receivedAt).isEqualTo(firstReceivedAt)
        assertThat(result.profile).isEqualTo(aProfile())
        assertThat(result.brawlers).isEqualTo(brawlers)
    }

    @Test
    fun `브롤러 110개의 묶음을 넣고 같은 값으로 읽는다`() {
        // given
        val brawlers =
            (1..110).map { index ->
                CollectionPlayerSnapshotBrawler(
                    brawlerBrawlStarsId = 16000000L + index,
                    power = 11,
                    rank = 30,
                    trophies = 800 + index,
                    highestTrophies = 900 + index,
                    prestigeLevel = 2,
                    currentWinStreak = 3,
                    maxWinStreak = 4,
                    skinBrawlStarsId = 29000000L + index,
                    buffyHyperCharge = true,
                    buffyGadget = false,
                    buffyStarPower = true,
                    gadgetBrawlStarsIds = listOf(23000000L + index, 23100000L + index),
                    starPowerBrawlStarsIds = listOf(23200000L + index, 23300000L + index),
                    hyperChargeBrawlStarsIds = listOf(23400000L + index),
                    gears = (1..6).map { CollectionPlayerSnapshotGear(brawlStarsId = 62000000L + it, level = it) },
                )
            }
        sut.saveAndFlush(aCollectionPlayerSnapshotEntity().withBrawlers(brawlers).build())
        entityManager.clear()

        // when
        val result = sut.findById(1L).get()

        // then
        assertThat(result.brawlers).hasSize(110)
        assertThat(result.brawlers).isEqualTo(brawlers)
    }

    @Test
    fun `다시 받으면 같은 줄을 통째로 고친다`() {
        // given
        sut.saveAndFlush(aCollectionPlayerSnapshotEntity().withReceivedAt(firstReceivedAt).build())
        entityManager.clear()
        val newProfile = aProfile().copy(name = "새 이름", trophies = 1)
        val newBrawlers = listOf(aBrawler(16000009L))

        // when
        val loaded = sut.findById(1L).get()
        loaded.updateFound(profile = newProfile, brawlers = newBrawlers, receivedAt = laterReceivedAt)
        sut.saveAndFlush(loaded)
        entityManager.clear()

        // then
        val result = sut.findById(1L).get()
        assertThat(sut.count()).isEqualTo(1)
        assertThat(result.profile).isEqualTo(newProfile)
        assertThat(result.brawlers).isEqualTo(newBrawlers)
        assertThat(result.receivedAt).isEqualTo(laterReceivedAt)
    }

    @Test
    fun `없는 태그로 표시해도 앞서 받은 값이 남는다`() {
        // given
        val original = aCollectionPlayerSnapshotEntity().withReceivedAt(firstReceivedAt).build()
        sut.saveAndFlush(original)
        entityManager.clear()

        // when
        val loaded = sut.findById(1L).get()
        loaded.markNotFound(laterReceivedAt)
        sut.saveAndFlush(loaded)
        entityManager.clear()

        // then
        val result = sut.findById(1L).get()
        assertThat(result.result).isEqualTo(CollectionPlayerSnapshotResult.NOT_FOUND)
        assertThat(result.profile).isEqualTo(aProfile())
        assertThat(result.brawlers).isEqualTo(original.brawlers)
        assertThat(result.receivedAt).isEqualTo(laterReceivedAt)
    }

    @Test
    fun `처음부터 없는 태그는 값 없이 결과와 받은 시각만 든다`() {
        // given
        sut.saveAndFlush(CollectionPlayerSnapshotEntity.notFound(collectionPlayerId = 5L, receivedAt = firstReceivedAt))
        entityManager.clear()

        // when
        val result = sut.findById(5L).get()

        // then
        assertThat(result.result).isEqualTo(CollectionPlayerSnapshotResult.NOT_FOUND)
        assertThat(result.receivedAt).isEqualTo(firstReceivedAt)
        assertThat(result.profile).isNull()
        assertThat(result.brawlers).isNull()
    }

    @Test
    fun `읽어 온 줄은 새 줄이 아니다`() {
        // given
        val entity = aCollectionPlayerSnapshotEntity().build()
        assertThat(entity.isNew()).isTrue()
        sut.saveAndFlush(entity)
        entityManager.clear()

        // when
        val result = sut.findById(1L).get()

        // then
        assertThat(result.isNew()).isFalse()
    }

    @Test
    fun `ID 여럿의 받은 시각을 읽는다`() {
        // given
        sut.saveAll(
            listOf(
                aCollectionPlayerSnapshotEntity().withCollectionPlayerId(1L).withReceivedAt(firstReceivedAt).build(),
                aCollectionPlayerSnapshotEntity().withCollectionPlayerId(3L).withReceivedAt(laterReceivedAt).build(),
            ),
        )
        entityManager.flush()
        entityManager.clear()

        // when
        val result = sut.findAllByCollectionPlayerIdIn(listOf(1L, 2L, 3L))

        // then
        assertThat(result).hasSize(2)
        assertThat(result.associate { it.collectionPlayerId to it.receivedAt })
            .isEqualTo(mapOf(1L to firstReceivedAt, 3L to laterReceivedAt))
    }

    @Test
    fun `받은 시각만 읽을 때 묶음을 읽지 않는다`() {
        // given
        sut.saveAndFlush(aCollectionPlayerSnapshotEntity().build())
        entityManager.clear()
        SelectCapturingStatementInspector.statements.clear()

        // when
        sut.findAllByCollectionPlayerIdIn(listOf(1L))

        // then
        val selects =
            SelectCapturingStatementInspector.statements
                .filter { it.contains("from collection_player_snapshot", ignoreCase = true) }
                .map { it.substringAfterLast("*/") }
        assertThat(selects).hasSize(1)
        assertThat(selects.single()).containsIgnoringCase("received_at")
        assertThat(selects.single()).doesNotContainIgnoringCase("brawlers")
        assertThat(selects.single()).doesNotContainIgnoringCase("name")
    }
}
