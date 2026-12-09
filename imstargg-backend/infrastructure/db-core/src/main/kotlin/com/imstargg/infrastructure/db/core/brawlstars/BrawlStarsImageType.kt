package com.imstargg.infrastructure.db.core.brawlstars

import com.imstargg.core.enums.BuffyType

enum class BrawlStarsImageType {
    BRAWLER_PORTRAIT,
    BRAWLER_PIN,

    /**
     * 등록은 2026-11-24(8ce06f1e)에 멈췄다(관리자 업로드는 400, [BrawlStarsImageEntity.storedName] 은 예외).
     * 운영 DB 에 이 유형의 기존 행이 남아 있어, `@Enumerated(STRING)` 으로 읽으려고 값을 둔다.
     * 지울 조건: `brawlstars_image` 에 `type = 'BRAWLER_PRESTIGE_ICON'` 행이 0 이 된 뒤(그 행과 저장소 파일을 지우기로 정한 뒤),
     * 이 값과 관리자 업로드 거절·`storedName` 분기·그 테스트를 함께 지운다.
     */
    BRAWLER_PRESTIGE_ICON,

    STAR_POWER,
    GADGET,
    GEAR,
    HYPER_CHARGE,
    BATTLE_EVENT_MODE_ICON,
    BATTLE_EVENT_MAP,
    BUFFY_GADGET,
    BUFFY_STAR_POWER,
    BUFFY_HYPER_CHARGE,
    GADGET_BUFFY_STATE,
    STAR_POWER_BUFFY_STATE,
    HYPER_CHARGE_BUFFY_STATE,
    PLAYER_ICON,
    CLUB_BADGE,
    ;

    companion object {
        fun ofBuffy(type: BuffyType): BrawlStarsImageType =
            when (type) {
                BuffyType.GADGET -> BUFFY_GADGET
                BuffyType.STAR_POWER -> BUFFY_STAR_POWER
                BuffyType.HYPER_CHARGE -> BUFFY_HYPER_CHARGE
            }
    }
}
