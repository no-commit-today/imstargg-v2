package com.imstargg.core.domain.statistics

import com.imstargg.core.domain.brawlstars.BrawlStarsId
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class BrawlerPairResultStatisticsTest {
    @Test
    fun `X 가 brawler2 이면 pairBrawlerId 는 brawler1 이다`() {
        // given
        val counts =
            listOf(
                BrawlerPairResultCount(
                    brawler1Id = BrawlStarsId(5L),
                    brawler2Id = BrawlStarsId(10L),
                    resultCount = ResultCount(victoryCount = 20, defeatCount = 10, drawCount = 0),
                ),
            )

        // when
        val sut =
            BrawlerPairResultStatistics.create(
                brawlerId = BrawlStarsId(10L),
                totalTeamCount = 100L,
                counts = counts,
            )

        // then
        val item = sut.items.single()
        assertThat(item.brawlerId).isEqualTo(BrawlStarsId(10L))
        assertThat(item.pairBrawlerId).isEqualTo(BrawlStarsId(5L))
    }

    @Test
    fun `픽률 분모는 팀 수다`() {
        // given - 조합 팀 40 (승30 패10), 전체 100팀
        val counts =
            listOf(
                BrawlerPairResultCount(
                    brawler1Id = BrawlStarsId(10L),
                    brawler2Id = BrawlStarsId(20L),
                    resultCount = ResultCount(victoryCount = 30, defeatCount = 10, drawCount = 0),
                ),
            )

        // when
        val sut =
            BrawlerPairResultStatistics.create(
                brawlerId = BrawlStarsId(10L),
                totalTeamCount = 100L,
                counts = counts,
            )

        // then
        val item = sut.items.single()
        assertThat(item.pairBrawlerId).isEqualTo(BrawlStarsId(20L))
        assertThat(item.battleCount).isEqualTo(40L)
        assertThat(item.pickRate).isEqualTo(0.4)
        assertThat(item.winRate).isEqualTo(0.75)
    }

    @Test
    fun `battleCount 30 미만은 빠진다`() {
        // given
        val counts =
            listOf(
                BrawlerPairResultCount(
                    brawler1Id = BrawlStarsId(10L),
                    brawler2Id = BrawlStarsId(20L),
                    resultCount = ResultCount(victoryCount = 20, defeatCount = 9, drawCount = 0),
                ),
            )

        // when
        val sut =
            BrawlerPairResultStatistics.create(
                brawlerId = BrawlStarsId(10L),
                totalTeamCount = 100L,
                counts = counts,
            )

        // then
        assertThat(sut.items).isEmpty()
    }

    // X = 1
    private fun count(
        pairId: Long,
        victory: Long,
        defeat: Long,
    ) = BrawlerPairResultCount(
        brawler1Id = BrawlStarsId(1),
        brawler2Id = BrawlStarsId(pairId),
        resultCount = ResultCount(victoryCount = victory, defeatCount = defeat, drawCount = 0),
    )

    private fun pairIdsOf(vararg counts: BrawlerPairResultCount): List<Long> =
        BrawlerPairResultStatistics
            .create(brawlerId = BrawlStarsId(1), totalTeamCount = 1000, counts = counts.toList())
            .items
            .map { it.pairBrawlerId.value }

    @Test
    fun `기준은 X 자기 평균 승률이다`() {
        // 기준을 50% 로 두면 2, 3, 4 순이다
        assertThat(pairIdsOf(count(2, 15, 15), count(3, 282, 318), count(4, 1200, 1800))).containsExactly(3L, 2L, 4L)
    }

    @Test
    fun `기준 승률은 하한 아래 항목까지 넣어 낸다`() {
        // 하한 아래 100개를 빼고 기준을 내면 2, 3 순이다
        val belowFloor = (100L..199L).map { count(it, 0, 29) }
        assertThat(pairIdsOf(count(2, 15, 15), count(3, 282, 318), *belowFloor.toTypedArray()))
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

    @Test
    fun `totalTeamCount 0 이면 pickRate 0`() {
        // given
        val counts =
            listOf(
                BrawlerPairResultCount(
                    brawler1Id = BrawlStarsId(10L),
                    brawler2Id = BrawlStarsId(20L),
                    resultCount = ResultCount(victoryCount = 30, defeatCount = 10, drawCount = 0),
                ),
            )

        // when
        val sut =
            BrawlerPairResultStatistics.create(
                brawlerId = BrawlStarsId(10L),
                totalTeamCount = 0L,
                counts = counts,
            )

        // then
        assertThat(sut.items.single().pickRate).isEqualTo(0.0)
    }
}
