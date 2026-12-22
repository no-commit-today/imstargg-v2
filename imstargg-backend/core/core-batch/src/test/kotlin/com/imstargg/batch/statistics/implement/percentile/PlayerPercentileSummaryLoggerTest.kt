package com.imstargg.batch.statistics.implement.percentile

import ch.qos.logback.classic.Level
import ch.qos.logback.classic.Logger
import ch.qos.logback.classic.spi.ILoggingEvent
import ch.qos.logback.core.read.ListAppender
import com.imstargg.batch.statistics.domain.percentile.PlayerPercentileAccount
import com.imstargg.batch.statistics.domain.percentile.PlayerPercentileCounter
import com.imstargg.batch.statistics.domain.percentile.PlayerPercentileGenerationPlanner
import com.imstargg.batch.statistics.domain.percentile.PlayerPercentileWeights
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.slf4j.LoggerFactory
import java.time.Duration
import java.time.Instant

class PlayerPercentileSummaryLoggerTest {
    private val referenceAt = Instant.parse("2026-12-11T00:00:00Z")
    private val sut = PlayerPercentileSummaryLogger()

    // 요약의 로거는 테스트 JVM 전체가 함께 쓰므로 테스트마다 붙이고 떼어 낸다.
    // 요약 줄이 테스트 출력에 찍히지 않게 그동안 위 로거로 넘기지 않는다
    private val summaryLogger = LoggerFactory.getLogger(PlayerPercentileSummaryLogger::class.java) as Logger
    private val logAppender = ListAppender<ILoggingEvent>()
    private var previousAdditive = true

    @BeforeEach
    fun setUp() {
        previousAdditive = summaryLogger.isAdditive
        summaryLogger.isAdditive = false
        logAppender.start()
        summaryLogger.addAppender(logAppender)
    }

    @AfterEach
    fun tearDown() {
        summaryLogger.detachAppender(logAppender)
        summaryLogger.isAdditive = previousAdditive
    }

    @Test
    fun `줄마다 info 로 남긴다`() {
        // given
        val sync =
            PlayerPercentileSyncResult(
                readCount = 1,
                insertedCount = 1,
                updatedCount = 0,
                skippedCount = 0,
                foundCount = 1,
                notFoundCount = 0,
                emptyAccountCount = 0,
                brawlerCountSum = 1,
                previousSyncedReceivedAt = null,
                syncedReceivedAt = referenceAt,
                elapsedMillis = 10,
            )
        val recount = recount()

        // when
        sut.log(sync = sync, recount = recount)

        // then
        assertThat(logAppender.list.map { it.level }).containsOnly(Level.INFO)
        assertThat(logAppender.list.map { it.formattedMessage })
            .hasSize(8)
            .containsExactlyElementsOf(PlayerPercentileSummary.lines(sync = sync, recount = recount))
    }

    /** 시즌 51 에 참가한 계정 하나를 센 다시 세기 결과. */
    private fun recount(): PlayerPercentileRecountResult {
        val properties = PlayerPercentileProperties()
        val weights = PlayerPercentileWeights.of(poolCounts = mapOf(0 to 1L), sampleCounts = mapOf(0 to 1L))
        val counter =
            PlayerPercentileCounter(
                referenceAt = referenceAt,
                trophyWindowDays = properties.trophyWindowDays,
                rankedWindowCapHours = properties.rankedWindowCapHours,
                trophyWeights = weights,
            )
        counter.add(
            PlayerPercentileAccount(
                collectionPlayerId = 1L,
                receivedAt = referenceAt,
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
            ),
        )
        val counts = counter.counts()
        val draft =
            PlayerPercentileGenerationPlanner.plan(
                referenceAt = referenceAt,
                counts = counts,
                firstSeenAtBySeasonId = mapOf(51 to referenceAt.minus(Duration.ofDays(10))),
                rankedWindowDivisor = properties.rankedWindowDivisor,
                rankedWindowCapHours = properties.rankedWindowCapHours,
                rankedWeightsOf = { weights },
            )
        return PlayerPercentileRecountResult(
            generationId = 1,
            counts = counts,
            draft = draft,
            distributionValueCount = 3,
            stratumCountElapsedMillis = 5,
            elapsedMillis = 20,
        )
    }
}
