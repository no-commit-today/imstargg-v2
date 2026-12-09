package com.imstargg.api.brawlstars.domain.event

import com.imstargg.api.brawlstars.domain.BrawlStarsId
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class BattleEventModeColorTest {
    @Test
    fun `모드 색 키는 디자인 시스템의 아홉 개로 고정한다`() {
        assertThat(BattleEventModeColor.entries.map { it.key }).containsExactly(
            "gem-grab",
            "heist",
            "bounty",
            "brawl-ball",
            "showdown",
            "hot-zone",
            "knockout",
            "brawl-hockey",
            "clean-out",
        )
    }

    @Test
    fun `한 모드는 한 키에만 든다`() {
        val modeIds = BattleEventModeColor.entries.flatMap { it.modeIds }

        assertThat(modeIds).hasSize(26).doesNotHaveDuplicates()
    }

    @Test
    fun `스물여섯 모드가 각자의 키를 낸다`() {
        val expected =
            mapOf(
                "gem-grab" to listOf(0L, 33, 46, 65),
                "heist" to listOf(2L),
                "bounty" to listOf(3L),
                "brawl-ball" to listOf(5L, 32, 49),
                "showdown" to listOf(6L, 9, 38, 67, 72, 78),
                "hot-zone" to listOf(17L, 51),
                "knockout" to listOf(20L, 35, 50),
                "brawl-hockey" to listOf(45L, 53, 57),
                "clean-out" to listOf(25L, 31, 66),
            )

        val actual =
            expected.values.flatten().associateWith { BattleEventModeColor.colorKeyOf(BrawlStarsId(it)) }

        assertThat(actual).hasSize(26)
        expected.forEach { (key, modeIds) ->
            modeIds.forEach { assertThat(actual[it]).isEqualTo(key) }
        }
    }

    @Test
    fun `표에 없는 모드는 null 이다`() {
        assertThat(BattleEventModeColor.colorKeyOf(BrawlStarsId(1))).isNull()
        assertThat(BattleEventModeColor.colorKeyOf(BrawlStarsId(999))).isNull()
    }
}
