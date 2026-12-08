package com.imstargg.admin.brawlstars.application

import com.imstargg.infrastructure.db.core.brawlstars.system.BrawlStarsApiMaintenanceEntity
import com.imstargg.infrastructure.db.core.brawlstars.system.repository.BrawlStarsApiMaintenanceJpaRepository
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import java.time.Instant

@Service
@Transactional(readOnly = true)
class BrawlStarsApiMaintenanceService(
    private val brawlStarsApiMaintenanceJpaRepository: BrawlStarsApiMaintenanceJpaRepository,
) {
    fun findAll(): List<BrawlStarsApiMaintenanceEntity> = brawlStarsApiMaintenanceJpaRepository.findAll()

    @Transactional
    fun register(
        startTime: Instant,
        endTime: Instant,
    ): BrawlStarsApiMaintenanceEntity =
        brawlStarsApiMaintenanceJpaRepository.save(
            BrawlStarsApiMaintenanceEntity(
                startTime = startTime,
                endTime = endTime,
            ),
        )

    @Transactional
    fun delete(id: Long) {
        brawlStarsApiMaintenanceJpaRepository.deleteById(id)
    }
}
