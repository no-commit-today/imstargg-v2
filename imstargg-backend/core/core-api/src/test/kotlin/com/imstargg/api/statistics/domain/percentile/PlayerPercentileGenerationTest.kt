package com.imstargg.api.statistics.domain.percentile

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class PlayerPercentileGenerationTest {
    @Test
    fun `세 값을 모두 낸다`() {
        // given
        val sut = generation()

        // when
        val result = sut.percentilesOf(account())

        // then
        assertThat(result.trophy).isEqualByComparingTo("60.00")
        assertThat(result.ranked).isEqualByComparingTo("30.00")
        assertThat(result.brawlerTrophies).hasSize(1)
        assertThat(result.brawlerTrophies[16000000L]).isEqualByComparingTo("50.00")
    }

    @Test
    fun `빈 계정이면 아무 값도 내지 않는다`() {
        // given
        val sut = generation()
        val empty =
            account(
                trophies = 0,
                highestTrophies = 0,
                expLevel = 1,
                victories3vs3 = 0,
                brawlerTrophies = mapOf(16000000L to 0),
            )

        // when
        val result = sut.percentilesOf(empty)

        // then
        assertThat(result).isEqualTo(PlayerPercentiles.EMPTY)
    }

    @Test
    fun `트로피가 0 이어도 빈 계정이 아니면 100 이다`() {
        // given
        val sut = generation()

        // when
        val result = sut.percentilesOf(account(trophies = 0))

        // then
        assertThat(result.trophy!!.toPlainString()).isEqualTo("100.00")
    }

    @Test
    fun `세대에 현재 시즌이 없으면 경쟁전을 내지 않는다`() {
        // given
        val sut = generation(rankedSeasonId = null)

        // when
        val result = sut.percentilesOf(account())

        // then
        assertThat(result.ranked).isNull()
    }

    @Test
    fun `플레이어의 시즌이 세대의 시즌과 다르면 경쟁전을 내지 않는다`() {
        // given
        val sut = generation()

        // when
        val result = sut.percentilesOf(account(rankedSeasonId = 50))

        // then
        assertThat(result.ranked).isNull()
    }

    @Test
    fun `랭크의 시작 점수에 머문 미참가는 경쟁전을 내지 않는다`() {
        // given
        val sut = generation()

        // when
        // 랭크 10 의 시작 점수는 3000 이다
        val result = sut.percentilesOf(account(rankedElo = 3000, highestSeasonRankedElo = 3000))

        // then
        assertThat(result.ranked).isNull()
    }

    @Test
    fun `받지 못한 랭크는 0 으로 판정에 넘긴다 - 점수가 있으면 값을 낸다`() {
        // given
        val sut = generation()

        // when
        val result = sut.percentilesOf(account(rankedRank = 0, rankedElo = 3200, highestSeasonRankedElo = 3200))

        // then
        assertThat(result.ranked).isEqualByComparingTo("30.00")
    }

    @Test
    fun `시작 점수를 모르는 랭크는 엘로와 시즌 최고가 같아도 값을 낸다`() {
        // given
        val sut = generation()

        // when
        val result = sut.percentilesOf(account(rankedRank = 22, rankedElo = 3200, highestSeasonRankedElo = 3200))

        // then
        assertThat(result.ranked).isEqualByComparingTo("30.00")
    }

    @Test
    fun `경쟁전 분포가 없으면 경쟁전을 내지 않는다`() {
        // given
        val sut = generation(ranked = null)

        // when
        val result = sut.percentilesOf(account())

        // then
        assertThat(result.ranked).isNull()
    }

    @Test
    fun `총 트로피 분포가 없으면 총 트로피를 내지 않는다`() {
        // given
        val sut = generation(trophy = null)

        // when
        val result = sut.percentilesOf(account())

        // then
        assertThat(result.trophy).isNull()
    }

    @Test
    fun `분포가 없거나 분모가 모자란 브롤러는 싣지 않는다`() {
        // given
        val sut =
            generation(
                brawlerTrophies =
                    mapOf(
                        16000000L to distribution(0 to 500L, 300 to 500L),
                        16000001L to distribution(0 to 999L, denominator = 999),
                    ),
            )

        // when
        val result =
            sut.percentilesOf(
                account(brawlerTrophies = mapOf(16000000L to 300, 16000001L to 10, 16000002L to 10)),
            )

        // then
        assertThat(result.brawlerTrophies.keys).containsExactly(16000000L)
    }

    @Test
    fun `보유 브롤러가 없으면 브롤러 값만 빈다`() {
        // given
        val sut = generation()

        // when
        val result = sut.percentilesOf(account(brawlerTrophies = emptyMap()))

        // then
        assertThat(result.trophy).isNotNull()
        assertThat(result.brawlerTrophies).isEmpty()
    }

    private fun distribution(
        vararg pairs: Pair<Int, Long>,
        denominator: Long = 1_000,
    ) = PlayerPercentileDistribution(denominator = denominator, sampleCount = denominator, counts = mapOf(*pairs))

    private fun account(
        trophies: Int = 500,
        highestTrophies: Int = 600,
        expLevel: Int = 10,
        victories3vs3: Int = 1,
        victoriesSolo: Int = 0,
        victoriesDuo: Int = 0,
        rankedSeasonId: Int = 51,
        rankedRank: Int = 10,
        rankedElo: Int = 3200,
        highestSeasonRankedElo: Int = 3400,
        brawlerTrophies: Map<Long, Int> = mapOf(16000000L to 300),
    ) = PlayerPercentileAccount(
        trophies = trophies,
        highestTrophies = highestTrophies,
        expLevel = expLevel,
        victories3vs3 = victories3vs3,
        victoriesSolo = victoriesSolo,
        victoriesDuo = victoriesDuo,
        rankedSeasonId = rankedSeasonId,
        rankedRank = rankedRank,
        rankedElo = rankedElo,
        highestSeasonRankedElo = highestSeasonRankedElo,
        brawlerTrophies = brawlerTrophies,
    )

    private fun generation(
        rankedSeasonId: Int? = 51,
        trophy: PlayerPercentileDistribution? = distribution(0 to 400L, 500 to 600L),
        ranked: PlayerPercentileDistribution? = distribution(3000 to 700L, 3200 to 300L),
        brawlerTrophies: Map<Long, PlayerPercentileDistribution> =
            mapOf(16000000L to distribution(0 to 500L, 300 to 500L)),
    ) = PlayerPercentileGeneration(
        id = 1L,
        rankedSeasonId = rankedSeasonId,
        trophy = trophy,
        ranked = ranked,
        brawlerTrophies = brawlerTrophies,
    )
}
