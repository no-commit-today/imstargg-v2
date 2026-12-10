package com.imstargg.worker.brawlstars.implement.club

import com.imstargg.client.brawlstars.BrawlStarsClient
import org.springframework.stereotype.Component

/**
 * 공식 API 에서 클럽을 받아 DB 와 맞춘다. 공식 API 의 예외는 그대로 올린다.
 */
@Component
class ClubSyncer(
    private val brawlStarsClient: BrawlStarsClient,
    private val clubUpdater: ClubUpdater,
) {
    fun sync(tag: String) {
        val clubResponse = brawlStarsClient.getClub(tag)
        clubUpdater.update(clubResponse)
    }
}
