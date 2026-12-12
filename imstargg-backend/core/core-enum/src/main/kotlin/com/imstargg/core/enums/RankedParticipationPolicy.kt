package com.imstargg.core.enums

/**
 * 이번 경쟁전 시즌의 참가를 가리는 규칙.
 *
 * 참가가 아닌 것은 "그 계정의 랭크의 시작 점수이면서 시즌 최고와 같다" 이다.
 * 다른 랭크의 시작 점수와는 견주지 않는다.
 */
object RankedParticipationPolicy {
    /**
     * 랭크 번호(RankedRank.value) → 그 랭크의 시작 점수.
     * 잠정이다. 탐침에서 본 19개 값을 랭크 1~19 에 차례로 짝지었다. 스냅샷으로 확인한 뒤 고정한다.
     * 운영 문서 `imstargg-backend/docs/player-percentile.md` 4절의 SQL 이 이 표를 베껴 쓴다. 고치면 함께 고친다.
     */
    val START_ELO_BY_RANK: Map<Int, Int> =
        mapOf(
            1 to 0,
            2 to 250,
            3 to 500,
            4 to 750,
            5 to 1000,
            6 to 1250,
            7 to 1500,
            8 to 2000,
            9 to 2500,
            10 to 3000,
            11 to 3500,
            12 to 4000,
            13 to 4500,
            14 to 5000,
            15 to 5500,
            16 to 6000,
            17 to 6750,
            18 to 7500,
            19 to 8250,
        )

    fun isParticipant(
        rankedSeasonId: Int,
        currentRankedSeasonId: Int,
        rankedRank: Int,
        rankedElo: Int,
        highestSeasonRankedElo: Int,
    ): Boolean {
        if (rankedSeasonId == 0) return false
        if (rankedSeasonId != currentRankedSeasonId) return false
        val startElo = START_ELO_BY_RANK[RankedRank.of(rankedRank).value] ?: return true
        return !(rankedElo == startElo && highestSeasonRankedElo == rankedElo)
    }
}
