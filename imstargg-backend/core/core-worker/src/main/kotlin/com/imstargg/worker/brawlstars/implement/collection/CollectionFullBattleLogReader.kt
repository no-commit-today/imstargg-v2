package com.imstargg.worker.brawlstars.implement.collection

import com.imstargg.client.brawlstars.BrawlStarsClient
import com.imstargg.worker.brawlstars.domain.collection.CollectionFullBattle
import com.imstargg.worker.brawlstars.domain.collection.CollectionFullBattleLog
import org.springframework.stereotype.Component

/**
 * 공식 API 의 battlelog 를 받아 전체 수집 전투로 만든다.
 */
@Component
class CollectionFullBattleLogReader(
    private val brawlStarsClient: BrawlStarsClient,
) {
    /**
     * [tag] 의 battlelog 를 받아 [tag] 를 수집자로 전투를 만든다. 공식 API 의 예외(404 포함)는 그대로 올린다.
     * 만들 수 없는 전투([IllegalArgumentException])는 그 전투만 건너뛰고 센다.
     */
    fun read(tag: String): CollectionFullBattleLog {
        val responses = brawlStarsClient.getPlayerRecentBattles(tag).items
        val battles = mutableListOf<CollectionFullBattle>()
        var unbuildableCount = 0
        responses.forEach { response ->
            try {
                battles += CollectionFullBattleBuilder(tag, response).build()
            } catch (e: IllegalArgumentException) {
                unbuildableCount++
            }
        }
        return CollectionFullBattleLog(battles = battles, unbuildableCount = unbuildableCount)
    }
}
