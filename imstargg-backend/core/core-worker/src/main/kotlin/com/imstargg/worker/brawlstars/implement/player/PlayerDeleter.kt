package com.imstargg.worker.brawlstars.implement.player

import com.imstargg.infrastructure.db.core.brawlstars.player.repository.PlayerJpaRepository
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.stereotype.Component
import org.springframework.transaction.annotation.Transactional

private val log = KotlinLogging.logger {}

@Component
class PlayerDeleter(
    private val playerRepository: PlayerJpaRepository,
) {
    @Transactional
    fun markDeleted(brawlStarsTag: String) {
        val player = playerRepository.findByBrawlStarsTag(brawlStarsTag)
        player?.markDeleted()
        log.info { "[플레이어 삭제] tag=$brawlStarsTag" }
    }
}
