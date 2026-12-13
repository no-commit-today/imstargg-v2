package com.imstargg.infrastructure.db.core.statistics.percentile.repository

import com.imstargg.DbCoreContextTest
import com.imstargg.infrastructure.db.core.statistics.percentile.PlayerPercentileRankedSeasonEntity
import jakarta.persistence.EntityManager
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import java.time.Instant

class PlayerPercentileRankedSeasonJpaRepositoryTest(
    private val sut: PlayerPercentileRankedSeasonJpaRepository,
    private val entityManager: EntityManager,
) : DbCoreContextTest() {
    @Test
    fun `처음 보인 때가 없는 시즌을 저장하고 읽는다`() {
        // given
        sut.saveAndFlush(PlayerPercentileRankedSeasonEntity(rankedSeasonId = 7, firstSeenAt = null))
        sut.saveAndFlush(
            PlayerPercentileRankedSeasonEntity(
                rankedSeasonId = 8,
                firstSeenAt = Instant.parse("2026-12-12T00:00:00Z"),
            ),
        )
        entityManager.clear()

        // when
        val first = sut.findById(7).get()
        val second = sut.findById(8).get()

        // then
        assertThat(first.firstSeenAt).isNull()
        assertThat(second.firstSeenAt).isEqualTo(Instant.parse("2026-12-12T00:00:00Z"))
        assertThat(sut.findAll()).hasSize(2)
    }
}
