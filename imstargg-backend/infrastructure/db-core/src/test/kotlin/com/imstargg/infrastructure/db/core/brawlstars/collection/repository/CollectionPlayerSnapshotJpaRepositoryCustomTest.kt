package com.imstargg.infrastructure.db.core.brawlstars.collection.repository

import com.imstargg.DbCoreContextTest
import com.imstargg.core.enums.CollectionPlayerSnapshotResult
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionPlayerSnapshotEntity
import com.imstargg.infrastructure.db.core.test.fixture.CollectionPlayerSnapshotEntityFixture.Companion.aCollectionPlayerSnapshotEntity
import jakarta.persistence.EntityManager
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import java.time.Instant

class CollectionPlayerSnapshotJpaRepositoryCustomTest(
    private val sut: CollectionPlayerSnapshotJpaRepository,
    private val entityManager: EntityManager,
) : DbCoreContextTest() {
    private val t = Instant.parse("2026-12-11T00:00:00Z")
    private val later = Instant.parse("2026-12-11T01:00:00Z")

    private fun save(
        id: Long,
        at: Instant,
    ) = sut.save(aCollectionPlayerSnapshotEntity().withCollectionPlayerId(id).withReceivedAt(at).build())

    @Test
    fun `받은 시각과 ID 순으로 다음 쪽을 준다`() {
        // given
        listOf(7L to t, 3L to t, 5L to t, 2L to later, 1L to later).forEach { (id, at) -> save(id, at) }
        sut.flush()
        entityManager.clear()

        // when
        val collected = mutableListOf<Long>()
        var cursor = Instant.parse("1970-01-01T00:00:00Z") to 0L
        while (true) {
            val page = sut.findAllAfter(receivedAt = cursor.first, collectionPlayerId = cursor.second, limit = 2L)
            if (page.isEmpty()) break
            collected += page.map { it.collectionPlayerId }
            cursor = page.last().receivedAt to page.last().collectionPlayerId
        }

        // then
        assertThat(collected).containsExactly(3L, 5L, 7L, 1L, 2L)
    }

    @Test
    fun `시작 시각과 같고 ID 가 시작 ID 이하인 줄은 주지 않는다`() {
        // given
        listOf(3L, 5L, 7L).forEach { save(it, t) }
        sut.flush()
        entityManager.clear()

        // when
        val result = sut.findAllAfter(receivedAt = t, collectionPlayerId = 5L, limit = 10L)

        // then
        assertThat(result.map { it.collectionPlayerId }).containsExactly(7L)
    }

    @Test
    fun `없는 태그로 표시된 줄도 준다`() {
        // given
        sut.save(CollectionPlayerSnapshotEntity.notFound(collectionPlayerId = 9L, receivedAt = t))
        sut.flush()
        entityManager.clear()

        // when
        val result = sut.findAllAfter(receivedAt = t, collectionPlayerId = 0L, limit = 10L)

        // then
        assertThat(result.map { it.collectionPlayerId }).containsExactly(9L)
        assertThat(result.single().result).isEqualTo(CollectionPlayerSnapshotResult.NOT_FOUND)
    }
}
