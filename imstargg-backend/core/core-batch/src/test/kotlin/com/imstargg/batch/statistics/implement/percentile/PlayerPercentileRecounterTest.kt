package com.imstargg.batch.statistics.implement.percentile

import com.imstargg.batch.statistics.domain.percentile.PlayerPercentileAccount
import com.imstargg.batch.support.transaction.JpaBatchTransactionRunner
import com.imstargg.infrastructure.db.core.statistics.percentile.repository.PlayerPercentileRankedSeasonJpaRepository
import com.querydsl.jpa.impl.JPAQueryFactory
import io.mockk.every
import io.mockk.mockk
import io.mockk.verify
import io.mockk.verifyOrder
import jakarta.persistence.EntityManager
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.catchThrowableOfType
import org.junit.jupiter.api.Test
import java.time.Duration
import java.time.Instant

/** 층마다 세는 때와 값 줄을 읽는 때 사이의 일을 본다. 실 DB 로는 그 사이에 줄이 바뀌는 때를 만들 수 없어 읽는 쪽을 대역으로 둔다. */
class PlayerPercentileRecounterTest {
    private val referenceAt = Instant.parse("2026-12-11T00:00:00Z")
    private val stratumCountReader = mockk<PlayerPercentileStratumCountReader>()
    private val reader = mockk<PlayerPercentileValueReader>()
    private val writer = mockk<PlayerPercentileGenerationWriter>()
    private val rankedSeasonRepository = mockk<PlayerPercentileRankedSeasonJpaRepository>()
    private val transactionRunner = mockk<JpaBatchTransactionRunner>()

    @Test
    fun `먼저 센 표본과 읽은 줄이 다르면 세대를 쓰지 않고 다른 층만 적어 실패한다`() {
        // given
        val sut = recounter()
        givenCounts(sample = mapOf(0 to 1L, 1 to 1L, 2 to 1L), pool = (0..3).associateWith { 10L })
        // 층 0 은 그대로고, 층 1 은 한 줄 늘고, 층 2 는 사라지고, 층 3 은 새로 나왔다
        givenAccounts(
            account(collectionPlayerId = 1L, receivedAt = referenceAt),
            account(collectionPlayerId = 500_000L, receivedAt = referenceAt),
            account(collectionPlayerId = 500_001L, receivedAt = referenceAt),
            account(collectionPlayerId = 1_500_000L, receivedAt = referenceAt),
        )
        givenGenerationWrite()

        // when
        val ex = catchThrowableOfType(IllegalStateException::class.java) { sut.recount(referenceAt) }

        // then
        assertThat(ex).hasMessage("표본을 센 뒤 값 줄이 바뀌었다: (층=먼저 센 수→읽으며 센 수) 1=1→2, 2=1→0, 3=0→1")
        verify(exactly = 0) { writer.write(any()) }
    }

    @Test
    fun `표본을 센 뒤에 풀을 센다`() {
        // given
        val sut = recounter()
        givenCounts(sample = mapOf(0 to 1L), pool = mapOf(0 to 10L))
        givenAccounts(account(receivedAt = referenceAt))
        givenGenerationWrite()

        // when
        val result = sut.recount(referenceAt)

        // then
        assertThat(result.generationId).isEqualTo(GENERATION_ID)
        verifyOrder {
            stratumCountReader.readSampleCounts(receivedAfter = referenceAt.minus(Duration.ofDays(7)), receivedAtOrBefore = referenceAt)
            stratumCountReader.readPoolCounts()
        }
    }

    @Test
    fun `표본은 설정의 트로피 창으로 센다`() {
        // given
        val sut = recounter(PlayerPercentileProperties(trophyWindowDays = 3))
        givenCounts(sample = mapOf(0 to 1L), pool = mapOf(0 to 10L))
        // 값 줄은 늘 7일을 읽는다. 3일 밖의 줄은 견주는 표본에 들지 않는다
        givenAccounts(account(receivedAt = referenceAt), account(receivedAt = referenceAt.minus(Duration.ofDays(5))))
        givenGenerationWrite()

        // when
        val result = sut.recount(referenceAt)

        // then
        verify {
            stratumCountReader.readSampleCounts(
                receivedAfter = referenceAt.minus(Duration.ofDays(3)),
                receivedAtOrBefore = referenceAt,
            )
        }
        val trophy = result.counts.weightedTrophyDistribution()
        assertThat(trophy.sampleCount).isEqualTo(1)
        assertThat(trophy.denominator).isEqualTo(10)
    }

    @Test
    fun `경쟁전의 가중치는 고른 창의 표본으로 낸다`() {
        // given
        val sut = recounter()
        givenCounts(sample = mapOf(0 to 2L), pool = mapOf(0 to 10L))
        // 시즌 기록이 하나도 없어 경쟁전 창은 상한(24시간)이다. 이틀 전의 줄은 트로피 창에만 든다
        givenAccounts(account(receivedAt = referenceAt), account(receivedAt = referenceAt.minus(Duration.ofDays(2))))
        givenGenerationWrite()

        // when
        val draft = sut.recount(referenceAt).draft

        // then
        assertThat(draft.rankedWindow?.windowHours).isEqualTo(24)
        assertThat(draft.trophyWeights.weightOf(0)).isEqualTo(5.0)
        assertThat(draft.rankedWeights?.weightOf(0)).isEqualTo(10.0)
        assertThat(draft.ranked?.sampleCount).isEqualTo(1)
        assertThat(draft.ranked?.denominator).isEqualTo(10)
    }

    private fun recounter(properties: PlayerPercentileProperties = PlayerPercentileProperties()) =
        PlayerPercentileRecounter(
            stratumCountReader = stratumCountReader,
            reader = reader,
            writer = writer,
            rankedSeasonRepository = rankedSeasonRepository,
            transactionRunner = transactionRunner,
            properties = properties,
        )

    private fun givenCounts(
        sample: Map<Int, Long>,
        pool: Map<Int, Long>,
    ) {
        every { stratumCountReader.readSampleCounts(any(), any()) } returns sample
        every { stratumCountReader.readPoolCounts() } returns pool
    }

    private fun givenAccounts(vararg accounts: PlayerPercentileAccount) {
        every { reader.read(any(), any()) } answers {
            val consume = secondArg<(PlayerPercentileAccount) -> Unit>()
            accounts.forEach { consume(it) }
            accounts.size.toLong()
        }
    }

    private fun givenGenerationWrite() {
        every { transactionRunner.run<Any?>(any()) } answers {
            firstArg<(EntityManager, JPAQueryFactory) -> Any?>()(mockk(), mockk())
        }
        every { rankedSeasonRepository.findAll() } returns emptyList()
        every { writer.write(any()) } returns GENERATION_ID
    }

    private fun account(
        receivedAt: Instant,
        collectionPlayerId: Long = 1L,
    ) = PlayerPercentileAccount(
        collectionPlayerId = collectionPlayerId,
        receivedAt = receivedAt,
        found = true,
        trophies = 30_000,
        highestTrophies = 31_000,
        expLevel = 100,
        brawlerCount = 1,
        victories3vs3 = 1_000,
        victoriesSolo = 100,
        victoriesDuo = 100,
        rankedSeasonId = 51,
        rankedRank = 10,
        rankedElo = 3_100,
        highestSeasonRankedElo = 3_200,
        trophiesByBrawlerId = mapOf(16_000_000L to 500),
    )

    companion object {
        private const val GENERATION_ID = 7L
    }
}
