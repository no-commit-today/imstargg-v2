package com.imstargg.worker.brawlstars.implement.maintenance

import com.imstargg.infrastructure.db.core.brawlstars.system.BrawlStarsApiMaintenanceEntity
import com.imstargg.infrastructure.db.core.brawlstars.system.repository.BrawlStarsApiMaintenanceJpaRepository
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.stereotype.Component
import java.time.Clock
import java.time.Duration

private val log = KotlinLogging.logger {}

@Component
class BrawlStarsApiMaintenanceAutoRegistrar(
    private val brawlStarsApiMaintenanceJpaRepository: BrawlStarsApiMaintenanceJpaRepository,
    private val clock: Clock,
) {
    companion object {
        // 503 한 번으로 등록하므로 짧게 둔다. 점검이 이어지면 끝난 뒤의 첫 503 이 다시 등록한다
        private const val DEFAULT_DURATION_MINUTES = 10L
    }

    fun register() {
        val now = clock.instant()
        if (brawlStarsApiMaintenanceJpaRepository.existsByStartTimeLessThanEqualAndEndTimeGreaterThanEqual(now, now)) {
            return
        }
        val endTime = now.plus(Duration.ofMinutes(DEFAULT_DURATION_MINUTES))
        brawlStarsApiMaintenanceJpaRepository.save(
            BrawlStarsApiMaintenanceEntity(
                startTime = now,
                endTime = endTime,
            ),
        )
        log.warn { "[BrawlStars API 점검] 자동 점검 등록 startTime=$now endTime=$endTime" }
    }
}
