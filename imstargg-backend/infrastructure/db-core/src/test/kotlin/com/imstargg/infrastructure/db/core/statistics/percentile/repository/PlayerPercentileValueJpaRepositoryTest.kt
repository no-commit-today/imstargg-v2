package com.imstargg.infrastructure.db.core.statistics.percentile.repository

import com.imstargg.DbCoreContextTest
import com.imstargg.core.enums.CollectionPlayerSnapshotResult
import com.imstargg.infrastructure.db.core.statistics.percentile.PlayerPercentileValueEntity
import com.imstargg.infrastructure.db.core.test.fixture.PlayerPercentileValueEntityFixture.Companion.aPlayerPercentileValueEntity
import jakarta.persistence.EntityManager
import org.assertj.core.api.Assertions.assertThat
import org.hibernate.engine.spi.SessionImplementor
import org.junit.jupiter.api.Test
import java.time.Instant
import java.time.temporal.ChronoUnit

class PlayerPercentileValueJpaRepositoryTest(
    private val sut: PlayerPercentileValueJpaRepository,
    private val entityManager: EntityManager,
) : DbCoreContextTest() {
    private val t = Instant.parse("2026-12-11T00:00:00Z")
    private val later = Instant.parse("2026-12-11T01:00:00Z")

    @Test
    fun `키를 직접 넣은 줄을 저장하고 같은 값으로 읽는다`() {
        // given
        val row = aPlayerPercentileValueEntity().withCollectionPlayerId(77L).withReceivedAt(t).buildRow()
        sut.saveAndFlush(PlayerPercentileValueEntity.from(row))
        entityManager.clear()

        // when
        val result = sut.findById(77L).get()

        // then
        assertThat(result.collectionPlayerId).isEqualTo(77L)
        assertThat(result.isNew()).isFalse()
        assertThat(result.receivedAt).isEqualTo(t)
        assertThat(result.result).isEqualTo(row.result)
        assertThat(result.trophies).isEqualTo(row.trophies)
        assertThat(result.highestTrophies).isEqualTo(row.highestTrophies)
        assertThat(result.expLevel).isEqualTo(row.expLevel)
        assertThat(result.brawlerCount).isEqualTo(row.brawlerCount)
        assertThat(result.victories3vs3).isEqualTo(row.victories3vs3)
        assertThat(result.victoriesSolo).isEqualTo(row.victoriesSolo)
        assertThat(result.victoriesDuo).isEqualTo(row.victoriesDuo)
        assertThat(result.rankedSeasonId).isEqualTo(row.rankedSeasonId)
        assertThat(result.rankedRank).isEqualTo(row.rankedRank)
        assertThat(result.rankedElo).isEqualTo(row.rankedElo)
        assertThat(result.highestSeasonRankedElo).isEqualTo(row.highestSeasonRankedElo)
        assertThat(result.brawlerTrophies).isEqualTo(row.brawlerTrophies)
    }

    @Test
    fun `브롤러 110개의 트로피를 넣고 같은 값으로 읽는다`() {
        // given
        val trophies = (1..110).associate { 16000000L + it to 100 + it }
        sut.saveAndFlush(aPlayerPercentileValueEntity().withBrawlerTrophies(trophies).build())
        entityManager.clear()

        // when
        val result = sut.findById(1L).get()

        // then
        assertThat(result.brawlerTrophies).hasSize(110)
        assertThat(result.brawlerTrophies).isEqualTo(trophies)
    }

    @Test
    fun `가진 채 0 인 브롤러와 갖지 않은 브롤러가 갈린다`() {
        // given
        sut.saveAndFlush(aPlayerPercentileValueEntity().withBrawlerTrophies(mapOf(16000000L to 0)).build())
        entityManager.clear()

        // when
        val result = sut.findById(1L).get().brawlerTrophies!!

        // then
        assertThat(result).containsKey(16000000L)
        assertThat(result[16000000L]).isEqualTo(0)
        assertThat(result).doesNotContainKey(16000001L)
    }

    @Test
    fun `쪽으로 읽은 줄의 트로피 묶음이 저장한 값과 같다`() {
        // given
        val trophies = mapOf(16000000L to 512, 16000001L to 0)
        sut.saveAndFlush(aPlayerPercentileValueEntity().withReceivedAt(t).withBrawlerTrophies(trophies).build())
        entityManager.clear()

        // when
        val result = sut.findAllRowsAfter(receivedAt = t, collectionPlayerId = 0L, limit = 10L)

        // then
        assertThat(result).hasSize(1)
        assertThat(result.single().brawlerTrophies).isEqualTo(trophies)
    }

    @Test
    fun `받은 시각과 ID 순으로 다음 쪽을 준다`() {
        // given
        listOf(7L to t, 3L to t, 5L to t, 2L to later, 1L to later).forEach { (id, at) ->
            sut.save(aPlayerPercentileValueEntity().withCollectionPlayerId(id).withReceivedAt(at).build())
        }
        sut.flush()
        entityManager.clear()

        // when
        val pages = mutableListOf<Pair<Long, Instant>>()
        var cursor = Instant.parse("1970-01-01T00:00:00Z") to 0L
        while (true) {
            val page = sut.findAllRowsAfter(receivedAt = cursor.first, collectionPlayerId = cursor.second, limit = 2L)
            if (page.isEmpty()) break
            page.forEach { pages += it.collectionPlayerId to it.receivedAt }
            cursor = page.last().receivedAt to page.last().collectionPlayerId
        }

        // then
        assertThat(pages).containsExactly(3L to t, 5L to t, 7L to t, 1L to later, 2L to later)
    }

    @Test
    fun `시작 시각과 같고 ID 가 시작 ID 이하인 줄은 주지 않는다`() {
        // given
        listOf(3L, 5L, 7L).forEach {
            sut.save(aPlayerPercentileValueEntity().withCollectionPlayerId(it).withReceivedAt(t).build())
        }
        sut.flush()
        entityManager.clear()

        // when
        val result = sut.findAllRowsAfter(receivedAt = t, collectionPlayerId = 5L, limit = 10L)

        // then
        assertThat(result.map { it.collectionPlayerId }).containsExactly(7L)
    }

    @Test
    fun `시작 시각과 같은 줄도 든다`() {
        // given
        sut.saveAndFlush(aPlayerPercentileValueEntity().withCollectionPlayerId(4L).withReceivedAt(t).build())
        entityManager.clear()

        // when
        val result = sut.findAllRowsAfter(receivedAt = t, collectionPlayerId = 0L, limit = 10L)

        // then
        assertThat(result.map { it.collectionPlayerId }).containsExactly(4L)
    }

    @Test
    fun `쪽으로 읽은 줄은 영속성 컨텍스트에 남지 않는다`() {
        // given
        sut.saveAndFlush(aPlayerPercentileValueEntity().withReceivedAt(t).build())
        entityManager.clear()

        // when
        val result = sut.findAllRowsAfter(receivedAt = t, collectionPlayerId = 0L, limit = 10L)

        // then
        assertThat(result).hasSize(1)
        val persistenceContext = entityManager.unwrap(SessionImplementor::class.java).persistenceContext
        assertThat(persistenceContext.numberOfManagedEntities).isEqualTo(0)
    }

    @Test
    fun `창 안의 줄을 층마다 센다`() {
        // given
        // 시작과 같은 1번과 끝을 넘은 4번은 빠지고, 끝과 같은 3번은 든다
        listOf(
            aPlayerPercentileValueEntity().withCollectionPlayerId(1L).withReceivedAt(t),
            aPlayerPercentileValueEntity()
                .withCollectionPlayerId(2L)
                .withReceivedAt(t.plus(1, ChronoUnit.MICROS))
                .withResult(CollectionPlayerSnapshotResult.NOT_FOUND),
            aPlayerPercentileValueEntity().withCollectionPlayerId(3L).withReceivedAt(later),
            aPlayerPercentileValueEntity().withCollectionPlayerId(4L).withReceivedAt(later.plus(1, ChronoUnit.MICROS)),
        ).forEach { sut.save(it.build()) }
        sut.flush()
        entityManager.clear()

        // when
        val result = sut.countAllByStratum(receivedAfter = t, receivedAtOrBefore = later, stratumSize = 2)

        // then
        assertThat(result).isEqualTo(mapOf(1L to 2L))
    }
}
