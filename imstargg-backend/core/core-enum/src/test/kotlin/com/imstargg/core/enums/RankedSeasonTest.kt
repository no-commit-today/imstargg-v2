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
    fun `2_0 첫 시즌의 id 는 31 이고 1-1 이다`() {
        val first = RankedSeason.V2.createFirst()
        assertThat(first.id).isEqualTo(31)
        assertThat(first.number).isEqualTo(1)
        assertThat(first.month).isEqualTo(1)
        assertThat(first.startAt).isEqualTo(kst("2025-02-25T18:00:00"))
        assertThat(first.endAt).isEqualTo(kst("2025-04-16T18:00:00"))
    }

    @Test
    fun `id 로 2_0 시즌을 찾는다`() {
        val s50 = RankedSeason.V2.ofId(50)
        assertThat(s50.number to s50.month).isEqualTo(5 to 4)
        assertThat(s50.startAt).isEqualTo(kst("2026-10-15T18:00:00"))
        assertThat(s50.endAt).isEqualTo(kst("2026-11-18T18:00:00"))
        val s51 = RankedSeason.V2.ofId(51)
        assertThat(s51.number to s51.month).isEqualTo(6 to 1)
        assertThat(s51.startAt).isEqualTo(kst("2026-11-19T18:00:00"))
        assertThat(s51.endAt).isEqualTo(kst("2026-12-16T18:00:00"))
    }

    @Test
    fun `다음 시즌은 id 가 1 크고 4 월 뒤에는 번호가 오른다`() {
        val next = RankedSeason.V2.ofId(50).next()
        assertThat(next.id).isEqualTo(51)
        assertThat(next.number to next.month).isEqualTo(6 to 1)
    }

    @Test
    fun `다음 시즌들의 기간은 이전 시즌 종료 다음 날부터 이어진다`() {
        val first = RankedSeason.V2.createFirst()
        val second = first.next()
        val third = second.next()
        val fourth = third.next()
        assertThat(second.startAt).isEqualTo(kst("2025-04-17T18:00:00"))
        assertThat(second.endAt).isEqualTo(kst("2025-05-14T18:00:00"))
        assertThat(third.startAt).isEqualTo(kst("2025-05-15T18:00:00"))
        assertThat(third.endAt).isEqualTo(kst("2025-06-18T18:00:00"))
        assertThat(fourth.startAt).isEqualTo(kst("2025-06-19T18:00:00"))
        assertThat(fourth.endAt).isEqualTo(kst("2025-07-16T18:00:00"))
        assertThat(fourth.next().number to fourth.next().month).isEqualTo(2 to 1)
        listOf(first, second, third).zip(listOf(second, third, fourth)).forEach { (prev, next) ->
            assertThat(next.startAt).isEqualTo(prev.endAt.plusDays(1))
        }
    }

    @Test
    fun `시각으로 시즌을 찾는다`() {
        assertThat(RankedSeason.V2.of(kst("2026-11-01T12:00:00")).id).isEqualTo(50)
        assertThat(RankedSeason.V2.of(kst("2026-11-18T18:00:00")).id).isEqualTo(50)
    }

    @Test
    fun `시즌 사이 공백의 시각은 다음 시즌으로 본다`() {
        assertThat(RankedSeason.V2.of(kst("2026-11-18T20:00:00")).id).isEqualTo(51)
        assertThat(RankedSeason.V2.of(kst("2026-11-19T17:59:59")).id).isEqualTo(51)
    }

    @Test
    fun `첫 시즌 시작 전 시각은 거부한다`() {
        assertThatThrownBy { RankedSeason.V2.of(kst("2025-02-25T17:59:59")) }
            .isInstanceOf(IllegalArgumentException::class.java)
    }

    @Test
    fun `현재 시즌을 clock 으로 찾는다`() {
        assertThat(RankedSeason.V2.current(fixedClock("2025-03-15T12:00:00")).id).isEqualTo(31)
        assertThat(RankedSeason.V2.current(fixedClock("2025-04-16T18:00:00")).id).isEqualTo(31)
        assertThat(RankedSeason.V2.current(fixedClock("2025-04-16T18:00:01")).id).isEqualTo(32)
        val s = RankedSeason.V2.current(fixedClock("2025-08-01T12:00:00"))
        assertThat(s.number to s.month).isEqualTo(2 to 1)
    }

    @Test
    fun `isLast 는 종료 시각을 지난 뒤에만 true 이다`() {
        val sut = RankedSeason.V2.createFirst()
        assertThat(sut.isLast(fixedClock("2025-04-16T17:59:59"))).isFalse()
        assertThat(sut.isLast(fixedClock("2025-04-16T18:00:00"))).isFalse()
        assertThat(sut.isLast(fixedClock("2025-04-16T18:00:01"))).isTrue()
    }

    @Test
    fun `공통 ofId 는 30 까지 V1, 31 부터 V2 를 준다`() {
        assertThat(RankedSeason.ofId(1)).isInstanceOf(RankedSeason.V1::class.java)
        assertThat(RankedSeason.ofId(30)).isInstanceOf(RankedSeason.V1::class.java)
        assertThat(RankedSeason.ofId(30).id).isEqualTo(30)
        assertThat(RankedSeason.ofId(31)).isInstanceOf(RankedSeason.V2::class.java)
        assertThat(RankedSeason.ofId(50).id).isEqualTo(50)
    }

    @Test
    fun `공통 ofId 는 범위 밖 id 를 거부한다`() {
        assertThatThrownBy { RankedSeason.ofId(0) }.isInstanceOf(IllegalArgumentException::class.java)
        assertThatThrownBy { RankedSeason.ofId(-1) }.isInstanceOf(IllegalArgumentException::class.java)
        assertThatThrownBy { RankedSeason.ofId(1231) }.isInstanceOf(IllegalArgumentException::class.java)
        assertThatThrownBy { RankedSeason.ofId(Int.MAX_VALUE) }.isInstanceOf(IllegalArgumentException::class.java)
    }

    @Test
    fun `V2 ofId 는 2_0 시즌 id 만 받는다`() {
        assertThatThrownBy { RankedSeason.V2.ofId(30) }.isInstanceOf(IllegalArgumentException::class.java)
        assertThatThrownBy { RankedSeason.V2.ofId(0) }.isInstanceOf(IllegalArgumentException::class.java)
        assertThatThrownBy { RankedSeason.V2.ofId(1231) }.isInstanceOf(IllegalArgumentException::class.java)
        assertThatThrownBy { RankedSeason.V2.ofId(Int.MAX_VALUE) }.isInstanceOf(IllegalArgumentException::class.java)
    }

    @Test
    fun `V1 ofId 는 2_0 이전 id 만 받는다`() {
        assertThat(RankedSeason.V1.ofId(30).id).isEqualTo(30)
        assertThatThrownBy { RankedSeason.V1.ofId(31) }.isInstanceOf(IllegalArgumentException::class.java)
        assertThatThrownBy { RankedSeason.V1.ofId(0) }.isInstanceOf(IllegalArgumentException::class.java)
    }

    @Test
    fun `2_0 첫 시즌부터 현재 시즌까지 순서대로 돌려준다`() {
        val all = RankedSeason.V2.all(fixedClock("2026-11-01T12:00:00"))
        assertThat(all.first().id).isEqualTo(31)
        assertThat(all.last().id).isEqualTo(50)
        assertThat(all).hasSize(20)
    }

    @Test
    fun `현재 시즌까지의 id 로 시즌을 찾는다`() {
        val clock = fixedClock("2026-11-01T12:00:00")

        assertThat(RankedSeason.V2.findUntilCurrent(31, clock)?.id).isEqualTo(31)
        assertThat(RankedSeason.V2.findUntilCurrent(50, clock)?.id).isEqualTo(50)
    }

    @Test
    fun `2_0 이전 id, 현재 시즌 뒤의 id, 범위 밖 id 는 찾지 못한다`() {
        val clock = fixedClock("2026-11-01T12:00:00")

        assertThat(RankedSeason.V2.findUntilCurrent(30, clock)).isNull()
        assertThat(RankedSeason.V2.findUntilCurrent(51, clock)).isNull()
        assertThat(RankedSeason.V2.findUntilCurrent(Int.MAX_VALUE, clock)).isNull()
    }

    @Test
    fun `첫 시즌 기간 중에는 첫 시즌 하나만 돌려준다`() {
        assertThat(RankedSeason.V2.all(fixedClock("2025-03-15T12:00:00")).map { it.id }).containsExactly(31)
    }
}
