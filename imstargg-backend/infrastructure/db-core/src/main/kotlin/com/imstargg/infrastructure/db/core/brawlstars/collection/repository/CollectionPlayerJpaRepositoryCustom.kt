package com.imstargg.infrastructure.db.core.brawlstars.collection.repository

interface CollectionPlayerJpaRepositoryCustom {
    /** 층(ID 를 `stratumSize` 로 나눈 몫)마다의 줄 수. 표시와 상태를 가리지 않는다. 줄이 없는 층은 키가 없다. */
    fun countAllByStratum(stratumSize: Long): Map<Long, Long>
}
