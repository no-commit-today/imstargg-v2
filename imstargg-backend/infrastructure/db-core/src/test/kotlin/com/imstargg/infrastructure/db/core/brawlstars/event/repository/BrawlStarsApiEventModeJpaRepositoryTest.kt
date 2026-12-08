package com.imstargg.infrastructure.db.core.brawlstars.event.repository

import com.imstargg.DbCoreContextTest
import com.imstargg.infrastructure.db.core.brawlstars.event.BrawlStarsApiEventModeEntity
import com.imstargg.infrastructure.db.core.test.CleanUp
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import java.time.Instant

class BrawlStarsApiEventModeJpaRepositoryTest(
    private val repository: BrawlStarsApiEventModeJpaRepository,
    private val cleanUp: CleanUp,
) : DbCoreContextTest() {
    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `이름이 없는 모드도 저장하고 다시 읽는다`() {
        val collectedAt = Instant.parse("2026-12-09T22:30:00Z")
        repository.saveAndFlush(BrawlStarsApiEventModeEntity(brawlStarsId = 1, name = "GEM GRAB", collectedAt = collectedAt))
        repository.saveAndFlush(BrawlStarsApiEventModeEntity(brawlStarsId = 2, name = null, collectedAt = collectedAt))

        val found = repository.findAll().associateBy { it.brawlStarsId }

        assertThat(found).hasSize(2)
        assertThat(found.getValue(1).name).isEqualTo("GEM GRAB")
        assertThat(found.getValue(2).name).isNull()
        assertThat(found.getValue(2).collectedAt).isEqualTo(collectedAt)
    }
}
