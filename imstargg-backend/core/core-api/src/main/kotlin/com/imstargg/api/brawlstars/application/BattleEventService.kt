package com.imstargg.api.brawlstars.application

import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.api.brawlstars.domain.event.BattleEvent
import com.imstargg.api.brawlstars.domain.event.RotationBattleEvent
import com.imstargg.api.brawlstars.implement.BattleEventRepositoryWithCache
import com.imstargg.api.support.CoreException
import com.imstargg.api.support.ErrorType
import com.imstargg.core.enums.RankedSeason
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import java.time.Clock

@Service
@Transactional(readOnly = true)
class BattleEventService(
    private val battleEventRepositoryWithCache: BattleEventRepositoryWithCache,
    private val clock: Clock,
) {
    fun get(id: BrawlStarsId): BattleEvent =
        battleEventRepositoryWithCache.find(id)
            ?: throw CoreException(ErrorType.NOT_FOUND, "id=$id")

    fun getCurrentRotationEvents(): List<RotationBattleEvent> = battleEventRepositoryWithCache.findAllCurrentRotationEvents()

    /**
     * 경쟁전 이벤트는 시즌마다 맵 풀이 달라지므로 시즌 단위로 조회한다.
     */
    fun getRankedEvents(seasonId: Int? = null): List<BattleEvent> {
        val season = resolveRankedSeason(seasonId)
        val ids = battleEventRepositoryWithCache.findAllRankedEventBrawlStarsIds(season.id)
        val eventsById = battleEventRepositoryWithCache.findAllByIds(ids)
        return ids.mapNotNull(eventsById::get)
    }

    private fun resolveRankedSeason(seasonId: Int?): RankedSeason.V2 {
        if (seasonId == null) {
            return RankedSeason.V2.current(clock)
        }
        return RankedSeason.V2.findUntilCurrent(seasonId, clock)
            ?: throw CoreException(ErrorType.INVALID_REQUEST, "seasonId=$seasonId")
    }

    /**
     * 맵 이름 부분 일치(대소문자 무시) 검색. 모든 언어의 이름 메시지를 대상으로 한다.
     *
     * `map_name` 컬럼이 null 인 이벤트는 이름 메시지가 있어도 [BattleEvent.mapName] 이 비어
     * 검색에 노출되지 않는다 — admin 목록의 mapName null 게이팅과 동일한 의도된 규약.
     */
    fun search(name: String): List<BattleEvent> =
        battleEventRepositoryWithCache
            .findAll()
            .filter { it.mapName.containsIgnoreCase(name) }
}
