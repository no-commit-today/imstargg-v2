package com.imstargg.worker.brawlstars.implement.collection

import com.imstargg.client.brawlstars.BrawlStarsClient
import com.imstargg.worker.brawlstars.domain.Battle
import com.imstargg.worker.brawlstars.implement.BattleBuilder
import org.springframework.stereotype.Component

/**
 * 공식 API 의 battlelog 를 받아 전투로 만든다. 전투 축적과 플레이어 동기화가 쓴다.
 */
@Component
class BattleLogReader(
    private val brawlStarsClient: BrawlStarsClient,
) {
    /**
     * [tag] 의 battlelog 를 받아 [playerTag] 를 기준으로 전투를 만든다. 공식 API 의 예외(404 포함)는 그대로 올린다.
     *
     * [playerTag] 는 순위 전투에서 그 플레이어가 든 팀을 찾는 데 쓰고 전투의 주인 태그가 된다. 플레이어 동기화는
     * 지금까지처럼 `/players` 응답의 태그를 넘긴다.
     */
    fun read(
        tag: String,
        playerTag: String = tag,
    ): List<Battle> = brawlStarsClient.getPlayerRecentBattles(tag).items.map { BattleBuilder(playerTag, it).build() }
}
