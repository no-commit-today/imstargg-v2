package com.imstargg.batch.support.querydsl

import com.imstargg.CoreBatchContextTest
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionPlayerEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.QCollectionPlayerEntity.Companion.collectionPlayerEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionPlayerJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import jakarta.persistence.EntityManagerFactory
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test

class KeysetPagesTest(
    private val entityManagerFactory: EntityManagerFactory,
    private val collectionPlayerJpaRepository: CollectionPlayerJpaRepository,
    private val cleanUp: CleanUp,
) : CoreBatchContextTest() {
    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `쪽 크기로 나누어떨어지면 마지막 빈 쪽은 넘기지 않는다`() {
        val ids = saveCollectionPlayers(14)

        val pages = readPages(pageSize = 7)

        assertThat(pages.map { it.size }).containsExactly(7, 7)
        assertThat(pages.flatten()).containsExactlyElementsOf(ids)
    }

    @Test
    fun `나누어떨어지지 않으면 남은 행을 마지막 쪽으로 넘긴다`() {
        val ids = saveCollectionPlayers(25)

        val pages = readPages(pageSize = 7)

        assertThat(pages.map { it.size }).containsExactly(7, 7, 7, 4)
        assertThat(pages.flatten()).containsExactlyElementsOf(ids)
    }

    @Test
    fun `읽을 행이 없으면 한 번도 넘기지 않는다`() {
        val pages = readPages(pageSize = 7)

        assertThat(pages).isEmpty()
    }

    @Test
    fun `afterId 다음부터 idCap 까지만 읽는다`() {
        val ids = saveCollectionPlayers(10)

        val pages = readPages(pageSize = 3, afterId = ids[1], idCap = ids[7])

        assertThat(pages.flatten()).containsExactlyElementsOf(ids.subList(2, 8))
    }

    private fun saveCollectionPlayers(count: Int): List<Long> =
        collectionPlayerJpaRepository
            .saveAll((1..count).map { CollectionPlayerEntity(brawlStarsTag = "#TAG$it", statsTarget = true) })
            .map { it.id!! }
            .sorted()

    private fun readPages(
        pageSize: Long,
        afterId: Long = 0L,
        idCap: Long? = null,
    ): List<List<Long>> {
        val pages = mutableListOf<List<Long>>()
        entityManagerFactory.createEntityManager().use { em ->
            forEachKeysetPage(
                entityManager = em,
                pageSize = pageSize,
                idPath = collectionPlayerEntity.id,
                idOf = { it.id!! },
                afterId = afterId,
                idCap = idCap,
                baseQuery = { it.selectFrom(collectionPlayerEntity) },
            ) { page -> pages.add(page.map { it.id!! }) }
        }
        return pages
    }
}
