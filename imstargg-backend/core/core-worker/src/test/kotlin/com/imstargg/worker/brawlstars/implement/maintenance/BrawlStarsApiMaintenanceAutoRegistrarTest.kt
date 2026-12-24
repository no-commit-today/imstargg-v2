package com.imstargg.worker.brawlstars.implement.maintenance

import com.imstargg.CoreWorkerContextTest
import com.imstargg.infrastructure.db.core.brawlstars.system.BrawlStarsApiMaintenanceEntity
import com.imstargg.infrastructure.db.core.brawlstars.system.repository.BrawlStarsApiMaintenanceJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.time.ZoneOffset

class BrawlStarsApiMaintenanceAutoRegistrarTest(
    private val maintenanceRepository: BrawlStarsApiMaintenanceJpaRepository,
    private val cleanUp: CleanUp,
) : CoreWorkerContextTest() {
    private val now = Instant.parse("2026-12-24T03:00:00Z")
    private val sut =
        BrawlStarsApiMaintenanceAutoRegistrar(
            brawlStarsApiMaintenanceJpaRepository = maintenanceRepository,
            clock = Clock.fixed(now, ZoneOffset.UTC),
        )

    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `지금부터 10분 동안을 점검으로 등록한다`() {
        // when
        sut.register()

        // then
        val saved = maintenanceRepository.findAll().single()
        assertThat(saved.startTime).isEqualTo(now)
        assertThat(saved.endTime).isEqualTo(now.plus(Duration.ofMinutes(10)))
    }

    @Test
    fun `이미 점검 중이면 등록하지 않는다`() {
        // given
        maintenanceRepository.save(
            BrawlStarsApiMaintenanceEntity(
                startTime = now.minus(Duration.ofMinutes(5)),
                endTime = now.plus(Duration.ofMinutes(5)),
            ),
        )

        // when
        sut.register()

        // then
        assertThat(maintenanceRepository.count()).isEqualTo(1)
    }

    @Test
    fun `등록한 점검이 끝난 뒤 다시 부르면 새로 등록한다`() {
        // given
        maintenanceRepository.save(
            BrawlStarsApiMaintenanceEntity(
                startTime = now.minus(Duration.ofMinutes(11)),
                endTime = now.minus(Duration.ofMinutes(1)),
            ),
        )

        // when
        sut.register()

        // then
        assertThat(maintenanceRepository.count()).isEqualTo(2)
    }
}
