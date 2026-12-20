package com.imstargg.infrastructure.db.core.brawlstars

import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.Test

class BrawlStarsImageEntityTest {
    @Test
    fun `플레이어 아이콘의 키는 player icon 아래에 id 와 확장자로 만든다`() {
        val storedName =
            BrawlStarsImageEntity.storedName(
                type = BrawlStarsImageType.PLAYER_ICON,
                brawlStarsId = 28000000L,
                ext = "png",
            )

        assertThat(storedName).isEqualTo("player/icon/28000000.png")
    }

    @Test
    fun `클럽 배지의 키는 club badge 아래에 id 와 확장자로 만든다`() {
        val storedName =
            BrawlStarsImageEntity.storedName(
                type = BrawlStarsImageType.CLUB_BADGE,
                brawlStarsId = 8000000L,
                ext = "png",
            )

        assertThat(storedName).isEqualTo("club/badge/8000000.png")
    }

    @Test
    fun `브롤러 핀의 키는 brawler pin 아래에 브롤러 id 와 확장자로 만든다`() {
        assertThat(
            BrawlStarsImageEntity.storedName(
                type = BrawlStarsImageType.BRAWLER_PIN,
                brawlStarsId = 16000094L,
                ext = "webp",
            ),
        ).isEqualTo("brawler/pin/16000094.webp")
        assertThat(
            BrawlStarsImageEntity.storedName(
                type = BrawlStarsImageType.BRAWLER_PIN,
                brawlStarsId = 16000074L,
                ext = "png",
            ),
        ).isEqualTo("brawler/pin/16000074.png")
    }

    @Test
    fun `기존 유형의 키는 그대로다`() {
        val storedName =
            BrawlStarsImageEntity.storedName(
                type = BrawlStarsImageType.GADGET,
                brawlStarsId = 23000255L,
                ext = "webp",
            )

        assertThat(storedName).isEqualTo("gadget/23000255.webp")
    }

    @Test
    fun `버피 상태 이미지의 키는 아이템 경로 아래 buffy 에 아이템 id 와 확장자로 만든다`() {
        assertThat(
            BrawlStarsImageEntity.storedName(
                type = BrawlStarsImageType.GADGET_BUFFY_STATE,
                brawlStarsId = 23000513L,
                ext = "webp",
            ),
        ).isEqualTo("gadget/buffy/23000513.webp")
        assertThat(
            BrawlStarsImageEntity.storedName(
                type = BrawlStarsImageType.STAR_POWER_BUFFY_STATE,
                brawlStarsId = 23000511L,
                ext = "webp",
            ),
        ).isEqualTo("starpower/buffy/23000511.webp")
        assertThat(
            BrawlStarsImageEntity.storedName(
                type = BrawlStarsImageType.HYPER_CHARGE_BUFFY_STATE,
                brawlStarsId = 23000919L,
                ext = "webp",
            ),
        ).isEqualTo("hypercharge/buffy/23000919.webp")
    }

    @Test
    fun `모든 유형의 저장 키는 유형 이름과 상관없이 정해진 경로다`() {
        // given
        val expected =
            mapOf(
                BrawlStarsImageType.BRAWLER_PORTRAIT to "brawler/portrait/1.webp",
                BrawlStarsImageType.BRAWLER_PIN to "brawler/pin/1.webp",
                BrawlStarsImageType.STAR_POWER to "starpower/1.webp",
                BrawlStarsImageType.GADGET to "gadget/1.webp",
                BrawlStarsImageType.GEAR to "gear/1.webp",
                BrawlStarsImageType.HYPER_CHARGE to "hypercharge/1.webp",
                BrawlStarsImageType.BATTLE_EVENT_MODE_ICON to "event/mode/icon/1.webp",
                BrawlStarsImageType.BATTLE_EVENT_MAP to "event/map/1.webp",
                BrawlStarsImageType.BUFFY_GADGET to "brawler/buffy_gadget/1.webp",
                BrawlStarsImageType.BUFFY_STAR_POWER to "brawler/buffy_starpower/1.webp",
                BrawlStarsImageType.BUFFY_HYPER_CHARGE to "brawler/buffy_hypercharge/1.webp",
                BrawlStarsImageType.GADGET_BUFFY_STATE to "gadget/buffy/1.webp",
                BrawlStarsImageType.STAR_POWER_BUFFY_STATE to "starpower/buffy/1.webp",
                BrawlStarsImageType.HYPER_CHARGE_BUFFY_STATE to "hypercharge/buffy/1.webp",
                BrawlStarsImageType.PLAYER_ICON to "player/icon/1.webp",
                BrawlStarsImageType.CLUB_BADGE to "club/badge/1.webp",
            )

        // when
        val result =
            (BrawlStarsImageType.entries - BrawlStarsImageType.BRAWLER_PRESTIGE_ICON)
                .associateWith { BrawlStarsImageEntity.storedName(type = it, brawlStarsId = 1L, ext = "webp") }

        // then
        assertThat(result).containsExactlyInAnyOrderEntriesOf(expected)
        assertThatThrownBy {
            BrawlStarsImageEntity.storedName(
                type = BrawlStarsImageType.BRAWLER_PRESTIGE_ICON,
                brawlStarsId = 1L,
                ext = "webp",
            )
        }.isInstanceOf(IllegalStateException::class.java)
    }
}
