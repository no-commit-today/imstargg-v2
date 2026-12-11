package com.imstargg.batch.statistics.implement.percentile

import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionPlayerSnapshotEntity
import com.imstargg.infrastructure.db.core.statistics.percentile.PlayerPercentileValueRow

/**
 * 스냅샷 한 줄을 백분위 값 한 줄로 바꾼다. 값 열은 프로필에서 같은 이름으로 옮기고, 트로피 묶음은 브롤러 묶음에서
 * 브롤러마다 트로피만 뽑는다. 보유 브롤러 수는 브롤러 묶음의 원소 수다.
 *
 * 프로필 · 브롤러 묶음이 없으면(처음부터 없는 태그) 그 열은 null 이다. 없는 태그로 바뀐 스냅샷은 앞서 받은 값을 남기므로
 * 그 값과 결과를 함께 옮긴다. 다시 세기가 결과로 거른다.
 */
object PlayerPercentileValueMapper {
    fun toRow(snapshot: CollectionPlayerSnapshotEntity): PlayerPercentileValueRow {
        val profile = snapshot.profile
        val brawlers = snapshot.brawlers
        return PlayerPercentileValueRow(
            collectionPlayerId = snapshot.collectionPlayerId,
            receivedAt = snapshot.receivedAt,
            result = snapshot.result,
            trophies = profile?.trophies,
            highestTrophies = profile?.highestTrophies,
            expLevel = profile?.expLevel,
            brawlerCount = brawlers?.size,
            victories3vs3 = profile?.victories3vs3,
            victoriesSolo = profile?.victoriesSolo,
            victoriesDuo = profile?.victoriesDuo,
            rankedSeasonId = profile?.rankedSeasonId,
            rankedRank = profile?.rankedRank,
            rankedElo = profile?.rankedElo,
            highestSeasonRankedElo = profile?.highestSeasonRankedElo,
            brawlerTrophies = brawlers?.associate { it.brawlerBrawlStarsId to it.trophies },
        )
    }
}
