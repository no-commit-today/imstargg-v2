package com.imstargg.infrastructure.db.core.brawlstars

enum class BrawlStarsImageType(
    val prestigeBadgeTier: Int? = null,
) {
    BRAWLER_PORTRAIT,
    STARPOWER,
    GADGET,
    GEAR,
    HYPERCHARGE,
    BATTLE_EVENT_MODE_ICON,
    BATTLE_EVENT_MAP,
    BUFFY_GADGET,
    BUFFY_STAR_POWER,
    BUFFY_HYPER_CHARGE,
    PLAYER_ICON,
    CLUB_BADGE,
    BRAWLER_PRESTIGE_BADGE_TIER_0(0),
    BRAWLER_PRESTIGE_BADGE_TIER_1(1),
    BRAWLER_PRESTIGE_BADGE_TIER_2(2),
    BRAWLER_PRESTIGE_BADGE_TIER_3(3),
    BRAWLER_PRESTIGE_BADGE_TIER_4(4),
    BRAWLER_PRESTIGE_BADGE_TIER_5(5),
    BRAWLER_PRESTIGE_BADGE_TIER_6(6),
    BRAWLER_PRESTIGE_BADGE_TIER_7(7),
    BRAWLER_PRESTIGE_BADGE_TIER_8(8),
    BRAWLER_PRESTIGE_BADGE_TIER_9(9),
    BRAWLER_PRESTIGE_BADGE_TIER_10(10),
    BRAWLER_PRESTIGE_BADGE_TIER_11(11),
    BRAWLER_PRESTIGE_BADGE_TIER_12(12),
    BRAWLER_PRESTIGE_BADGE_TIER_13(13),
    ;

    companion object {
        private val prestigeBadgeTypesByTier = entries.mapNotNull { type -> type.prestigeBadgeTier?.let { it to type } }.toMap()
        val prestigeBadgeTypes: Collection<BrawlStarsImageType> = prestigeBadgeTypesByTier.values

        fun forPrestigeBadgeTier(tier: Int): BrawlStarsImageType? = prestigeBadgeTypesByTier[tier]
    }
}
