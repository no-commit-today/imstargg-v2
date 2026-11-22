package com.imstargg.core.enums

/**
 * 명성 원문 이름을 푼 결과. [level] 은 1~3 이다.
 */
data class ParsedFameTier(
    val tier: FameTier,
    val level: Int,
)
