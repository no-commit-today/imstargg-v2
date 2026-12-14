package com.imstargg.infrastructure.db.core.brawlstars.collection

import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.catchThrowableOfType
import org.junit.jupiter.api.Test
import java.time.LocalDate

class CollectionFullBattleTeamPlayerRowTest {
    private val stats =
        CollectionBattleTeamPlayerStatsEmbeddable(
            kills = 3,
            deaths = 4,
            damageDealt = 5,
            healing = 6,
            damageTaken = 8,
        )

    @Test
    fun `순번 0 줄에는 수치와 밴을 둘 수 있다`() {
        // when
        val row = aRow(brawlerIdx = 0, stats = stats, bannedBrawlerBrawlStarsId = 16000002L, bannedBrawlerName = "banned")

        // then
        assertThat(row.stats).isEqualTo(stats)
        assertThat(row.bannedBrawlerBrawlStarsId).isEqualTo(16000002L)
    }

    @Test
    fun `순번 1 이상에 수치나 밴을 두면 만들 수 없다`() {
        listOf<() -> Unit>(
            { aRow(brawlerIdx = 1, stats = stats) },
            { aRow(brawlerIdx = 1, bannedBrawlerBrawlStarsId = 16000002L) },
            { aRow(brawlerIdx = 2, bannedBrawlerBrawlStarsId = 16000002L, bannedBrawlerName = "banned") },
        ).forEach { create ->
            // when
            val thrown = catchThrowableOfType(IllegalArgumentException::class.java) { create() }

            // then
            assertThat(thrown).hasMessageContaining("플레이어 값은 순번 0 줄에만 둔다")
        }
    }

    @Test
    fun `순번이 음수면 만들 수 없다`() {
        // when
        val thrown = catchThrowableOfType(IllegalArgumentException::class.java) { aRow(brawlerIdx = -1) }

        // then
        assertThat(thrown).isNotNull()
    }

    @Test
    fun `번호 없이 밴 이름만 두면 만들 수 없다`() {
        // when
        val thrown = catchThrowableOfType(IllegalArgumentException::class.java) { aRow(brawlerIdx = 0, bannedBrawlerName = "banned") }

        // then
        assertThat(thrown).hasMessageContaining("번호 없는 밴 이름은 없다")
    }

    private fun aRow(
        brawlerIdx: Int,
        stats: CollectionBattleTeamPlayerStatsEmbeddable? = null,
        bannedBrawlerBrawlStarsId: Long? = null,
        bannedBrawlerName: String? = null,
    ) = CollectionFullBattleTeamPlayerRow(
        battleDate = LocalDate.of(2026, 12, 13),
        battleId = 1L,
        teamIdx = 0,
        playerIdx = 0,
        brawlerIdx = brawlerIdx,
        brawlStarsTag = "#AAA1",
        name = "alpha1",
        brawlerBrawlStarsId = 16000001L,
        brawlerName = "alphaBrawler",
        brawlerPower = 11,
        brawlerTrophies = 701,
        brawlerTrophyChange = null,
        stats = stats,
        bannedBrawlerBrawlStarsId = bannedBrawlerBrawlStarsId,
        bannedBrawlerName = bannedBrawlerName,
    )
}
