package com.imstargg.core.enums

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class FameTierTest {
    @Test
    fun `8개 등급의 I~III 을 해석한다`() {
        val romans = listOf("I" to 1, "II" to 2, "III" to 3)
        for (tier in FameTier.entries) {
            for ((roman, level) in romans) {
                assertThat(FameTier.parse("${tier.brawlStarsName} FAME $roman"))
                    .isEqualTo(ParsedFameTier(tier, level))
            }
        }
        assertThat(FameTier.parse("STARR FORCE FAME I")).isEqualTo(ParsedFameTier(FameTier.STARR_FORCE, 1))
        assertThat(FameTier.parse("SOLAR FAME II")).isEqualTo(ParsedFameTier(FameTier.SOLAR, 2))
    }

    @Test
    fun `빈 문자열과 모르는 등급과 모양이 다른 이름은 null 이다`() {
        val names =
            listOf(
                "",
                "COSMIC FAME I",
                "SOLAR FAME IV",
                "SOLAR II",
                "SOLAR FAME",
                "solar fame ii",
                " SOLAR FAME II",
                "STARRFORCE FAME I",
                "MARTIAL FAME I",
            )
        for (name in names) {
            assertThat(FameTier.parse(name)).describedAs(name).isNull()
        }
    }

    @Test
    fun `등급마다 명성 플레이어 아이콘 id 를 가진다`() {
        assertThat(FameTier.entries.associate { it to it.iconBrawlStarsId }).isEqualTo(
            mapOf(
                FameTier.GLOBAL to 28000398L,
                FameTier.LUNAR to 28000399L,
                FameTier.MARTIAN to 28000400L,
                FameTier.SATURNIAN to 28000401L,
                FameTier.SOLAR to 28000402L,
                FameTier.METEORIC to 28000403L,
                FameTier.ALIEN to 28000533L,
                FameTier.STARR_FORCE to 28001076L,
            ),
        )
    }
}
