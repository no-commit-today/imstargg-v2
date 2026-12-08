package com.imstargg.core.enums

import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.Test
import java.time.Clock
import java.time.OffsetDateTime
import java.time.ZoneId

class RankedSeasonTest {
    private fun kst(text: String) = OffsetDateTime.parse("$text+09:00")

    private fun fixedClock(text: String): Clock {
        val odt = kst(text)
        return Clock.fixed(odt.toInstant(), ZoneId.of("Asia/Seoul"))
    }

    @Test
    fun `2_0 첫 시즌의 id 는 31 이다`() {
        val first = RankedSeason.createFirst()
        assertThat(first.id).isEqualTo(31)
        assertThat(first.startAt).isEqualTo(kst("2025-02-25T18:00:00"))
        assertThat(first.endAt).isEqualTo(kst("2025-04-16T18:00:00"))
    }

    @Test
    fun `id 로 2_0 시즌을 찾는다`() {
        val clock = fixedClock("2026-12-01T12:00:00")
        val s50 = RankedSeason.resolve(50, clock)!!
        assertThat(s50.startAt).isEqualTo(kst("2026-10-15T18:00:00"))
        assertThat(s50.endAt).isEqualTo(kst("2026-11-18T18:00:00"))
        val s51 = RankedSeason.resolve(51, clock)!!
        assertThat(s51.startAt).isEqualTo(kst("2026-11-19T18:00:00"))
        assertThat(s51.endAt).isEqualTo(kst("2026-12-16T18:00:00"))
    }

    @Test
    fun `다음 시즌은 id 가 1 크다`() {
        val next = RankedSeason.of(kst("2026-11-01T12:00:00")).next()
        assertThat(next.id).isEqualTo(51)
    }

    @Test
    fun `다음 시즌들의 기간은 이전 시즌 종료 다음 날부터 이어진다`() {
        val first = RankedSeason.createFirst()
        val second = first.next()
        val third = second.next()
        val fourth = third.next()
        assertThat(second.startAt).isEqualTo(kst("2025-04-17T18:00:00"))
        assertThat(second.endAt).isEqualTo(kst("2025-05-14T18:00:00"))
        assertThat(third.startAt).isEqualTo(kst("2025-05-15T18:00:00"))
        assertThat(third.endAt).isEqualTo(kst("2025-06-18T18:00:00"))
        assertThat(fourth.startAt).isEqualTo(kst("2025-06-19T18:00:00"))
        assertThat(fourth.endAt).isEqualTo(kst("2025-07-16T18:00:00"))
        listOf(first, second, third).zip(listOf(second, third, fourth)).forEach { (prev, next) ->
            assertThat(next.startAt).isEqualTo(prev.endAt.plusDays(1))
        }
    }

    @Test
    fun `시각으로 시즌을 찾는다`() {
        assertThat(RankedSeason.of(kst("2026-11-01T12:00:00")).id).isEqualTo(50)
        assertThat(RankedSeason.of(kst("2026-11-18T18:00:00")).id).isEqualTo(50)
    }

    @Test
    fun `시즌 사이 공백의 시각은 다음 시즌으로 본다`() {
        assertThat(RankedSeason.of(kst("2026-11-18T20:00:00")).id).isEqualTo(51)
        assertThat(RankedSeason.of(kst("2026-11-19T17:59:59")).id).isEqualTo(51)
    }

    @Test
    fun `첫 시즌 시작 전 시각은 거부한다`() {
        assertThatThrownBy { RankedSeason.of(kst("2025-02-25T17:59:59")) }
            .isInstanceOf(IllegalArgumentException::class.java)
    }

    @Test
    fun `현재 시즌을 clock 으로 찾는다`() {
        assertThat(RankedSeason.current(fixedClock("2025-03-15T12:00:00")).id).isEqualTo(31)
        assertThat(RankedSeason.current(fixedClock("2025-04-16T18:00:00")).id).isEqualTo(31)
        assertThat(RankedSeason.current(fixedClock("2025-04-16T18:00:01")).id).isEqualTo(32)
    }

    @Test
    fun `2_0 첫 시즌부터 현재 시즌까지 순서대로 돌려준다`() {
        val all = RankedSeason.all(fixedClock("2026-11-01T12:00:00"))
        assertThat(all.first().id).isEqualTo(31)
        assertThat(all.last().id).isEqualTo(50)
        assertThat(all).hasSize(20)
    }

    @Test
    fun `id 가 없으면 현재 시즌을 돌려준다`() {
        val clock = fixedClock("2026-11-01T12:00:00")

        assertThat(RankedSeason.resolve(null, clock)?.id).isEqualTo(RankedSeason.current(clock).id)
    }

    @Test
    fun `현재 시즌까지의 id 로 시즌을 찾는다`() {
        val clock = fixedClock("2026-11-01T12:00:00")

        assertThat(RankedSeason.resolve(31, clock)?.id).isEqualTo(31)
        assertThat(RankedSeason.resolve(50, clock)?.id).isEqualTo(50)
    }

    @Test
    fun `2_0 이전 id, 현재 시즌 뒤의 id, 범위 밖 id 는 null 이다`() {
        val clock = fixedClock("2026-11-01T12:00:00")

        assertThat(RankedSeason.resolve(30, clock)).isNull()
        assertThat(RankedSeason.resolve(51, clock)).isNull()
        assertThat(RankedSeason.resolve(Int.MAX_VALUE, clock)).isNull()
    }

    @Test
    fun `첫 시즌 기간 중에는 첫 시즌 하나만 돌려준다`() {
        assertThat(RankedSeason.all(fixedClock("2025-03-15T12:00:00")).map { it.id }).containsExactly(31)
    }
}
