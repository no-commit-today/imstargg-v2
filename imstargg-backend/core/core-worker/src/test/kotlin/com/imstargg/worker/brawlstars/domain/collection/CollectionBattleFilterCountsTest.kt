package com.imstargg.worker.brawlstars.domain.collection

import com.imstargg.core.enums.BattleEventModeResultType
import com.imstargg.worker.brawlstars.domain.collection.CollectionBattleFilterCounts.Filtered
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class CollectionBattleFilterCountsTest {
    @Test
    fun `더하면 대상 수와 칸마다의 거른 수를 더한다`() {
        // given
        val left =
            CollectionBattleFilterCounts(
                targetRankBattles = 1,
                targetResultBattles = 2,
                filteredBattles =
                    mapOf(
                        Filtered(BattleEventModeResultType.RANK, CollectionBattleFilterReason.MIN_TROPHY) to 3L,
                        Filtered(null, CollectionBattleFilterReason.MISSING_MODE) to 1L,
                    ),
            )
        val right =
            CollectionBattleFilterCounts(
                targetRankBattles = 4,
                targetResultBattles = 0,
                filteredBattles =
                    mapOf(
                        Filtered(BattleEventModeResultType.RANK, CollectionBattleFilterReason.MIN_TROPHY) to 2L,
                        Filtered(BattleEventModeResultType.RANK, CollectionBattleFilterReason.TEAM_MISMATCH) to 5L,
                    ),
            )

        // when
        val actual = left + right

        // then
        assertThat(actual.targetRankBattles).isEqualTo(5)
        assertThat(actual.targetResultBattles).isEqualTo(2)
        assertThat(actual.filteredBattleCount(BattleEventModeResultType.RANK, CollectionBattleFilterReason.MIN_TROPHY)).isEqualTo(5)
        assertThat(actual.filteredBattleCount(BattleEventModeResultType.RANK, CollectionBattleFilterReason.TEAM_MISMATCH)).isEqualTo(5)
        assertThat(actual.filteredBattleCount(null, CollectionBattleFilterReason.MISSING_MODE)).isEqualTo(1)
        assertThat(actual.filteredBattleCount(BattleEventModeResultType.RESULT, CollectionBattleFilterReason.MIN_TROPHY)).isZero()
    }

    @Test
    fun `대상도 거른 것도 없으면 비어 있다`() {
        assertThat(CollectionBattleFilterCounts.EMPTY.isEmpty).isTrue()
        assertThat(CollectionBattleFilterCounts(targetResultBattles = 1).isEmpty).isFalse()
        assertThat(
            CollectionBattleFilterCounts(
                filteredBattles = mapOf(Filtered(null, CollectionBattleFilterReason.AGE) to 1L),
            ).isEmpty,
        ).isFalse()
    }
}
