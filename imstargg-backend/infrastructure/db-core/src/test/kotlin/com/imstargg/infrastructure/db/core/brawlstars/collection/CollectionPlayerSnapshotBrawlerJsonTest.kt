package com.imstargg.infrastructure.db.core.brawlstars.collection

import com.fasterxml.jackson.databind.ObjectMapper
import com.fasterxml.jackson.module.kotlin.readValue
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class CollectionPlayerSnapshotBrawlerJsonTest {
    private val sut = ObjectMapper().findAndRegisterModules()

    @Test
    fun `JSON 으로 적었다 읽으면 같은 값이다`() {
        // given
        val brawlers =
            listOf(
                CollectionPlayerSnapshotBrawler(
                    brawlerBrawlStarsId = 16000000,
                    power = 11,
                    rank = 30,
                    trophies = 800,
                    highestTrophies = 900,
                    prestigeLevel = 2,
                    currentWinStreak = 3,
                    maxWinStreak = 7,
                    skinBrawlStarsId = 29000001,
                    buffyHyperCharge = true,
                    buffyGadget = false,
                    buffyStarPower = true,
                    gadgetBrawlStarsIds = listOf(23000001L, 23000002L),
                    starPowerBrawlStarsIds = listOf(23000003L),
                    hyperChargeBrawlStarsIds = listOf(23000004L),
                    gears = listOf(CollectionPlayerSnapshotGear(62000000, 3), CollectionPlayerSnapshotGear(62000001, 1)),
                ),
                CollectionPlayerSnapshotBrawler(
                    brawlerBrawlStarsId = 16000001,
                    power = 9,
                    rank = 20,
                    trophies = 500,
                    highestTrophies = 600,
                ),
                CollectionPlayerSnapshotBrawler(
                    brawlerBrawlStarsId = 16000002,
                    power = 1,
                    rank = 1,
                    trophies = 0,
                    highestTrophies = 0,
                    gadgetBrawlStarsIds = listOf(23000010L),
                ),
            )

        // when
        val json = sut.writeValueAsString(brawlers)
        val actual: List<CollectionPlayerSnapshotBrawler> = sut.readValue(json)

        // then
        assertThat(actual).isEqualTo(brawlers)
    }

    @Test
    fun `모르는 필드가 있어도 읽는다`() {
        // given
        val json =
            """
            {"brawlerBrawlStarsId":16000000,"power":11,"rank":30,"trophies":800,"highestTrophies":900,"someNewField":1}
            """.trimIndent()

        // when
        val actual: CollectionPlayerSnapshotBrawler = sut.readValue(json)

        // then
        assertThat(actual.brawlerBrawlStarsId).isEqualTo(16000000L)
        assertThat(actual.power).isEqualTo(11)
    }

    @Test
    fun `없는 필드는 기본값으로 읽는다`() {
        // given
        val json = """{"brawlerBrawlStarsId":16000000,"power":11,"rank":30,"trophies":800,"highestTrophies":900}"""

        // when
        val actual: CollectionPlayerSnapshotBrawler = sut.readValue(json)

        // then
        assertThat(actual.prestigeLevel).isEqualTo(0)
        assertThat(actual.currentWinStreak).isEqualTo(0)
        assertThat(actual.maxWinStreak).isEqualTo(0)
        assertThat(actual.skinBrawlStarsId).isNull()
        assertThat(actual.buffyHyperCharge).isFalse()
        assertThat(actual.buffyGadget).isFalse()
        assertThat(actual.buffyStarPower).isFalse()
        assertThat(actual.gadgetBrawlStarsIds).isEmpty()
        assertThat(actual.starPowerBrawlStarsIds).isEmpty()
        assertThat(actual.hyperChargeBrawlStarsIds).isEmpty()
        assertThat(actual.gears).isEmpty()
    }

    @Test
    fun `기어도 모르는 필드를 무시한다`() {
        // given
        val json = """{"brawlStarsId":62000000,"level":3,"someNewField":"x"}"""

        // when
        val actual: CollectionPlayerSnapshotGear = sut.readValue(json)

        // then
        assertThat(actual).isEqualTo(CollectionPlayerSnapshotGear(brawlStarsId = 62000000, level = 3))
    }

    @Test
    fun `키 이름은 필드 이름 그대로다`() {
        // given
        val brawler =
            CollectionPlayerSnapshotBrawler(
                brawlerBrawlStarsId = 16000000,
                power = 11,
                rank = 30,
                trophies = 800,
                highestTrophies = 900,
                gadgetBrawlStarsIds = listOf(23000001L),
                gears = listOf(CollectionPlayerSnapshotGear(62000000, 3)),
            )

        // when
        val actual = sut.readTree(sut.writeValueAsString(brawler))

        // then
        assertThat(actual.has("brawlerBrawlStarsId")).isTrue()
        assertThat(actual.has("gadgetBrawlStarsIds")).isTrue()
        assertThat(actual.has("gears")).isTrue()
        assertThat(actual.get("gears").get(0).has("brawlStarsId")).isTrue()
    }
}
