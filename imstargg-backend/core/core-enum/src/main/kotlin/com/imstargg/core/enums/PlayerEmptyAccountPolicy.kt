package com.imstargg.core.enums

/**
 * 만들기만 하고 한 판도 하지 않은 계정(빈 계정)을 가리는 규칙.
 */
object PlayerEmptyAccountPolicy {
    fun isEmpty(
        trophies: Int,
        highestTrophies: Int,
        expLevel: Int,
        brawlerCount: Int,
        victories3vs3: Int,
        victoriesSolo: Int,
        victoriesDuo: Int,
    ): Boolean =
        trophies == 0 &&
            highestTrophies == 0 &&
            expLevel == 1 &&
            brawlerCount == 1 &&
            victories3vs3 == 0 &&
            victoriesSolo == 0 &&
            victoriesDuo == 0
}
