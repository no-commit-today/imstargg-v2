package com.imstargg.infrastructure.db.core.statistics.percentile.repository

import com.imstargg.DbCoreContextTest
import com.imstargg.infrastructure.db.core.statistics.percentile.PlayerPercentileCheckpointEntity
import jakarta.persistence.EntityManager
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.Test
import org.springframework.orm.ObjectOptimisticLockingFailureException
import java.time.Instant

class PlayerPercentileCheckpointJpaRepositoryTest(
    private val sut: PlayerPercentileCheckpointJpaRepository,
    private val entityManager: EntityManager,
) : DbCoreContextTest() {
    private val t = Instant.parse("2026-12-11T00:00:00Z")

    @Test
    fun `지점이 그대로여도 올릴 때마다 줄이 바뀐다`() {
        // given
        sut.saveAndFlush(PlayerPercentileCheckpointEntity())
        entityManager.clear()

        // when
        repeat(2) {
            val loaded = sut.findById(PlayerPercentileCheckpointEntity.SINGLETON_ID).get()
            loaded.advance(t)
            sut.saveAndFlush(loaded)
            entityManager.clear()
        }

        // then
        val result = sut.findById(PlayerPercentileCheckpointEntity.SINGLETON_ID).get()
        assertThat(result.syncedReceivedAt).isEqualTo(t)
        assertThat(result.runCount).isEqualTo(2)
        assertThat(result.version).isEqualTo(2)
    }

    @Test
    fun `같은 버전을 둘이 올리면 뒤의 것이 실패한다`() {
        // given
        sut.saveAndFlush(PlayerPercentileCheckpointEntity())
        entityManager.clear()
        val first = sut.findById(PlayerPercentileCheckpointEntity.SINGLETON_ID).get()
        entityManager.clear()
        val second = sut.findById(PlayerPercentileCheckpointEntity.SINGLETON_ID).get()
        entityManager.clear()
        first.advance(t)
        sut.saveAndFlush(first)
        second.advance(t)

        // when, then
        assertThatThrownBy { sut.saveAndFlush(second) }
            .isInstanceOf(ObjectOptimisticLockingFailureException::class.java)
    }
}
