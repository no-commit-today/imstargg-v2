package com.imstargg.core.enums

/**
 * 명성 등급.
 *
 * 해석 기준은 공식 API 문자열(`{등급} FAME {I|II|III}`)이고 게임 데이터 키 철자와 다르다.
 */
enum class FameTier(
    val brawlStarsName: String,
    val iconBrawlStarsId: Long,
) {
    GLOBAL("GLOBAL", 28000398L),
    LUNAR("LUNAR", 28000399L),
    MARTIAN("MARTIAN", 28000400L),
    SATURNIAN("SATURNIAN", 28000401L),
    SOLAR("SOLAR", 28000402L),
    METEORIC("METEORIC", 28000403L),
    ALIEN("ALIEN", 28000533L),
    STARR_FORCE("STARR FORCE", 28001076L),
    ;

    companion object {
        private val FAME_TIER_NAME_PATTERN = Regex("^(.+) FAME (I|II|III)$")
        private val LEVELS = mapOf("I" to 1, "II" to 2, "III" to 3)

        /**
         * 명성 원문 이름을 등급과 레벨로 푼다. 모르는 등급이나 모양이 다른 이름은 `null` 이다.
         */
        fun parse(fameTierName: String): ParsedFameTier? {
            val match = FAME_TIER_NAME_PATTERN.matchEntire(fameTierName) ?: return null
            val tier = entries.find { it.brawlStarsName == match.groupValues[1] } ?: return null
            val level = LEVELS[match.groupValues[2]] ?: return null
            return ParsedFameTier(tier, level)
        }
    }
}
