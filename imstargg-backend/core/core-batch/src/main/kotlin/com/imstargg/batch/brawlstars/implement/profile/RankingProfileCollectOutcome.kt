package com.imstargg.batch.brawlstars.implement.profile

/** 대상 하나를 받은 결과. 실패는 예외로 알린다. */
enum class RankingProfileCollectOutcome {
    SAVED,

    /** 받는 사이 다른 쪽(사용자의 갱신)이 먼저 저장했다. */
    ALREADY_SAVED,

    /** 게임에 없는 태그다. */
    NOT_FOUND,
}
