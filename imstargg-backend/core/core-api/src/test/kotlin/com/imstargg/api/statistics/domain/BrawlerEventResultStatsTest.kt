package com.imstargg.api.statistics.domain

import com.imstargg.api.brawlstars.domain.BrawlStarsId
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class BrawlerEventResultStatsTest {
    @Test
    fun `이벤트마다 전투 수와 승률을 준다 - 승률은 승 ÷ (승 + 패), 전투 수는 무승부까지 센다`() {
        // given
        val counts = listOf(count(eventId = 100L, victoryCount = 150, defeatCount = 50, drawCount = 40))

        // when
        val sut = BrawlerEventResultStats.create(counts)

        // then
        assertThat(sut.items).containsExactly(
            BrawlerEventResultStatsItem(eventId = BrawlStarsId(100L), battleCount = 240L, winRate = 0.75),
        )
    }

    @Test
    fun `전투 수가 200 이면 남고 199 면 빠진다`() {
        // given
        val counts =
            listOf(
                count(eventId = 100L, victoryCount = 100, defeatCount = 99, drawCount = 1),
                count(eventId = 200L, victoryCount = 100, defeatCount = 99, drawCount = 0),
            )

        // when
        val sut = BrawlerEventResultStats.create(counts)

        // then
        assertThat(sut.items.map { it.eventId }).containsExactly(BrawlStarsId(100L))
    }

    @Test
    fun `전투가 많은 순이고 같으면 이벤트 번호순이다`() {
        // given
        val counts =
            listOf(
                count(eventId = 300L, victoryCount = 100, defeatCount = 100),
                count(eventId = 100L, victoryCount = 100, defeatCount = 100),
                count(eventId = 200L, victoryCount = 200, defeatCount = 100),
            )

        // when
        val sut = BrawlerEventResultStats.create(counts)

        // then
        assertThat(sut.items.map { it.eventId.value }).containsExactly(200L, 100L, 300L)
    }

    @Test
    fun `빈 입력은 빈 items`() {
        // when
        val sut = BrawlerEventResultStats.create(emptyList())

        // then
        assertThat(sut.items).isEmpty()
    }

    private fun count(
        eventId: Long,
        victoryCount: Long,
        defeatCount: Long,
        drawCount: Long = 0,
    ) = BrawlerEventResultCount(
        eventId = BrawlStarsId(eventId),
        brawlerId = BrawlStarsId(10L),
        resultCount = ResultCount(victoryCount = victoryCount, defeatCount = defeatCount, drawCount = drawCount),
        starPlayerCount = 0,
    )
}
