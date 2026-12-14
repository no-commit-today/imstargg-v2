package com.imstargg.infrastructure.db.core.brawlstars.collection.repository

import java.time.LocalDate

interface CollectionFullBattleJpaRepositoryCustom {
    /** 주어진 날짜 가운데 하나에 있고 키도 주어진 것 가운데 하나인 헤더의 키 */
    fun findAllBattleKeys(
        battleDates: Collection<LocalDate>,
        battleKeys: Collection<String>,
    ): Set<String>
}
