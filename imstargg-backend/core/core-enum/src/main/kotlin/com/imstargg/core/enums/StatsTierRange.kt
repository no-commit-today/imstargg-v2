package com.imstargg.core.enums

/**
 * @param ranked 경쟁전 구간인지. 새 구간을 더할 때 빠뜨리지 않도록 생성자 인자로 둔다.
 */
enum class StatsTierRange(
    private val ranked: Boolean,
) {
    TROPHY_1000_PLUS(ranked = false),
    TROPHY_1500_PLUS(ranked = false),
    TROPHY_2000_PLUS(ranked = false),
    TROPHY_2500_PLUS(ranked = false),
    TROPHY_3000_PLUS(ranked = false),
    RANKED_MYTHIC_PLUS(ranked = true),
    RANKED_LEGENDARY_PLUS(ranked = true),
    RANKED_MASTERS_PLUS(ranked = true),
    ;

    fun isRanked(): Boolean = ranked

    companion object {
        /**
         * 전투의 티어 값이 드는 구간을 모두 돌려준다. 가장 낮은 구간은 수집 하한
         * ([CollectionEventModeType.MIN_TROPHY], [CollectionEventModeType.MIN_RANKED_RANK])에서 시작한다.
         */
        fun resolveAll(
            battleType: BattleType,
            tierValue: Int,
        ): List<StatsTierRange> =
            if (battleType == BattleType.SOLO_RANKED) {
                buildList {
                    if (tierValue >= CollectionEventModeType.MIN_RANKED_RANK.value) add(RANKED_MYTHIC_PLUS)
                    if (tierValue >= RankedRank.LEGENDARY_1.value) add(RANKED_LEGENDARY_PLUS)
                    if (tierValue >= RankedRank.MASTERS_1.value) add(RANKED_MASTERS_PLUS)
                }
            } else {
                buildList {
                    if (tierValue >= CollectionEventModeType.MIN_TROPHY) add(TROPHY_1000_PLUS)
                    if (tierValue >= 1500) add(TROPHY_1500_PLUS)
                    if (tierValue >= 2000) add(TROPHY_2000_PLUS)
                    if (tierValue >= 2500) add(TROPHY_2500_PLUS)
                    if (tierValue >= 3000) add(TROPHY_3000_PLUS)
                }
            }
    }
}
