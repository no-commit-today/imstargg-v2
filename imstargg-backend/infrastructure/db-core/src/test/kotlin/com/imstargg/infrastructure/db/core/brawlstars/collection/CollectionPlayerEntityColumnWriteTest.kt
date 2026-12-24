package com.imstargg.infrastructure.db.core.brawlstars.collection

import com.imstargg.DbCoreContextTest
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionPlayerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.SelectCapturingStatementInspector
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.springframework.test.context.TestPropertySource
import org.springframework.transaction.PlatformTransactionManager
import org.springframework.transaction.TransactionDefinition
import org.springframework.transaction.annotation.Propagation
import org.springframework.transaction.annotation.Transactional
import org.springframework.transaction.support.TransactionTemplate

@TestPropertySource(
    properties = [
        "spring.jpa.properties.hibernate.session_factory.statement_inspector=" +
            "com.imstargg.infrastructure.db.core.brawlstars.collection.repository.SelectCapturingStatementInspector",
    ],
)
@Transactional(propagation = Propagation.NOT_SUPPORTED)
class CollectionPlayerEntityColumnWriteTest(
    private val repository: CollectionPlayerJpaRepository,
    transactionManager: PlatformTransactionManager,
) : DbCoreContextTest() {
    private val transactionTemplate =
        TransactionTemplate(transactionManager).apply {
            propagationBehavior = TransactionDefinition.PROPAGATION_REQUIRES_NEW
        }

    @AfterEach
    fun tearDown() {
        repository.deleteAllInBatch()
    }

    @Test
    fun `표시를 켜면 표시와 수정 시각만 쓴다`() {
        // given
        val id = tx { repository.save(CollectionPlayerEntity("#A", statsTarget = false)).id!! }
        SelectCapturingStatementInspector.statements.clear()

        // when
        tx { repository.findById(id).get().markStatsTarget() }

        // then
        assertThat(updatedColumns()).containsExactlyInAnyOrder("statistics_target", "updated_at")
    }

    @Test
    fun `표시를 켜면 수정 시각이 바뀐다`() {
        // given
        val saved = tx { repository.save(CollectionPlayerEntity("#A", statsTarget = false)) }

        // when
        tx { repository.findById(saved.id!!).get().markStatsTarget() }

        // then
        val result = tx { repository.findById(saved.id!!).get() }
        assertThat(result.updatedAt).isAfter(saved.updatedAt)
    }

    private fun <T> tx(block: () -> T): T = transactionTemplate.execute { block() }!!

    private fun updatedColumns(): List<String> {
        val updates =
            SelectCapturingStatementInspector.statements
                .map { it.substringAfterLast("*/").trim() }
                .filter { it.startsWith("update stats_player", ignoreCase = true) }
        assertThat(updates).hasSize(1)
        return updates
            .single()
            .substringAfter(" set ")
            .substringBefore(" where ")
            .split(",")
            .map { it.substringBefore("=").trim().lowercase() }
    }
}
