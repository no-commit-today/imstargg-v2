package com.imstargg.api.brawlstars.controller.response

import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.api.brawlstars.domain.BrawlStarsTag
import com.imstargg.api.brawlstars.domain.Messages
import com.imstargg.api.brawlstars.domain.battle.BattlePlayer
import com.imstargg.api.brawlstars.domain.battle.BattlePlayerBrawler
import com.imstargg.api.brawlstars.domain.battle.BattlePlayerStats
import com.imstargg.api.brawlstars.domain.brawler.Brawler
import com.imstargg.core.enums.BrawlerRarity
import com.imstargg.core.enums.BrawlerRole
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class BattlePlayerResponseTest {
    @Test
    fun `전투 수치와 밴한 브롤러를 옮긴다`() {
        val response =
            BattlePlayerResponse.of(
                player(
                    stats = BattlePlayerStats(kills = 3, deaths = 2, damageDealt = 25_438),
                    bannedBrawler = brawler(id = 16_000_011L),
                ),
            )

        assertThat(response.stats).isEqualTo(BattlePlayerStatsResponse(kills = 3, deaths = 2, damageDealt = 25_438))
        assertThat(response.bannedBrawler?.id).isEqualTo(16_000_011L)
    }

    @Test
    fun `전투 수치와 밴이 없으면 null 이다`() {
        val response = BattlePlayerResponse.of(player(stats = null, bannedBrawler = null))

        assertThat(response.stats).isNull()
        assertThat(response.bannedBrawler).isNull()
    }

    private fun player(
        stats: BattlePlayerStats?,
        bannedBrawler: Brawler?,
    ) = BattlePlayer(
        tag = BrawlStarsTag("#PLAYER1"),
        name = "Player1",
        rankedRank = null,
        brawler =
            BattlePlayerBrawler(
                brawler = null,
                power = 11,
                trophies = 750,
                trophyChange = null,
            ),
        stats = stats,
        bannedBrawler = bannedBrawler,
    )

    private fun brawler(id: Long) =
        Brawler(
            id = BrawlStarsId(id),
            name = Messages.newDefault("MORTIS"),
            rarity = BrawlerRarity.STARTING_BRAWLER,
            role = BrawlerRole.DAMAGE_DEALER,
            portraitImageUrl = null,
            pinImageUrl = null,
        )
}
