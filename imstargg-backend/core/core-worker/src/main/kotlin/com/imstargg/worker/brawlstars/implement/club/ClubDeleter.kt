package com.imstargg.worker.brawlstars.implement.club

import com.imstargg.infrastructure.db.core.brawlstars.player.repository.ClubJpaRepository
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.stereotype.Component
import org.springframework.transaction.annotation.Transactional

private val log = KotlinLogging.logger {}

@Component
class ClubDeleter(
    private val clubRepository: ClubJpaRepository,
) {
    @Transactional
    fun markDeleted(brawlStarsTag: String) {
        val club = clubRepository.findByBrawlStarsTag(brawlStarsTag)
        club?.markDeleted()
        log.info { "[클럽 삭제] tag=$brawlStarsTag" }
    }
}
