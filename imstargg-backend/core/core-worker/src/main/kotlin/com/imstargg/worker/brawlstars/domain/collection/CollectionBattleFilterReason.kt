package com.imstargg.worker.brawlstars.domain.collection

/**
 * 수집 필터가 전투를 거른 이유. 수집 필터는 이 차례대로 판정하고, 전투 하나는 처음 걸린 이유 하나로만 센다.
 */
enum class CollectionBattleFilterReason {
    /** 전투 시각이 7일보다 오래됨. */
    AGE,

    /** 플레이어 한 명이 브롤러 여러 개를 낸 전투(듀얼 펼침). */
    EXPANDED,

    /** 이벤트(이벤트 ID · 모드 ID · 맵) · 모드 · 유형이 없거나, 모르는 유형 코드이거나, 플레이어가 없음. */
    MISSING_EVENT,

    /** 친선전. */
    FRIENDLY,

    /** 한 전투에 같은 브롤러가 둘 이상. */
    DUPLICATE_BRAWLER,

    /** 로비 전원 중 가장 낮은 값이 최소 미만. 경쟁전은 최소 랭크, 그 밖은 최소 트로피와 견준다. */
    MIN_TROPHY,

    /** 수집 모드 목록에 없는 모드. */
    MISSING_MODE,

    /** 팀 구성이 모드의 유형과 맞지 않음. */
    TEAM_MISMATCH,

    /** 순위형인데 순위가, 결과형인데 결과가 없음. */
    MISSING_RESULT,
}
