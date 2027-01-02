package com.imstargg.infrastructure.db.core.brawlstars.collection.repository

import java.time.LocalDate

interface CollectionFullBattleJpaRepositoryCustom {
    /** 주어진 날짜 가운데 하나에 있고 키도 주어진 것 가운데 하나인 헤더의 키 */
    fun findAllBattleKeys(
        battleDates: Collection<LocalDate>,
        battleKeys: Collection<String>,
    ): Set<String>

    /** 그날 전투에 나온 이벤트를 중복 없이 준다. 종류가 [excludedType] 인 전투는 보지 않고, 종류가 없는 전투는 본다. */
    fun findDistinctEvents(
        battleDate: LocalDate,
        excludedType: String,
    ): List<CollectionFullBattleEvent>
}
