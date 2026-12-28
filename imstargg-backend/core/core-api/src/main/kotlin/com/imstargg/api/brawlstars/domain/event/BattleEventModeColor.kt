package com.imstargg.api.brawlstars.domain.event

import com.imstargg.api.brawlstars.domain.BrawlStarsId

/**
 * 모드 색 키. [key] 는 디자인 시스템 ModeLabel 의 `data-mode` 값과 같은 글자여야 한다.
 * 프런트의 `src/domains/event/modeKey.ts` 도 같은 글자를 쓴다. 키를 더하거나 바꾸면 세 곳을 함께 고친다.
 * 같은 모드의 다른 판(5대5 · 2대2 등)은 같은 키를 쓰고, 여기 없는 모드는 색이 없다(null).
 * DB 컬럼 없이 코드에만 둔다. 색 값 자체는 디자인 시스템이 정한다.
 */
enum class BattleEventModeColor(
    val key: String,
    val modeIds: Set<Long>,
) {
    GEM_GRAB("gem-grab", setOf(0, 33, 46, 65)),
    HEIST("heist", setOf(2)),
    BOUNTY("bounty", setOf(3)),
    BRAWL_BALL("brawl-ball", setOf(5, 32, 49)),
    SHOWDOWN("showdown", setOf(6, 9, 38, 67, 72, 78)),
    HOT_ZONE("hot-zone", setOf(17, 51)),
    KNOCKOUT("knockout", setOf(20, 35, 50)),
    BRAWL_HOCKEY("brawl-hockey", setOf(45, 53, 57)),
    CLEAN_OUT("clean-out", setOf(25, 31, 66)),
    ;

    companion object {
        private val keyByModeId: Map<Long, String> =
            entries.flatMap { color -> color.modeIds.map { it to color.key } }.toMap()

        /** 게임 모드 번호(brawlStarsId) → 모드 색 키. 색을 정하지 않은 모드는 null. */
        fun colorKeyOf(modeId: BrawlStarsId): String? = keyByModeId[modeId.value]
    }
}
