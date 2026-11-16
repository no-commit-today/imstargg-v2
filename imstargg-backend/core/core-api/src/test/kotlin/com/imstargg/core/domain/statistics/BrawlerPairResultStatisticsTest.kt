package com.imstargg.core.domain.statistics

import com.imstargg.core.domain.brawlstars.BrawlStarsId
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class BrawlerPairResultStatisticsTest {
    @Test
    fun `항목은 X 줄의 브롤러·짝·판 수·함께일 때 승률을 담는다`() {
        // given
        val counts =
            listOf(
                BrawlerPairResultCount(
                    brawlerId = BrawlStarsId(10L),
                    pairBrawlerId = BrawlStarsId(20L),
                    resultCount = ResultCount(victoryCount = 30, defeatCount = 10, drawCount = 0),
                ),
            )

        // when
        val sut = BrawlerPairResultStatistics.create(counts)

        // then
        val item = sut.items.single()
        assertThat(item.brawlerId).isEqualTo(BrawlStarsId(10L))
        assertThat(item.pairBrawlerId).isEqualTo(BrawlStarsId(20L))
        assertThat(item.battleCount).isEqualTo(40L)
        assertThat(item.winRate).isEqualTo(0.75)
    }

    @Test
    fun `battleCount 30 미만은 빠진다`() {
        // given
        val counts =
            listOf(
                BrawlerPairResultCount(
                    brawlerId = BrawlStarsId(10L),
                    pairBrawlerId = BrawlStarsId(20L),
                    resultCount = ResultCount(victoryCount = 20, defeatCount = 9, drawCount = 0),
                ),
            )

        // when
        val sut = BrawlerPairResultStatistics.create(counts)

        // then
        assertThat(sut.items).isEmpty()
    }

    // X = 1
    private fun count(
        pairId: Long,
        victory: Long,
        defeat: Long,
    ) = BrawlerPairResultCount(
        brawlerId = BrawlStarsId(1),
        pairBrawlerId = BrawlStarsId(pairId),
        resultCount = ResultCount(victoryCount = victory, defeatCount = defeat, drawCount = 0),
    )

    private fun statisticsOf(vararg counts: BrawlerPairResultCount) = BrawlerPairResultStatistics.create(counts.toList())

    private fun pairIdsOf(vararg counts: BrawlerPairResultCount): List<Long> =
        statisticsOf(*counts)
            .items
            .map { it.pairBrawlerId.value }

    @Test
    fun `픽률 분모는 X 줄 합 ÷ 2 이고 하한 아래 항목도 들어간다`() {
        // Σn = 40 + 30 + 20 = 90 → X 의 팀 45
        val items = statisticsOf(count(2, 20, 20), count(3, 15, 15), count(4, 10, 10)).items
        assertThat(items.map { it.pairBrawlerId.value to it.pickRate })
            .containsExactlyInAnyOrder(2L to 40.0 / 45, 3L to 30.0 / 45)
    }

    @Test
    fun `기준은 X 자기 평균 승률이다`() {
        // 기준을 50% 로 두면 2, 3, 4 순이다
        assertThat(pairIdsOf(count(2, 15, 15), count(3, 282, 318), count(4, 1200, 1800))).containsExactly(3L, 2L, 4L)
    }

    @Test
    fun `기준 승률은 하한 아래 항목까지 넣어 낸다`() {
        // 하한 아래 100개를 빼고 기준을 내면 2, 3 순이다
        val belowMinimum = (100L..199L).map { count(it, 0, 29) }
        assertThat(pairIdsOf(count(2, 15, 15), count(3, 282, 318), *belowMinimum.toTypedArray()))
            .containsExactly(3L, 2L)
    }

    @Test
    fun `수축 승률이 같으면 전투 수 내림차순, 그다음 짝 id 오름차순이다`() {
        assertThat(pairIdsOf(count(4, 50, 50), count(3, 20, 20), count(2, 20, 20))).containsExactly(4L, 2L, 3L)
    }

    @Test
    fun `수축 승률 내림차순이고 상위 200 개만 남는다`() {
        // 짝 k + 1 의 승은 k, 패는 201 이다. k 가 클수록 수축 승률이 높다
        val ids = pairIdsOf(*(1L..201L).map { count(it + 1, it, 201) }.toTypedArray())
        assertThat(ids).hasSize(200)
        assertThat(ids.first()).isEqualTo(202L)
        assertThat(ids.last()).isEqualTo(3L)
    }

    @Test
    fun `빈 입력은 빈 목록이다`() {
        assertThat(pairIdsOf()).isEmpty()
    }
}
