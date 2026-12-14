package com.imstargg.worker.brawlstars.implement.collection

import com.imstargg.client.brawlstars.BrawlStarsClient
import com.imstargg.worker.brawlstars.domain.collection.CollectionFullBattle
import com.imstargg.worker.brawlstars.domain.collection.CollectionFullBattleLog
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.stereotype.Component

private val log = KotlinLogging.logger {}

/**
 * 공식 API 의 battlelog 를 받아 전체 수집 전투로 만든다.
 */
@Component
class CollectionFullBattleLogReader(
    private val brawlStarsClient: BrawlStarsClient,
) {
    /**
     * [tag] 의 battlelog 를 받아 [tag] 를 수집자로 전투를 만든다. 공식 API 의 예외(404 포함)는 그대로 올린다.
     * 만들 수 없는 전투([IllegalArgumentException])는 그 전투만 건너뛰고 세며, 예외(메시지에 응답이 실린다)를 warn 로그로 남긴다.
     */
    fun read(tag: String): CollectionFullBattleLog {
        val responses = brawlStarsClient.getPlayerRecentBattles(tag).items
        val battles = mutableListOf<CollectionFullBattle>()
        var unbuildableCount = 0
        responses.forEach { response ->
            try {
                battles += CollectionFullBattleBuilder(tag, response).build()
            } catch (ex: IllegalArgumentException) {
                unbuildableCount++
                log.warn(ex) { "[전체 전투 수집] 만들 수 없는 전투를 건너뛴다 tag=$tag battleTime=${response.battleTime}" }
            }
        }
        return CollectionFullBattleLog(battles = battles, unbuildableCount = unbuildableCount)
    }
}
