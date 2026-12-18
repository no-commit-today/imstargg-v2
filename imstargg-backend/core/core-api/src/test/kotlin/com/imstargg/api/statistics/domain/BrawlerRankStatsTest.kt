package com.imstargg.api.statistics.domain

import com.imstargg.api.brawlstars.domain.BrawlStarsId
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.data.Offset
import org.junit.jupiter.api.Test

class BrawlerRankStatsTest {
    @Test
    fun `create 는 브롤러마다 한 줄의 count 로 item 을 만든다`() {
        // given
        val counts =
            listOf(
                BrawlerRankCount(BrawlStarsId(10L), RankCount(mapOf(1 to 200L, 3 to 100L))),
                BrawlerRankCount(BrawlStarsId(20L), RankCount(mapOf(2 to 200L))),
            )

        // when
        val sut = BrawlerRankStats.create(counts)

        // then
        assertThat(sut.items).hasSize(2)
        val item10 = sut.items.first { it.brawlerId == BrawlStarsId(10L) }
        assertThat(item10.totalBattleCount).isEqualTo(300L)
        assertThat(item10.averageRank).isCloseTo(5.0 / 3.0, Offset.offset(1e-9))
        val item20 = sut.items.first { it.brawlerId == BrawlStarsId(20L) }
        assertThat(item20.averageRank).isEqualTo(2.0)
    }

    @Test
    fun `전투 수가 200 이면 남고 199 면 빠진다`() {
        // given - 전투 수는 순위마다의 횟수를 모두 더한 값이다
        val counts =
            listOf(
                BrawlerRankCount(BrawlStarsId(10L), RankCount(mapOf(1 to 100L, 10 to 100L))),
                BrawlerRankCount(BrawlStarsId(20L), RankCount(mapOf(1 to 100L, 10 to 99L))),
            )

        // when
        val sut = BrawlerRankStats.create(counts)

        // then
        assertThat(sut.items.map { it.brawlerId }).containsExactly(BrawlStarsId(10L))
    }

    @Test
    fun `모든 브롤러가 200 미만이면 빈 items`() {
        // given
        val counts = listOf(BrawlerRankCount(BrawlStarsId(10L), RankCount(mapOf(1 to 18L))))

        // when
        val sut = BrawlerRankStats.create(counts)

        // then
        assertThat(sut.items).isEmpty()
    }

    @Test
    fun `빈 입력은 빈 items`() {
        // when
        val sut = BrawlerRankStats.create(emptyList())

        // then
        assertThat(sut.items).isEmpty()
    }
}
