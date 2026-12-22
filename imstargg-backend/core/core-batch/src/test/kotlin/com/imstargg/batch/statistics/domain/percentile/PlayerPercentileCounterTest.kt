package com.imstargg.batch.statistics.domain.percentile

import com.imstargg.core.enums.PlayerEmptyAccountPolicy
import com.imstargg.core.enums.RankedParticipationPolicy
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatCode
import org.assertj.core.api.Assertions.catchThrowableOfType
import org.junit.jupiter.api.Test
import java.time.Duration
import java.time.Instant
import kotlin.random.Random

class PlayerPercentileCounterTest {
    private val referenceAt = Instant.parse("2026-12-11T00:00:00Z")
    private val sut = counter()

    @Test
    fun `받은 시각이 창 안인 줄만 센다`() {
        // given
        sut.add(
            account(
                receivedAt = ago(Duration.ofDays(6).plusHours(23)),
                trophies = 100,
                brawlers = mapOf(BRAWLER_A to 10),
                rankedElo = 3_100,
            ),
        )
        sut.add(
            account(
                receivedAt = ago(Duration.ofDays(7).plusHours(1)),
                trophies = 200,
                brawlers = mapOf(BRAWLER_A to 20),
                rankedElo = 3_150,
            ),
        )

        // when
        val counts = sut.counts()

        // then
        assertThat(counts.readCount).isEqualTo(2)
        assertThat(counts.trophyDistribution(7).countsByValue).isEqualTo(mapOf(100 to 1L))
        assertThat(counts.brawlerTrophyDistributions(7).mapValues { it.value.countsByValue }).isEqualTo(mapOf(BRAWLER_A to mapOf(10 to 1L)))
        assertThat(counts.rankedDistribution(rankedSeasonId = 51, windowHours = 168).countsByValue).isEqualTo(mapOf(3_100 to 1L))
    }

    @Test
    fun `정확히 7일 전에 받은 줄은 창 밖이다`() {
        // given
        val sevenDaysAgo = account(receivedAt = ago(Duration.ofDays(7)))

        // when
        assertThatCode { sut.add(sevenDaysAgo) }.doesNotThrowAnyException()
        val counts = sut.counts()

        // then
        assertThat(counts.readCount).isEqualTo(1)
        assertThat(counts.trophyDistribution(7).denominator).isZero()
        assertThat(counts.brawlerTrophyDistributions(7)).isEmpty()
        assertThat(counts.brawlerDenominators(7)).isEmpty()
        assertThat(counts.rankedSeasonCounts(168)).isEmpty()
        assertThat(counts.rankedDistribution(rankedSeasonId = 51, windowHours = 168).denominator).isZero()
        assertThat(counts.rankedNonParticipantCount(rankedSeasonId = 51, windowHours = 168)).isZero()
    }

    @Test
    fun `7일에 1초 모자란 줄은 창 안이다`() {
        // given
        sut.add(account(receivedAt = ago(Duration.ofDays(7).minusSeconds(1))))

        // when
        val counts = sut.counts()

        // then
        // 날 칸 6, 시간 칸 167
        assertThat(counts.trophyDistribution(7).denominator).isEqualTo(1)
        assertThat(counts.trophyDistribution(6).denominator).isZero()
        assertThat(counts.brawlerDenominators(7)).isEqualTo(mapOf(BRAWLER_A to 1L))
        assertThat(counts.brawlerDenominators(6)).isEmpty()
        assertThat(counts.rankedDistribution(rankedSeasonId = 51, windowHours = 168).denominator).isEqualTo(1)
        assertThat(counts.rankedDistribution(rankedSeasonId = 51, windowHours = 167).denominator).isZero()
    }

    @Test
    fun `기준 시각에 받은 줄은 창 안이다`() {
        // given
        sut.add(account(receivedAt = referenceAt))

        // when
        val counts = sut.counts()

        // then
        // 날 칸 0, 시간 칸 0
        assertThat(counts.trophyDistribution(1).denominator).isEqualTo(1)
        assertThat(counts.brawlerDenominators(1)).isEqualTo(mapOf(BRAWLER_A to 1L))
        assertThat(counts.rankedDistribution(rankedSeasonId = 51, windowHours = 1).denominator).isEqualTo(1)
        assertThat(counts.rankedSeasonCounts(1)).isEqualTo(mapOf(51 to 1L))
    }

    @Test
    fun `기준 시각보다 늦게 받은 줄은 세지 않는다`() {
        // given
        sut.add(account(receivedAt = referenceAt.plusSeconds(1)))
        // 초 단위로 자르면 나이 0 으로 보이는 차이다
        sut.add(account(receivedAt = referenceAt.plusNanos(1)))

        // when
        val counts = sut.counts()

        // then
        assertThat(counts.readCount).isEqualTo(2)
        assertThat(counts.trophyDistribution(7).denominator).isZero()
        assertThat(counts.brawlerTrophyDistributions(7)).isEmpty()
        assertThat(counts.rankedSeasonCounts(168)).isEmpty()
        assertThat(counts.rankedDistribution(rankedSeasonId = 51, windowHours = 168).denominator).isZero()
    }

    @Test
    fun `없는 태그와 빈 계정은 어느 지표에도 들지 않는다`() {
        // given
        sut.add(account(receivedAt = referenceAt, found = false))
        sut.add(emptyAccount(receivedAt = referenceAt))
        // 없는 태그 줄은 값이 빈 계정 같아도 없는 태그로만 센다
        sut.add(emptyAccount(receivedAt = referenceAt, found = false))

        // when
        val counts = sut.counts()

        // then
        assertThat(counts.readCount).isEqualTo(3)
        assertThat(counts.notFoundCount).isEqualTo(2)
        assertThat(counts.emptyAccountCount).isEqualTo(1)
        assertThat(counts.trophyDistribution(7).denominator).isZero()
        assertThat(counts.brawlerTrophyDistributions(7)).isEmpty()
        assertThat(counts.rankedSeasonCounts(168)).isEmpty()
        assertThat(counts.rankedNonParticipantCount(rankedSeasonId = 0, windowHours = 168)).isZero()
    }

    @Test
    fun `창 밖의 없는 태그와 빈 계정은 읽은 수에만 든다`() {
        // given
        sut.add(account(receivedAt = ago(Duration.ofDays(7)), found = false))
        sut.add(emptyAccount(receivedAt = ago(Duration.ofDays(8))))
        sut.add(account(receivedAt = referenceAt.plusSeconds(1), found = false))

        // when
        val counts = sut.counts()

        // then
        assertThat(counts.readCount).isEqualTo(3)
        assertThat(counts.notFoundCount).isZero()
        assertThat(counts.emptyAccountCount).isZero()
    }

    @Test
    fun `브롤러를 갖지 않은 계정은 그 브롤러의 분모에 들지 않는다`() {
        // given
        sut.add(account(receivedAt = referenceAt, brawlers = mapOf(BRAWLER_A to 10, BRAWLER_B to 20)))
        sut.add(account(receivedAt = referenceAt, brawlers = mapOf(BRAWLER_A to 30)))

        // when
        val counts = sut.counts()

        // then
        assertThat(counts.brawlerDenominators(7)).isEqualTo(mapOf(BRAWLER_A to 2L, BRAWLER_B to 1L))
        assertThat(counts.brawlerTrophyDistributions(7).getValue(BRAWLER_B).countsByValue).isEqualTo(mapOf(20 to 1L))
    }

    @Test
    fun `가진 채 0 인 계정은 그 브롤러의 분모에 든다`() {
        // given
        sut.add(account(receivedAt = referenceAt, brawlers = mapOf(BRAWLER_A to 0)))
        sut.add(account(receivedAt = referenceAt, brawlers = mapOf(BRAWLER_A to 5)))

        // when
        val counts = sut.counts()

        // then
        val distribution = counts.brawlerTrophyDistributions(7).getValue(BRAWLER_A)
        assertThat(counts.brawlerDenominators(7)).isEqualTo(mapOf(BRAWLER_A to 2L))
        assertThat(distribution.countsByValue).isEqualTo(mapOf(0 to 1L, 5 to 1L))
        assertThat(distribution.atOrAboveCount(0)).isEqualTo(2)
    }

    @Test
    fun `분포로 낸 같거나 높은 계정 수가 값 그대로 센 수와 같다`() {
        // given
        val random = Random(20261211)
        val accounts = List(200) { randomAccount(random) }
        accounts.forEach { sut.add(it) }

        // when
        val counts = sut.counts()

        // then
        assertThat(counts.readCount).isEqualTo(200)
        val inMaxWindow = accounts.filter { inWindow(account = it, window = Duration.ofDays(7)) }
        assertThat(counts.notFoundCount).isEqualTo(inMaxWindow.count { !it.found }.toLong())
        assertThat(counts.emptyAccountCount).isEqualTo(inMaxWindow.count { it.found && isEmpty(it) }.toLong())
        (1..PlayerPercentileCounter.MAX_TROPHY_WINDOW_DAYS).forEach { windowDays ->
            val counted = accounts.filter { countable(it) && inWindow(account = it, window = Duration.ofDays(windowDays.toLong())) }
            assertSameAsDirectCount(
                distribution = counts.trophyDistribution(windowDays),
                values = counted.map { it.trophies },
                description = "총 트로피 ${windowDays}일",
            )
            val brawlerIds = counted.flatMap { it.trophiesByBrawlerId.keys }.toSet()
            val distributions = counts.brawlerTrophyDistributions(windowDays)
            assertThat(distributions.keys).isEqualTo(brawlerIds)
            assertThat(counts.brawlerDenominators(windowDays))
                .isEqualTo(brawlerIds.associateWith { brawlerId -> counted.count { brawlerId in it.trophiesByBrawlerId }.toLong() })
            brawlerIds.forEach { brawlerId ->
                assertSameAsDirectCount(
                    distribution = distributions.getValue(brawlerId),
                    values = counted.mapNotNull { it.trophiesByBrawlerId[brawlerId] },
                    description = "브롤러 $brawlerId ${windowDays}일",
                )
            }
        }
        listOf(1, 6, 24, 72, 167, 168).forEach { windowHours ->
            val counted = accounts.filter { countable(it) && inWindow(account = it, window = Duration.ofHours(windowHours.toLong())) }
            assertThat(counts.rankedSeasonCounts(windowHours))
                .isEqualTo(counted.groupingBy { it.rankedSeasonId }.eachCount().mapValues { it.value.toLong() })
            (RANDOM_SEASON_IDS + 52).forEach { seasonId ->
                val season = counted.filter { it.rankedSeasonId == seasonId }
                val participants = season.filter { isParticipant(account = it, currentRankedSeasonId = seasonId) }
                assertSameAsDirectCount(
                    distribution = counts.rankedDistribution(rankedSeasonId = seasonId, windowHours = windowHours),
                    values = participants.map { it.rankedElo },
                    description = "경쟁전 시즌 $seasonId ${windowHours}시간",
                )
                assertThat(counts.rankedNonParticipantCount(rankedSeasonId = seasonId, windowHours = windowHours))
                    .isEqualTo((season.size - participants.size).toLong())
            }
        }
    }

    @Test
    fun `창을 줄이면 그 안의 줄만 든다`() {
        // given
        listOf(
            Duration.ZERO,
            Duration.ofDays(1).minusSeconds(1),
            Duration.ofDays(1),
            Duration.ofDays(3).minusSeconds(1),
            Duration.ofDays(3),
            Duration.ofDays(7).minusSeconds(1),
        ).forEach { sut.add(account(receivedAt = ago(it))) }

        // when
        val counts = sut.counts()

        // then
        assertThat(counts.trophyDistribution(1).denominator).isEqualTo(2)
        assertThat(counts.trophyDistribution(3).denominator).isEqualTo(4)
        assertThat(counts.trophyDistribution(7).denominator).isEqualTo(6)
        assertThat(counts.brawlerDenominators(1)).isEqualTo(mapOf(BRAWLER_A to 2L))
        assertThat(counts.brawlerDenominators(3)).isEqualTo(mapOf(BRAWLER_A to 4L))
        assertThat(counts.brawlerDenominators(7)).isEqualTo(mapOf(BRAWLER_A to 6L))
    }

    @Test
    fun `지난 시즌의 계정은 현재 시즌의 분포에 들지 않는다`() {
        // given
        sut.add(account(receivedAt = referenceAt, rankedSeasonId = 50, rankedElo = 3_300))
        sut.add(account(receivedAt = referenceAt, rankedSeasonId = 51, rankedElo = 3_100))

        // when
        val counts = sut.counts()

        // then
        assertThat(counts.rankedDistribution(rankedSeasonId = 51, windowHours = 24).countsByValue).isEqualTo(mapOf(3_100 to 1L))
        assertThat(counts.rankedDistribution(rankedSeasonId = 50, windowHours = 24).countsByValue).isEqualTo(mapOf(3_300 to 1L))
        assertThat(counts.rankedSeasonCounts(24)).isEqualTo(mapOf(50 to 1L, 51 to 1L))
    }

    @Test
    fun `그 랭크의 시작 점수에 머문 계정은 미참가로 센다`() {
        // given
        // 랭크 15 의 시작 점수는 5500 이다
        sut.add(account(receivedAt = referenceAt, rankedRank = 15, rankedElo = 5_500, highestSeasonRankedElo = 5_500))
        // 5500 은 랭크 14 의 시작 점수가 아니다
        sut.add(account(receivedAt = referenceAt, rankedRank = 14, rankedElo = 5_500, highestSeasonRankedElo = 5_500))
        // 시즌 최고가 시작 점수보다 높으면 한 판 이상 했다
        sut.add(account(receivedAt = referenceAt, rankedRank = 15, rankedElo = 5_500, highestSeasonRankedElo = 5_700))

        // when
        val counts = sut.counts()

        // then
        assertThat(counts.rankedDistribution(rankedSeasonId = 51, windowHours = 24).countsByValue).isEqualTo(mapOf(5_500 to 2L))
        assertThat(counts.rankedNonParticipantCount(rankedSeasonId = 51, windowHours = 24)).isEqualTo(1)
        assertThat(counts.rankedSeasonCounts(24)).isEqualTo(mapOf(51 to 3L))
    }

    @Test
    fun `시즌 ID 0 은 미참가다`() {
        // given
        sut.add(account(receivedAt = referenceAt, rankedSeasonId = 0, rankedRank = 0, rankedElo = 0, highestSeasonRankedElo = 0))
        sut.add(account(receivedAt = referenceAt, rankedSeasonId = 0, rankedRank = 10, rankedElo = 3_100, highestSeasonRankedElo = 3_200))

        // when
        val counts = sut.counts()

        // then
        assertThat(counts.rankedDistribution(rankedSeasonId = 0, windowHours = 24).denominator).isZero()
        assertThat(counts.rankedNonParticipantCount(rankedSeasonId = 0, windowHours = 24)).isEqualTo(2)
        assertThat(counts.rankedSeasonCounts(24)).isEqualTo(mapOf(0 to 2L))
    }

    @Test
    fun `경쟁전의 창은 시간 칸으로 가른다`() {
        // given
        listOf(
            Duration.ZERO,
            Duration.ofHours(1).minusSeconds(1),
            Duration.ofHours(1),
            Duration.ofHours(6).minusSeconds(1),
            Duration.ofHours(6),
            Duration.ofHours(24).minusSeconds(1),
            Duration.ofHours(24),
        ).forEach { sut.add(account(receivedAt = ago(it))) }
        listOf(Duration.ofMinutes(30), Duration.ofHours(7)).forEach {
            sut.add(account(receivedAt = ago(it), rankedRank = 10, rankedElo = 3_000, highestSeasonRankedElo = 3_000))
        }

        // when
        val counts = sut.counts()

        // then
        assertThat(counts.rankedDistribution(rankedSeasonId = 51, windowHours = 1).denominator).isEqualTo(2)
        assertThat(counts.rankedDistribution(rankedSeasonId = 51, windowHours = 6).denominator).isEqualTo(4)
        assertThat(counts.rankedDistribution(rankedSeasonId = 51, windowHours = 24).denominator).isEqualTo(6)
        assertThat(counts.rankedNonParticipantCount(rankedSeasonId = 51, windowHours = 1)).isEqualTo(1)
        assertThat(counts.rankedNonParticipantCount(rankedSeasonId = 51, windowHours = 6)).isEqualTo(1)
        assertThat(counts.rankedNonParticipantCount(rankedSeasonId = 51, windowHours = 24)).isEqualTo(2)
        assertThat(counts.rankedSeasonCounts(1)).isEqualTo(mapOf(51 to 3L))
        assertThat(counts.rankedSeasonCounts(24)).isEqualTo(mapOf(51 to 8L))
    }

    @Test
    fun `창 안에 줄이 없는 시즌은 시즌별 줄 수에 없다`() {
        // given
        sut.add(account(receivedAt = referenceAt, rankedSeasonId = 51))
        sut.add(account(receivedAt = ago(Duration.ofHours(30)), rankedSeasonId = 52))

        // when
        val counts = sut.counts()

        // then
        assertThat(counts.rankedSeasonCounts(24)).isEqualTo(mapOf(51 to 1L))
        assertThat(counts.rankedSeasonCounts(168)).isEqualTo(mapOf(51 to 1L, 52 to 1L))
    }

    @Test
    fun `셀 것이 없어도 분모 0 의 분포를 준다`() {
        // given
        // 아무것도 더하지 않는다

        // when
        val counts = sut.counts()

        // then
        assertThat(counts.readCount).isZero()
        assertThat(counts.notFoundCount).isZero()
        assertThat(counts.emptyAccountCount).isZero()
        assertThat(counts.trophyDistribution(7).denominator).isZero()
        assertThat(counts.trophyDistribution(7).countsByValue).isEmpty()
        assertThat(counts.trophyDistribution(7).valueAtTopPercent(50.0)).isNull()
        assertThat(counts.brawlerTrophyDistributions(7)).isEmpty()
        assertThat(counts.brawlerDenominators(7)).isEmpty()
        assertThat(counts.rankedSeasonCounts(24)).isEmpty()
        assertThat(counts.rankedDistribution(rankedSeasonId = 51, windowHours = 24).denominator).isZero()
        assertThat(counts.rankedNonParticipantCount(rankedSeasonId = 51, windowHours = 24)).isZero()
    }

    @Test
    fun `창의 길이가 범위 밖이면 던진다`() {
        // given
        val counts = sut.counts()
        val calls =
            listOf(
                { counts.trophyDistribution(0) },
                { counts.trophyDistribution(8) },
                { counts.brawlerTrophyDistributions(8) },
                { counts.brawlerDenominators(0) },
                { counts.rankedSeasonCounts(169) },
                { counts.rankedDistribution(rankedSeasonId = 51, windowHours = 0) },
                { counts.rankedNonParticipantCount(rankedSeasonId = 51, windowHours = 169) },
                { counts.sampleCountsByStratum(0) },
                { counts.sampleCountsByStratum(169) },
                { counts.weightedRankedDistribution(rankedSeasonId = 51, windowHours = 0, weights = UNIT_WEIGHTS) },
            )

        // when
        val exceptions = calls.map { call -> catchThrowableOfType(IllegalArgumentException::class.java) { call() } }

        // then
        assertThat(exceptions).doesNotContainNull()
    }

    @Test
    fun `음수 값은 셀 수 없다`() {
        // given
        val negativeTrophies = account(receivedAt = referenceAt, trophies = -1)

        // when
        val ex = catchThrowableOfType(IllegalArgumentException::class.java) { sut.add(negativeTrophies) }

        // then
        assertThat(ex).isNotNull()
    }

    @Test
    fun `센 수를 낸 뒤에는 더할 수 없다`() {
        // given
        sut.counts()

        // when
        val ex = catchThrowableOfType(IllegalStateException::class.java) { sut.add(account(receivedAt = referenceAt)) }

        // then
        assertThat(ex).isNotNull()
    }

    @Test
    fun `층마다 표본 비율이 달라도 가중한 분포는 풀의 분포와 같다`() {
        // given
        // 풀: 층 0 은 1,000명 가운데 600명이 60,000, 층 1 은 1,000명 가운데 200명이 60,000 이다. 층 1 을 다섯 배로 많이 받았다
        val sut = counter(weights(pool = mapOf(0 to 1_000L, 1 to 1_000L), sample = mapOf(0 to 100L, 1 to 500L)))
        repeat(60) { sut.add(account(collectionPlayerId = 1L, trophies = 60_000, brawlers = mapOf(BRAWLER_A to 700))) }
        repeat(40) { sut.add(account(collectionPlayerId = 1L, trophies = 10_000, brawlers = emptyMap())) }
        repeat(100) { sut.add(account(collectionPlayerId = 500_000L, trophies = 60_000, brawlers = mapOf(BRAWLER_A to 700))) }
        repeat(400) { sut.add(account(collectionPlayerId = 500_000L, trophies = 10_000, brawlers = emptyMap())) }

        // when
        val counts = sut.counts()

        // then
        val trophy = counts.weightedTrophyDistribution()
        assertThat(trophy.countsByValue).isEqualTo(mapOf(10_000 to 1_200L, 60_000 to 800L))
        assertThat(trophy.sampleCount).isEqualTo(600)
        val brawler = counts.weightedBrawlerTrophyDistributions().getValue(BRAWLER_A)
        assertThat(brawler.countsByValue).isEqualTo(mapOf(700 to 800L))
        assertThat(brawler.sampleCount).isEqualTo(160)
        assertThat(counts.trophyDistribution(7).countsByValue).isEqualTo(mapOf(10_000 to 440L, 60_000 to 160L))
    }

    @Test
    fun `가중치가 모두 1 이면 가중한 분포가 그대로 센 분포와 같다`() {
        // given
        val sut = counter(rankedWindowCapHours = 168)
        val random = Random(20261211)
        // 모아 두는 경쟁전 줄의 배열이 늘어날 만큼 넣는다
        repeat(5_000) { sut.add(randomAccount(random)) }

        // when
        val counts = sut.counts()

        // then
        assertSameDistribution(actual = counts.weightedTrophyDistribution(), expected = counts.trophyDistribution(7))
        val brawlerDistributions = counts.brawlerTrophyDistributions(7)
        val weightedBrawlerDistributions = counts.weightedBrawlerTrophyDistributions()
        assertThat(weightedBrawlerDistributions.keys).containsExactlyElementsOf(brawlerDistributions.keys)
        brawlerDistributions.forEach { (brawlerId, distribution) ->
            assertSameDistribution(actual = weightedBrawlerDistributions.getValue(brawlerId), expected = distribution)
        }
        listOf(1, 6, 24, 72, 167, 168).forEach { windowHours ->
            (RANDOM_SEASON_IDS + 52).forEach { seasonId ->
                assertSameDistribution(
                    actual =
                        counts.weightedRankedDistribution(
                            rankedSeasonId = seasonId,
                            windowHours = windowHours,
                            weights = UNIT_WEIGHTS,
                        ),
                    expected = counts.rankedDistribution(rankedSeasonId = seasonId, windowHours = windowHours),
                )
            }
        }
    }

    @Test
    fun `없는 태그와 빈 계정은 층의 표본 수에만 든다`() {
        // given
        sut.add(account())
        sut.add(account(found = false))
        sut.add(emptyAccount(receivedAt = referenceAt))

        // when
        val counts = sut.counts()

        // then
        assertThat(counts.sampleCountsByStratum(168)).isEqualTo(mapOf(0 to 3L))
        assertThat(counts.weightedTrophyDistribution().sampleCount).isEqualTo(1)
    }

    @Test
    fun `층의 표본 수는 창의 시간으로 가른다`() {
        // given
        listOf(Duration.ZERO, Duration.ofMinutes(59), Duration.ofMinutes(60)).forEach { sut.add(account(receivedAt = ago(it))) }
        // 7일 밖의 줄과 기준 시각보다 늦은 줄은 어느 창에도 들지 않는다
        sut.add(account(receivedAt = ago(Duration.ofDays(7))))
        sut.add(account(receivedAt = referenceAt.plusSeconds(1)))

        // when
        val counts = sut.counts()

        // then
        assertThat(counts.sampleCountsByStratum(1)).isEqualTo(mapOf(0 to 2L))
        assertThat(counts.sampleCountsByStratum(2)).isEqualTo(mapOf(0 to 3L))
        assertThat(counts.sampleCountsByStratum(168)).isEqualTo(mapOf(0 to 3L))
    }

    @Test
    fun `창 안에 줄이 없는 층은 층의 표본 수에 없다`() {
        // given
        val sut = counter(weights(pool = mapOf(0 to 100L, 2 to 100L), sample = mapOf(0 to 1L, 2 to 1L)))
        sut.add(account(collectionPlayerId = 1L, receivedAt = ago(Duration.ofHours(2))))
        sut.add(account(collectionPlayerId = 1_000_000L, receivedAt = referenceAt))

        // when
        val counts = sut.counts()

        // then
        assertThat(counts.sampleCountsByStratum(1)).isEqualTo(mapOf(2 to 1L))
        assertThat(counts.sampleCountsByStratum(3)).isEqualTo(mapOf(0 to 1L, 2 to 1L))
    }

    @Test
    fun `경쟁전은 넘겨받은 창과 가중치로 센다`() {
        // given
        val weights = weights(pool = mapOf(0 to 300L, 1 to 1_000L), sample = mapOf(0 to 100L, 1 to 100L))
        val sut = counter(weights)
        sut.add(account(collectionPlayerId = 1L, receivedAt = referenceAt, rankedElo = 3_100))
        sut.add(account(collectionPlayerId = 1L, receivedAt = ago(Duration.ofHours(2)), rankedElo = 3_100))
        sut.add(account(collectionPlayerId = 500_000L, receivedAt = referenceAt, rankedElo = 4_000))
        sut.add(account(collectionPlayerId = 1L, receivedAt = referenceAt, rankedSeasonId = 50))
        // 랭크 10 의 시작 점수에 머문 미참가 계정이다
        sut.add(account(collectionPlayerId = 1L, receivedAt = referenceAt, rankedElo = 3_000, highestSeasonRankedElo = 3_000))

        // when
        val counts = sut.counts()

        // then
        val oneHour = counts.weightedRankedDistribution(rankedSeasonId = 51, windowHours = 1, weights = weights)
        assertThat(oneHour.countsByValue).isEqualTo(mapOf(3_100 to 3L, 4_000 to 10L))
        assertThat(oneHour.denominator).isEqualTo(13)
        assertThat(oneHour.sampleCount).isEqualTo(2)
        val threeHours = counts.weightedRankedDistribution(rankedSeasonId = 51, windowHours = 3, weights = weights)
        assertThat(threeHours.countsByValue).isEqualTo(mapOf(3_100 to 6L, 4_000 to 10L))
        assertThat(threeHours.denominator).isEqualTo(16)
        assertThat(threeHours.sampleCount).isEqualTo(3)
    }

    @Test
    fun `모아 두는 경쟁전 줄의 배열이 늘어나도 줄마다 제 층의 가중치로 센다`() {
        // given
        val weights = weights(pool = mapOf(0 to 500L, 1 to 2_200L), sample = mapOf(0 to 100L, 1 to 1_100L))
        val sut = counter(weights)
        // 배열의 처음 크기는 1,024줄이다. 층 1 을 먼저 넣어, 늘어날 때 옮겨 담는 줄이 모두 층 1 이게 한다
        repeat(1_100) { sut.add(account(collectionPlayerId = 500_000L, rankedElo = 4_000)) }
        repeat(100) { sut.add(account(collectionPlayerId = 1L, rankedElo = 3_100)) }

        // when
        val ranked = sut.counts().weightedRankedDistribution(rankedSeasonId = 51, windowHours = 1, weights = weights)

        // then
        // 층 0 의 가중치는 5, 층 1 은 2 다
        assertThat(ranked.countsByValue).isEqualTo(mapOf(3_100 to 500L, 4_000 to 2_200L))
        assertThat(ranked.denominator).isEqualTo(2_700)
        assertThat(ranked.sampleCount).isEqualTo(1_200)
    }

    @Test
    fun `트로피 창 밖의 줄은 가중한 트로피에 들지 않는다`() {
        // given
        val sut = counter(trophyWindowDays = 3)
        sut.add(account(receivedAt = ago(Duration.ofDays(2)), brawlers = mapOf(BRAWLER_A to 500)))
        sut.add(account(receivedAt = ago(Duration.ofDays(4)), brawlers = mapOf(BRAWLER_A to 500, BRAWLER_B to 500)))

        // when
        val counts = sut.counts()

        // then
        assertThat(counts.weightedTrophyDistribution().sampleCount).isEqualTo(1)
        assertThat(counts.weightedBrawlerTrophyDistributions().mapValues { it.value.sampleCount }).isEqualTo(mapOf(BRAWLER_A to 1L))
    }

    @Test
    fun `상한보다 긴 경쟁전 창은 가중해 셀 수 없다`() {
        // given
        val counts = counter(rankedWindowCapHours = 24).counts()

        // when
        val ex =
            catchThrowableOfType(IllegalArgumentException::class.java) {
                counts.weightedRankedDistribution(rankedSeasonId = 51, windowHours = 25, weights = UNIT_WEIGHTS)
            }

        // then
        assertThat(ex).isNotNull()
    }

    @Test
    fun `창의 설정이 범위 밖이면 만들 수 없다`() {
        // given
        val calls =
            listOf(
                { counter(trophyWindowDays = 0) },
                { counter(trophyWindowDays = 8) },
                { counter(rankedWindowCapHours = 0) },
                { counter(rankedWindowCapHours = 169) },
            )

        // when
        val exceptions = calls.map { call -> catchThrowableOfType(IllegalArgumentException::class.java) { call() } }

        // then
        assertThat(exceptions).doesNotContainNull()
    }

    private fun counter(
        trophyWeights: PlayerPercentileWeights = UNIT_WEIGHTS,
        trophyWindowDays: Int = 7,
        rankedWindowCapHours: Int = 24,
    ) = PlayerPercentileCounter(
        referenceAt = referenceAt,
        trophyWindowDays = trophyWindowDays,
        rankedWindowCapHours = rankedWindowCapHours,
        trophyWeights = trophyWeights,
    )

    private fun weights(
        pool: Map<Int, Long>,
        sample: Map<Int, Long>,
    ) = PlayerPercentileWeights.of(poolCounts = pool, sampleCounts = sample)

    private fun ago(age: Duration): Instant = referenceAt.minus(age)

    private fun account(
        collectionPlayerId: Long = 1L,
        receivedAt: Instant = referenceAt,
        found: Boolean = true,
        trophies: Int = 30_000,
        brawlers: Map<Long, Int> = mapOf(BRAWLER_A to 500),
        rankedSeasonId: Int = 51,
        rankedRank: Int = 10,
        rankedElo: Int = 3_100,
        highestSeasonRankedElo: Int = 3_200,
    ) = PlayerPercentileAccount(
        collectionPlayerId = collectionPlayerId,
        receivedAt = receivedAt,
        found = found,
        trophies = trophies,
        highestTrophies = trophies + 1_000,
        expLevel = 100,
        brawlerCount = brawlers.size,
        victories3vs3 = 1_000,
        victoriesSolo = 100,
        victoriesDuo = 100,
        rankedSeasonId = rankedSeasonId,
        rankedRank = rankedRank,
        rankedElo = rankedElo,
        highestSeasonRankedElo = highestSeasonRankedElo,
        trophiesByBrawlerId = brawlers,
    )

    private fun emptyAccount(
        receivedAt: Instant,
        found: Boolean = true,
    ) = PlayerPercentileAccount(
        collectionPlayerId = 1L,
        receivedAt = receivedAt,
        found = found,
        trophies = 0,
        highestTrophies = 0,
        expLevel = 1,
        brawlerCount = 1,
        victories3vs3 = 0,
        victoriesSolo = 0,
        victoriesDuo = 0,
        rankedSeasonId = 0,
        rankedRank = 0,
        rankedElo = 0,
        highestSeasonRankedElo = 0,
        trophiesByBrawlerId = mapOf(BRAWLER_A to 0),
    )

    /** 창 경계 · 기준 시각 뒤 · 없는 태그 · 빈 계정 · 가진 채 0 · 시작 점수에 머문 계정이 고루 섞인 계정. */
    private fun randomAccount(random: Random): PlayerPercentileAccount {
        // 기준 시각 1시간 뒤부터 8일 전까지. 초 아래 자리도 흔든다
        val receivedAt = referenceAt.minusSeconds(random.nextLong(-3_600L, 8L * 86_400 + 1)).plusNanos(random.nextLong(0, 1_000_000_000))
        return when (random.nextInt(20)) {
            0 -> emptyAccount(receivedAt = receivedAt)
            1 -> account(receivedAt = receivedAt, found = false)
            else -> {
                val rankedRank = random.nextInt(1, 23)
                val startElo = RankedParticipationPolicy.START_ELO_BY_RANK[rankedRank]
                val rankedElo = if (startElo != null && random.nextBoolean()) startElo else random.nextInt(0, 12_000)
                account(
                    receivedAt = receivedAt,
                    // 같은 값이 겹치게 좁은 범위와, 배열이 늘어나게 넓은 범위를 섞는다
                    trophies = if (random.nextBoolean()) random.nextInt(0, 50) else random.nextInt(0, 150_000),
                    brawlers =
                        RANDOM_BRAWLER_IDS
                            .filter { random.nextInt(10) < 7 }
                            .associateWith { if (random.nextInt(10) < 2) 0 else random.nextInt(0, 60) },
                    rankedSeasonId = RANDOM_SEASON_IDS.random(random),
                    rankedRank = rankedRank,
                    rankedElo = rankedElo,
                    highestSeasonRankedElo = if (random.nextBoolean()) rankedElo else rankedElo + random.nextInt(1, 500),
                )
            }
        }
    }

    private fun inWindow(
        account: PlayerPercentileAccount,
        window: Duration,
    ): Boolean {
        val age = Duration.between(account.receivedAt, referenceAt)
        return !age.isNegative && age < window
    }

    private fun countable(account: PlayerPercentileAccount): Boolean = account.found && !isEmpty(account)

    private fun isEmpty(account: PlayerPercentileAccount): Boolean =
        PlayerEmptyAccountPolicy.isEmpty(
            trophies = account.trophies,
            highestTrophies = account.highestTrophies,
            expLevel = account.expLevel,
            brawlerCount = account.brawlerCount,
            victories3vs3 = account.victories3vs3,
            victoriesSolo = account.victoriesSolo,
            victoriesDuo = account.victoriesDuo,
        )

    private fun isParticipant(
        account: PlayerPercentileAccount,
        currentRankedSeasonId: Int,
    ): Boolean =
        RankedParticipationPolicy.isParticipant(
            rankedSeasonId = account.rankedSeasonId,
            currentRankedSeasonId = currentRankedSeasonId,
            rankedRank = account.rankedRank,
            rankedElo = account.rankedElo,
            highestSeasonRankedElo = account.highestSeasonRankedElo,
        )

    private fun assertSameDistribution(
        actual: PlayerPercentileDistribution,
        expected: PlayerPercentileDistribution,
    ) {
        assertThat(actual.countsByValue).isEqualTo(expected.countsByValue)
        assertThat(actual.sampleCount).isEqualTo(expected.denominator)
    }

    /** 분포의 분모와, 나온 값과 그 이웃 값마다 같거나 높은 수가 값을 그대로 센 수와 같은지 본다. */
    private fun assertSameAsDirectCount(
        distribution: PlayerPercentileDistribution,
        values: List<Int>,
        description: String,
    ) {
        assertThat(distribution.denominator).`as`(description).isEqualTo(values.size.toLong())
        val probes = values.flatMap { listOf(it - 1, it, it + 1) }.toSet() + 0
        probes.forEach { probe ->
            assertThat(distribution.atOrAboveCount(probe))
                .`as`("$description, 값 $probe")
                .isEqualTo(values.count { it >= probe }.toLong())
        }
    }

    companion object {
        private const val BRAWLER_A = 16_000_000L
        private const val BRAWLER_B = 16_000_001L
        private val RANDOM_BRAWLER_IDS = (16_000_000L..16_000_009L).toList()
        private val RANDOM_SEASON_IDS = listOf(0, 50, 51)
        private val UNIT_WEIGHTS = PlayerPercentileWeights.of(poolCounts = mapOf(0 to 1L), sampleCounts = mapOf(0 to 1L))
    }
}
