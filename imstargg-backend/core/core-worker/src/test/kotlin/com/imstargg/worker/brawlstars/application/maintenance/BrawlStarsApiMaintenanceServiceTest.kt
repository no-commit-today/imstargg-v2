package com.imstargg.worker.brawlstars.application.maintenance

import com.imstargg.CoreWorkerContextTest
import com.imstargg.infrastructure.db.core.brawlstars.system.BrawlStarsApiMaintenanceEntity
import com.imstargg.infrastructure.db.core.brawlstars.system.repository.BrawlStarsApiMaintenanceJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import java.time.Clock
import java.time.Duration

class BrawlStarsApiMaintenanceServiceTest(
    private val sut: BrawlStarsApiMaintenanceService,
    private val brawlStarsApiMaintenanceRepository: BrawlStarsApiMaintenanceJpaRepository,
    private val clock: Clock,
    private val cleanUp: CleanUp,
) : CoreWorkerContextTest() {
    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `지금이 점검 기간 안이면 true 를 돌려준다`() {
        // given
        val now = clock.instant()
        brawlStarsApiMaintenanceRepository.save(
            BrawlStarsApiMaintenanceEntity(
                startTime = now.minus(Duration.ofHours(1)),
                endTime = now.plus(Duration.ofHours(1)),
            ),
        )

        // when
        val result = sut.isUnderMaintenance()

        // then
        assertThat(result).isTrue()
    }

    @Test
    fun `점검이 없으면 false 를 돌려준다`() {
        // when
        val result = sut.isUnderMaintenance()

        // then
        assertThat(result).isFalse()
    }
}
