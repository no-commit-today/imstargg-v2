package com.imstargg.worker.brawlstars.implement.player

import com.imstargg.client.brawlstars.BrawlStarsClient
import com.imstargg.worker.brawlstars.domain.Battle
import com.imstargg.worker.brawlstars.implement.collection.BattleLogReader
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.stereotype.Component
import org.springframework.web.client.HttpClientErrorException

private val log = KotlinLogging.logger {}

/**
 * 공식 API 에서 플레이어를 받아 DB 와 맞춘다. 공식 API 의 예외는 그대로 올린다(battlelog 만 404 인 경우는 뺀다).
 *
 * 트랜잭션을 열지 않는다. 공식 API 호출은 트랜잭션 밖에서 하고, 반영은 [PlayerUpdater] 가 자기 트랜잭션에서 한다.
 */
@Component
class PlayerSyncer(
    private val brawlStarsClient: BrawlStarsClient,
    private val battleLogReader: BattleLogReader,
    private val playerUpdater: PlayerUpdater,
) {
    /**
     * 플레이어 정보와 battlelog 를 모두 받은 뒤에 프로필과 새 전투를 반영하고, 새로 저장한 전투를 돌려준다.
     * battlelog 가 404 밖의 이유로 실패하면 프로필도 반영하지 않는다. 돌아올 때 반영은 커밋돼 있다.
     */
    fun sync(tag: String): List<Battle> {
        val playerResponse = brawlStarsClient.getPlayerInformation(tag)
        val battles = readRecentBattles(tag = tag, playerTag = playerResponse.tag)
        return playerUpdater.update(playerResponse, battles)
    }

    /**
     * 프로필만 반영한다(새로고침).
     */
    fun syncProfile(tag: String) {
        val playerResponse = brawlStarsClient.getPlayerInformation(tag)
        playerUpdater.updatePlayer(playerResponse)
    }

    /**
     * battlelog 만 404 이고 `/players` 는 성공한 계정은 전투 0건으로 본다.
     * `/players` 404 는 여기서 다루지 않고 호출부가 받는다.
     */
    private fun readRecentBattles(
        tag: String,
        playerTag: String,
    ): List<Battle> =
        try {
            battleLogReader.read(tag = tag, playerTag = playerTag)
        } catch (ex: HttpClientErrorException.NotFound) {
            log.info { "[플레이어 갱신] battlelog 없음(404) — 전투 0건으로 완료 tag=$tag" }
            emptyList()
        }
}
