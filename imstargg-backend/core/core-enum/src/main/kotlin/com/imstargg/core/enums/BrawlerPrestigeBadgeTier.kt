package com.imstargg.core.enums

object BrawlerPrestigeBadgeTier {
    private const val GOLD = 3
    private const val MAX_PRESTIGE_LEVEL = 10
    val supported = 0..(GOLD + MAX_PRESTIGE_LEVEL)

    fun forPlayer(
        prestigeLevel: Int,
        trophies: Int,
    ): Int? =
        when (prestigeLevel) {
            0 -> (trophies / 250).coerceIn(0, GOLD)
            in 1..MAX_PRESTIGE_LEVEL -> GOLD + prestigeLevel
            else -> null
        }
}
