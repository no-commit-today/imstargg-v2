package com.imstargg.core.enums

enum class StatsTierRange {
    TROPHY_1000_PLUS,
    TROPHY_1500_PLUS,
    TROPHY_2000_PLUS,
    TROPHY_2500_PLUS,
    TROPHY_3000_PLUS,
    RANKED_MYTHIC_PLUS,
    RANKED_LEGENDARY_PLUS,
    RANKED_MASTERS_PLUS,
    ;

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
