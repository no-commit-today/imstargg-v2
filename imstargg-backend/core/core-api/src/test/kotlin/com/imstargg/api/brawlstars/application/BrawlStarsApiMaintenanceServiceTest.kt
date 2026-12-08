package com.imstargg.api.brawlstars.application

import com.imstargg.CoreApiContextTest
import com.imstargg.infrastructure.db.core.brawlstars.system.BrawlStarsApiMaintenanceEntity
import com.imstargg.infrastructure.db.core.brawlstars.system.repository.BrawlStarsApiMaintenanceJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.ninjasquad.springmockk.MockkBean
import io.mockk.every
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.time.ZoneId

class BrawlStarsApiMaintenanceServiceTest(
    private val sut: BrawlStarsApiMaintenanceService,
    private val cleanUp: CleanUp,
    private val maintenanceJpaRepository: BrawlStarsApiMaintenanceJpaRepository,
) : CoreApiContextTest() {
    @MockkBean
    private lateinit var clock: Clock

    private val now: Instant = Instant.parse("2025-01-17T10:00:00Z")

    @BeforeEach
    fun setUp() {
        cleanUp.all()
        every { clock.instant() } returns now
        every { clock.zone } returns ZoneId.of("Asia/Seoul")
    }

    @Test
    fun `지금이 점검 기간 안이면 true 를 반환한다`() {
        // given
        maintenanceJpaRepository.save(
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
    fun `점검 기간이 지났으면 false 를 반환한다`() {
        // given
        maintenanceJpaRepository.save(
            BrawlStarsApiMaintenanceEntity(
                startTime = now.minus(Duration.ofHours(2)),
                endTime = now.minus(Duration.ofHours(1)),
            ),
        )

        // when
        val result = sut.isUnderMaintenance()

        // then
        assertThat(result).isFalse()
    }
}
