package com.imstargg.worker.brawlstars.domain.collection

import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.within
import org.junit.jupiter.api.Test

class CollectionPlayerCandidateRateTest {
    @Test
    fun `처음 값 0_85 에서 다섯에 여유 2배면 ID 를 12개 고른다`() {
        // given
        val sut = CollectionPlayerCandidateRate()

        // when
        val actual = sut.idCountFor(neededCount = 5, margin = 2.0, cap = 200)

        // then
        assertThat(actual).isEqualTo(12)
    }

    @Test
    fun `비율이 내려가면 고르는 수가 는다`() {
        // given
        val sut = CollectionPlayerCandidateRate()

        // when
        repeat(200) { sut.record(idCount = 20, targetCount = 10) }

        // then
        assertThat(sut.value).isCloseTo(0.5, within(0.01))
        assertThat(sut.idCountFor(neededCount = 5, margin = 2.0, cap = 200)).isEqualTo(20)
    }

    @Test
    fun `하나도 맞지 않아도 하한 아래로 내려가지 않고 상한을 넘지 않는다`() {
        // given
        val sut = CollectionPlayerCandidateRate()

        // when
        repeat(500) { sut.record(idCount = 20, targetCount = 0) }

        // then
        assertThat(sut.value).isEqualTo(0.05)
        assertThat(sut.idCountFor(neededCount = 5, margin = 2.0, cap = 200)).isEqualTo(200)
    }

    @Test
    fun `모두 맞아도 1 을 넘지 않는다`() {
        // given
        val sut = CollectionPlayerCandidateRate()

        // when
        repeat(500) { sut.record(idCount = 20, targetCount = 20) }

        // then
        assertThat(sut.value).isLessThanOrEqualTo(1.0)
        assertThat(sut.value).isCloseTo(1.0, within(0.0001))
    }

    @Test
    fun `한 번 기록하면 지수 평활 0_05 로 옮겨 간다`() {
        // given
        val sut = CollectionPlayerCandidateRate()

        // when
        sut.record(idCount = 12, targetCount = 2)

        // then
        assertThat(sut.value).isCloseTo(0.85 * 0.95 + (2.0 / 12) * 0.05, within(1e-12))
    }

    @Test
    fun `고른 것이 없으면 값을 바꾸지 않는다`() {
        // given
        val sut = CollectionPlayerCandidateRate()

        // when
        sut.record(idCount = 0, targetCount = 0)

        // then
        assertThat(sut.value).isEqualTo(0.85)
    }

    @Test
    fun `필요한 수보다 적게 고르지 않는다`() {
        // given
        val sut = CollectionPlayerCandidateRate(initial = 1.0)

        // when
        val actual = sut.idCountFor(neededCount = 5, margin = 0.5, cap = 200)

        // then
        assertThat(actual).isEqualTo(5)
    }

    @Test
    fun `필요한 수가 없으면 고르지 않는다`() {
        // given
        val sut = CollectionPlayerCandidateRate()

        // when
        val actual = sut.idCountFor(neededCount = 0, margin = 2.0, cap = 200)

        // then
        assertThat(actual).isZero()
    }
}
