package com.imstargg.core.domain.statistics

import com.imstargg.core.domain.brawlstars.BrawlStarsId
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class BrawlerTrioResultStatisticsTest {
    @Test
    fun `X 가 brawler3 이면 pairBrawlerIds 는 brawler1, brawler2 순이다`() {
        // given
        val counts =
            listOf(
                BrawlerTrioResultCount(
                    brawler1Id = BrawlStarsId(5L),
                    brawler2Id = BrawlStarsId(7L),
                    brawler3Id = BrawlStarsId(10L),
                    resultCount = ResultCount(victoryCount = 20, defeatCount = 10, drawCount = 0),
                ),
            )

        // when
        val sut =
            BrawlerTrioResultStatistics.create(
                brawlerId = BrawlStarsId(10L),
                totalTeamCount = 100L,
                counts = counts,
            )

        // then
        val item = sut.items.single()
        assertThat(item.brawlerId).isEqualTo(BrawlStarsId(10L))
        assertThat(item.pairBrawlerIds).containsExactly(BrawlStarsId(5L), BrawlStarsId(7L))
    }

    @Test
    fun `픽률 분모는 팀 수 그대로다`() {
        // given - 조합 팀 40 (승30 패10), 전체 100팀. 3인 조합 행 하나가 팀 하나라 ÷3 을 하지 않는다.
        val counts =
            listOf(
                BrawlerTrioResultCount(
                    brawler1Id = BrawlStarsId(10L),
                    brawler2Id = BrawlStarsId(20L),
                    brawler3Id = BrawlStarsId(30L),
                    resultCount = ResultCount(victoryCount = 30, defeatCount = 10, drawCount = 0),
                ),
            )

        // when
        val sut =
            BrawlerTrioResultStatistics.create(
                brawlerId = BrawlStarsId(10L),
                totalTeamCount = 100L,
                counts = counts,
            )

        // then
        val item = sut.items.single()
        assertThat(item.pairBrawlerIds).containsExactly(BrawlStarsId(20L), BrawlStarsId(30L))
        assertThat(item.battleCount).isEqualTo(40L)
        assertThat(item.pickRate).isEqualTo(0.4)
        assertThat(item.winRate).isEqualTo(0.75)
    }

    @Test
    fun `battleCount 30 미만은 빠진다`() {
        // given
        val counts =
            listOf(
                BrawlerTrioResultCount(
                    brawler1Id = BrawlStarsId(10L),
                    brawler2Id = BrawlStarsId(20L),
                    brawler3Id = BrawlStarsId(30L),
                    resultCount = ResultCount(victoryCount = 20, defeatCount = 9, drawCount = 0),
                ),
            )

        // when
        val sut =
            BrawlerTrioResultStatistics.create(
                brawlerId = BrawlStarsId(10L),
                totalTeamCount = 100L,
                counts = counts,
            )

        // then
        assertThat(sut.items).isEmpty()
    }

    // X = 1
    private fun count(
        pair1: Long,
        pair2: Long,
        victory: Long,
        defeat: Long,
    ) = BrawlerTrioResultCount(
        brawler1Id = BrawlStarsId(1),
        brawler2Id = BrawlStarsId(pair1),
        brawler3Id = BrawlStarsId(pair2),
        resultCount = ResultCount(victoryCount = victory, defeatCount = defeat, drawCount = 0),
    )

    private fun pairIdsOf(vararg counts: BrawlerTrioResultCount): List<List<Long>> =
        BrawlerTrioResultStatistics
            .create(brawlerId = BrawlStarsId(1), totalTeamCount = 1000, counts = counts.toList())
            .items
            .map { item -> item.pairBrawlerIds.map { it.value } }

    @Test
    fun `기준은 X 자기 평균 승률이다`() {
        assertThat(pairIdsOf(count(2, 3, 15, 15), count(2, 4, 282, 318), count(3, 4, 1200, 1800)))
            .containsExactly(listOf(2L, 4L), listOf(2L, 3L), listOf(3L, 4L))
    }

    @Test
    fun `수축 승률과 전투 수가 같으면 짝1, 짝2 순이다`() {
        assertThat(pairIdsOf(count(3, 4, 20, 20), count(2, 5, 20, 20), count(2, 4, 20, 20)))
            .containsExactly(listOf(2L, 4L), listOf(2L, 5L), listOf(3L, 4L))
    }
}
