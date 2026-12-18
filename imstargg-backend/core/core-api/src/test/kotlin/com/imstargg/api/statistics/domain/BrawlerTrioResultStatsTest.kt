package com.imstargg.api.statistics.domain

import com.imstargg.api.brawlstars.domain.BrawlStarsId
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class BrawlerTrioResultStatsTest {
    @Test
    fun `pairBrawlerIds 는 짝1, 짝2 순이다`() {
        // given
        val counts =
            listOf(
                BrawlerTrioResultCount(
                    brawlerId = BrawlStarsId(10L),
                    pairBrawler1Id = BrawlStarsId(5L),
                    pairBrawler2Id = BrawlStarsId(7L),
                    resultCount = ResultCount(victoryCount = 20, defeatCount = 10, drawCount = 0),
                ),
            )

        // when
        val sut = BrawlerTrioResultStats.create(counts)

        // then
        val item = sut.items.single()
        assertThat(item.pairBrawlerIds).containsExactly(BrawlStarsId(5L), BrawlStarsId(7L))
    }

    @Test
    fun `항목은 X 줄의 브롤러·짝·판 수·함께일 때 승률을 담는다`() {
        // given
        val counts =
            listOf(
                BrawlerTrioResultCount(
                    brawlerId = BrawlStarsId(10L),
                    pairBrawler1Id = BrawlStarsId(20L),
                    pairBrawler2Id = BrawlStarsId(30L),
                    resultCount = ResultCount(victoryCount = 30, defeatCount = 10, drawCount = 0),
                ),
            )

        // when
        val sut = BrawlerTrioResultStats.create(counts)

        // then
        val item = sut.items.single()
        assertThat(item.brawlerId).isEqualTo(BrawlStarsId(10L))
        assertThat(item.pairBrawlerIds).containsExactly(BrawlStarsId(20L), BrawlStarsId(30L))
        assertThat(item.battleCount).isEqualTo(40L)
        assertThat(item.winRate).isEqualTo(0.75)
    }

    @Test
    fun `battleCount 30 미만은 빠진다`() {
        // given
        val counts =
            listOf(
                BrawlerTrioResultCount(
                    brawlerId = BrawlStarsId(10L),
                    pairBrawler1Id = BrawlStarsId(20L),
                    pairBrawler2Id = BrawlStarsId(30L),
                    resultCount = ResultCount(victoryCount = 20, defeatCount = 9, drawCount = 0),
                ),
            )

        // when
        val sut = BrawlerTrioResultStats.create(counts)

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
        brawlerId = BrawlStarsId(1),
        pairBrawler1Id = BrawlStarsId(pair1),
        pairBrawler2Id = BrawlStarsId(pair2),
        resultCount = ResultCount(victoryCount = victory, defeatCount = defeat, drawCount = 0),
    )

    private fun statsOf(vararg counts: BrawlerTrioResultCount) = BrawlerTrioResultStats.create(counts.toList())

    private fun pairIdsOf(vararg counts: BrawlerTrioResultCount): List<List<Long>> =
        statsOf(*counts)
            .items
            .map { item -> item.pairBrawlerIds.map { it.value } }

    @Test
    fun `픽률 분모는 X 줄 합 그대로이고 하한 아래 항목도 들어간다`() {
        // Σn = 40 + 30 + 20 = 90 → X 의 팀 90
        val items =
            statsOf(
                count(pair1 = 2, pair2 = 3, victory = 20, defeat = 20),
                count(pair1 = 2, pair2 = 4, victory = 15, defeat = 15),
                count(pair1 = 3, pair2 = 4, victory = 10, defeat = 10),
            ).items
        assertThat(items.map { item -> item.pairBrawlerIds.map { it.value } to item.pickRate })
            .containsExactlyInAnyOrder(listOf(2L, 3L) to 40.0 / 90, listOf(2L, 4L) to 30.0 / 90)
    }

    @Test
    fun `기준은 X 자기 평균 승률이다`() {
        assertThat(
            pairIdsOf(
                count(pair1 = 2, pair2 = 3, victory = 15, defeat = 15),
                count(pair1 = 2, pair2 = 4, victory = 282, defeat = 318),
                count(pair1 = 3, pair2 = 4, victory = 1200, defeat = 1800),
            ),
        ).containsExactly(listOf(2L, 4L), listOf(2L, 3L), listOf(3L, 4L))
    }

    @Test
    fun `기준 승률은 하한 아래 항목까지 넣어 낸다`() {
        // 하한 아래 100개를 빼고 기준을 내면 (2, 3), (2, 4) 순이다
        val belowMinimum = (100L..199L).map { count(pair1 = it, pair2 = it + 100, victory = 0, defeat = 29) }
        assertThat(
            pairIdsOf(
                count(pair1 = 2, pair2 = 3, victory = 15, defeat = 15),
                count(pair1 = 2, pair2 = 4, victory = 282, defeat = 318),
                *belowMinimum.toTypedArray(),
            ),
        ).containsExactly(listOf(2L, 4L), listOf(2L, 3L))
    }

    @Test
    fun `수축 승률과 전투 수가 같으면 짝1, 짝2 순이다`() {
        assertThat(
            pairIdsOf(
                count(pair1 = 3, pair2 = 4, victory = 20, defeat = 20),
                count(pair1 = 2, pair2 = 5, victory = 20, defeat = 20),
                count(pair1 = 2, pair2 = 4, victory = 20, defeat = 20),
            ),
        ).containsExactly(listOf(2L, 4L), listOf(2L, 5L), listOf(3L, 4L))
    }

    @Test
    fun `수축 승률 내림차순이고 상위 200 개만 남는다`() {
        // 짝 (k + 1, k + 2) 의 승은 k, 패는 201 이다. k 가 클수록 수축 승률이 높다
        val ids = pairIdsOf(*(1L..201L).map { count(pair1 = it + 1, pair2 = it + 2, victory = it, defeat = 201) }.toTypedArray())
        assertThat(ids).hasSize(200)
        assertThat(ids.first()).isEqualTo(listOf(202L, 203L))
        assertThat(ids.last()).isEqualTo(listOf(3L, 4L))
    }

    @Test
    fun `빈 입력은 빈 목록이다`() {
        assertThat(pairIdsOf()).isEmpty()
    }
}
