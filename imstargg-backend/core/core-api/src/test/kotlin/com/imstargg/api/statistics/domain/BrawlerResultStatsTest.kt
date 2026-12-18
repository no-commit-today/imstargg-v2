package com.imstargg.api.statistics.domain

import com.imstargg.api.brawlstars.domain.BrawlStarsId
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Nested
import org.junit.jupiter.api.Test

class BrawlerResultStatsTest {
    @Nested
    inner class Create {
        @Test
        fun `단일 3v3 이벤트의 픽률은 게임 수 분모로 계산된다`() {
            // given: 3v3 이벤트 100게임 → 600 슬롯, 브롤러 A 가 300 슬롯
            val eventId = BrawlStarsId(1L)
            val brawlerA = BrawlStarsId(10L)
            val brawlerB = BrawlStarsId(11L)
            val rows =
                listOf(
                    BrawlerEventResultCount(
                        eventId = eventId,
                        brawlerId = brawlerA,
                        resultCount = ResultCount(victoryCount = 150, defeatCount = 150, drawCount = 0),
                        starPlayerCount = 30,
                    ),
                    BrawlerEventResultCount(
                        eventId = eventId,
                        brawlerId = brawlerB,
                        resultCount = ResultCount(victoryCount = 150, defeatCount = 150, drawCount = 0),
                        starPlayerCount = 30,
                    ),
                    BrawlerEventResultCount(
                        eventId = eventId,
                        brawlerId = BrawlStarsId(12L),
                        resultCount = ResultCount(victoryCount = 150, defeatCount = 150, drawCount = 0),
                        starPlayerCount = 60,
                    ),
                )

            // when
            val sut = BrawlerResultStats.create(rows, banCounts = emptyList())

            // then: totalBattleCount = 900/6 = 150, 브롤러 A 의 battleCount 는 자신의 슬롯 수
            assertThat(sut.totalBattleCount).isEqualTo(150)
            val itemA = sut.items.first { it.brawlerId == brawlerA }
            assertThat(itemA.pickRate).isEqualTo(2.0)
            assertThat(itemA.battleCount).isEqualTo(300)
        }

        @Test
        fun `여러 이벤트의 슬롯 합을 6 으로 나눈 값이 게임 수다`() {
            // given: 이벤트 A 600 슬롯 + 이벤트 B 300 슬롯
            val eventA = BrawlStarsId(1L)
            val eventB = BrawlStarsId(2L)
            val brawler = BrawlStarsId(10L)
            val rows =
                listOf(
                    BrawlerEventResultCount(
                        eventId = eventA,
                        brawlerId = brawler,
                        resultCount = ResultCount(victoryCount = 300, defeatCount = 300, drawCount = 0),
                        starPlayerCount = 0,
                    ),
                    BrawlerEventResultCount(
                        eventId = eventB,
                        brawlerId = brawler,
                        resultCount = ResultCount(victoryCount = 150, defeatCount = 150, drawCount = 0),
                        starPlayerCount = 0,
                    ),
                )

            // when
            val sut = BrawlerResultStats.create(rows, banCounts = emptyList())

            // then: totalBattleCount = (600 + 300) / 6 = 150
            assertThat(sut.totalBattleCount).isEqualTo(150)
        }

        @Test
        fun `이벤트별로 내림하지 않고 슬롯 합을 합산한 뒤 한 번만 내린다`() {
            // given: 이벤트 A 4 슬롯 + 이벤트 B 5 슬롯 (이벤트별로 내리면 각각 0 게임)
            val brawler = BrawlStarsId(10L)
            val rows =
                listOf(
                    BrawlerEventResultCount(
                        eventId = BrawlStarsId(1L),
                        brawlerId = brawler,
                        resultCount = ResultCount(victoryCount = 2, defeatCount = 2, drawCount = 0),
                        starPlayerCount = 0,
                    ),
                    BrawlerEventResultCount(
                        eventId = BrawlStarsId(2L),
                        brawlerId = brawler,
                        resultCount = ResultCount(victoryCount = 3, defeatCount = 1, drawCount = 1),
                        starPlayerCount = 0,
                    ),
                )

            // when
            val sut = BrawlerResultStats.create(rows, banCounts = emptyList())

            // then: totalBattleCount = (4 + 5) / 6 = 1
            assertThat(sut.totalBattleCount).isEqualTo(1)
        }

        @Test
        fun `티어 있는 항목이 먼저 오고 그 안에서 점수와 전투 수 내림차순이다`() {
            // given: a 57/A, b 46/B(1만 판), c 46/B(9500판), d 65/없음(100판), e 44/없음(199판). 입력 순서는 섞는다
            val event = BrawlStarsId(1L)
            val (a, b, c, d, e) = (10L..14L).map { BrawlStarsId(it) }
            val rows =
                listOf(
                    BrawlerEventResultCount(
                        eventId = event,
                        brawlerId = c,
                        resultCount = ResultCount(victoryCount = 4750, defeatCount = 4750, drawCount = 0),
                        starPlayerCount = 0,
                    ),
                    BrawlerEventResultCount(
                        eventId = event,
                        brawlerId = e,
                        resultCount = ResultCount(victoryCount = 100, defeatCount = 99, drawCount = 0),
                        starPlayerCount = 0,
                    ),
                    BrawlerEventResultCount(
                        eventId = event,
                        brawlerId = a,
                        resultCount = ResultCount(victoryCount = 5600, defeatCount = 4400, drawCount = 0),
                        starPlayerCount = 0,
                    ),
                    BrawlerEventResultCount(
                        eventId = event,
                        brawlerId = d,
                        resultCount = ResultCount(victoryCount = 90, defeatCount = 10, drawCount = 0),
                        starPlayerCount = 0,
                    ),
                    BrawlerEventResultCount(
                        eventId = event,
                        brawlerId = b,
                        resultCount = ResultCount(victoryCount = 5000, defeatCount = 5000, drawCount = 0),
                        starPlayerCount = 0,
                    ),
                )

            // when
            val sut = BrawlerResultStats.create(rows, banCounts = emptyList())

            // then
            assertThat(sut.items.map { it.brawlerId }).containsExactly(a, b, c, d, e)
            assertThat(sut.items.map { it.tierScore }).containsExactly(
                BrawlerTierScore(value = 57, tier = StatsTier.A),
                BrawlerTierScore(value = 46, tier = StatsTier.B),
                BrawlerTierScore(value = 46, tier = StatsTier.B),
                BrawlerTierScore(value = 65, tier = null),
                BrawlerTierScore(value = 44, tier = null),
            )
        }

        @Test
        fun `빈 입력은 totalBattleCount 0`() {
            // given / when
            val sut = BrawlerResultStats.create(emptyList(), banCounts = emptyList())

            // then
            assertThat(sut.totalBattleCount).isEqualTo(0)
            assertThat(sut.items).isEmpty()
        }
    }

    @Nested
    inner class BanRate {
        @Test
        fun `밴 줄이 없으면 모든 항목의 밴률이 null 이다`() {
            val result = BrawlerResultStats.create(rows = rowsOfABC, banCounts = emptyList())

            assertThat(result.items.map { it.banRate }).containsOnlyNulls()
        }

        @Test
        fun `밴만 되고 픽이 없는 브롤러는 항목에 없지만 그 슬롯은 분모에 든다`() {
            // 슬롯 합 3 + 3 + 6 = 12 → 밴 전투 2
            val banCounts =
                listOf(
                    BrawlerBanCount(brawlerId = A, battleCount = 2L, totalCount = 3L),
                    BrawlerBanCount(brawlerId = B, battleCount = 1L, totalCount = 3L),
                    BrawlerBanCount(brawlerId = Z, battleCount = 2L, totalCount = 6L),
                )

            val result = BrawlerResultStats.create(rows = rowsOfABC, banCounts = banCounts)

            // Z 는 없다. C 는 밴된 적이 없어 0.0 이다(null 이 아니다)
            assertThat(result.items.associate { it.brawlerId to it.banRate })
                .isEqualTo(mapOf(A to 1.0, B to 0.5, C to 0.0))
        }

        @Test
        fun `여러 이벤트의 밴 줄은 합친 뒤 한 번 나눈다`() {
            // 이벤트 둘에 나뉜 A 의 줄: 전투 1 + 2, 슬롯 1 + 2. 다른 브롤러 슬롯 15 → 합 18 → 밴 전투 3
            val banCounts =
                listOf(
                    BrawlerBanCount(brawlerId = A, battleCount = 1L, totalCount = 1L),
                    BrawlerBanCount(brawlerId = A, battleCount = 2L, totalCount = 2L),
                    BrawlerBanCount(brawlerId = Z, battleCount = 3L, totalCount = 15L),
                )

            val result = BrawlerResultStats.create(rows = rowsOfABC, banCounts = banCounts)

            assertThat(result.items.single { it.brawlerId == A }.banRate).isEqualTo(1.0)
        }

        @Test
        fun `밴 줄은 정렬과 티어 점수와 픽률을 바꾸지 않는다`() {
            val without = BrawlerResultStats.create(rows = rowsOfABC, banCounts = emptyList())
            // 밴 전투 1판: 두 슬롯이 C, 네 슬롯이 Z 를 밴했다
            val with =
                BrawlerResultStats.create(
                    rows = rowsOfABC,
                    banCounts =
                        listOf(
                            BrawlerBanCount(brawlerId = C, battleCount = 1L, totalCount = 2L),
                            BrawlerBanCount(brawlerId = Z, battleCount = 1L, totalCount = 4L),
                        ),
                )

            assertThat(with.items.single { it.brawlerId == C }.banRate).isEqualTo(1.0)
            assertThat(with.items.map { it.copy(banRate = null) }).isEqualTo(without.items)
            assertThat(with.totalBattleCount).isEqualTo(without.totalBattleCount)
        }

        @Test
        fun `픽 줄이 없으면 밴 줄이 있어도 항목이 없다`() {
            val result =
                BrawlerResultStats.create(
                    rows = emptyList(),
                    banCounts = listOf(BrawlerBanCount(brawlerId = Z, battleCount = 1L, totalCount = 6L)),
                )

            assertThat(result.items).isEmpty()
        }
    }

    companion object {
        private val A = BrawlStarsId(10L)
        private val B = BrawlStarsId(11L)
        private val C = BrawlStarsId(12L)

        /** 픽 줄이 없는 브롤러. 밴 줄에만 나온다. */
        private val Z = BrawlStarsId(99L)

        private val rowsOfABC =
            BrawlStarsId(1L).let { event ->
                listOf(
                    BrawlerEventResultCount(
                        eventId = event,
                        brawlerId = A,
                        resultCount = ResultCount(victoryCount = 60, defeatCount = 40, drawCount = 0),
                        starPlayerCount = 0,
                    ),
                    BrawlerEventResultCount(
                        eventId = event,
                        brawlerId = B,
                        resultCount = ResultCount(victoryCount = 50, defeatCount = 50, drawCount = 0),
                        starPlayerCount = 0,
                    ),
                    BrawlerEventResultCount(
                        eventId = event,
                        brawlerId = C,
                        resultCount = ResultCount(victoryCount = 40, defeatCount = 60, drawCount = 0),
                        starPlayerCount = 0,
                    ),
                )
            }
    }
}
