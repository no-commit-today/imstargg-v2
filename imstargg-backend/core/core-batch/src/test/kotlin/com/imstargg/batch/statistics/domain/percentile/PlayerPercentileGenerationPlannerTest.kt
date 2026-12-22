package com.imstargg.batch.statistics.domain.percentile

import com.imstargg.core.enums.PlayerPercentile
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.catchThrowableOfType
import org.junit.jupiter.api.Test
import org.junit.jupiter.params.ParameterizedTest
import org.junit.jupiter.params.provider.CsvSource
import java.time.Duration
import java.time.Instant

class PlayerPercentileGenerationPlannerTest {
    private val referenceAt = Instant.parse("2026-12-11T00:00:00Z")
    private val counter = counter()
    private val sut = PlayerPercentileGenerationPlanner

    @Test
    fun `현재 시즌은 24시간 안의 줄에서 가장 큰 시즌 ID 다`() {
        // given
        // 상한을 48시간으로 두어, 현재 시즌을 고르는 24시간이 경쟁전 창의 상한과 따로임을 본다
        val counter = counter(rankedWindowCapHours = 48)
        addRanked(counter = counter, age = Duration.ZERO, rankedSeasonId = 50)
        addRanked(counter = counter, age = Duration.ofHours(23), rankedSeasonId = 51)
        addRanked(counter = counter, age = Duration.ofHours(30), rankedSeasonId = 52)
        val record = mapOf(50 to ago(Duration.ofDays(60)), 51 to ago(Duration.ofDays(10)), 52 to ago(Duration.ofDays(2)))

        // when
        val draft = plan(firstSeenAtBySeasonId = record, counts = counter.counts(), rankedWindowCapHours = 48)

        // then
        assertThat(draft.rankedWindow?.rankedSeasonId).isEqualTo(51)
    }

    @Test
    fun `시즌 ID 0 뿐이면 경쟁전을 내지 않는다`() {
        // given
        addRanked(age = Duration.ZERO, rankedSeasonId = 0, rankedRank = 0, rankedElo = 0, highestSeasonRankedElo = 0)
        addRanked(age = Duration.ofHours(1), rankedSeasonId = 0, rankedRank = 10, rankedElo = 3_100, highestSeasonRankedElo = 3_200)

        // when
        val draft = plan(firstSeenAtBySeasonId = mapOf(51 to ago(Duration.ofDays(10))))

        // then
        assertThat(draft.rankedWindow).isNull()
        assertThat(draft.ranked).isNull()
        assertThat(draft.trophy.denominator).isEqualTo(2)
    }

    @Test
    fun `처음 본 시즌은 나이 0 으로 시작한다`() {
        // given
        addRanked(age = Duration.ZERO)
        // 분모가 하한에 못 미쳐도 나이 0 의 창은 1시간에서 멈춘다
        addRanked(age = Duration.ofMinutes(90))
        val recordedAt = ago(Duration.ofDays(30))

        // when
        val draft = plan(firstSeenAtBySeasonId = mapOf(50 to recordedAt))

        // then
        assertThat(draft.rankedWindow).isEqualTo(
            PlayerPercentileRankedWindow(
                rankedSeasonId = 51,
                firstSeenAt = referenceAt,
                seasonAgeHours = 0,
                windowHours = 1,
                firstSeen = true,
            ),
        )
        assertThat(draft.ranked?.denominator).isEqualTo(1)
    }

    @Test
    fun `기록이 하나도 없던 첫 실행의 시즌은 창이 상한이다`() {
        // given
        addRanked(age = Duration.ZERO)
        addRanked(age = Duration.ofHours(23))
        addRanked(age = Duration.ofHours(24))

        // when
        val firstRun = plan(firstSeenAtBySeasonId = emptyMap())
        // 다음 실행은 그 시즌을 처음 보인 때를 모르는 것(null)으로 적은 기록을 받는다
        val nextRun = plan(firstSeenAtBySeasonId = mapOf(51 to null))

        // then
        assertThat(firstRun.rankedWindow).isEqualTo(
            PlayerPercentileRankedWindow(
                rankedSeasonId = 51,
                firstSeenAt = null,
                seasonAgeHours = null,
                windowHours = 24,
                firstSeen = true,
            ),
        )
        assertThat(firstRun.ranked?.denominator).isEqualTo(2)
        assertThat(nextRun.rankedWindow).isEqualTo(
            PlayerPercentileRankedWindow(
                rankedSeasonId = 51,
                firstSeenAt = null,
                seasonAgeHours = null,
                windowHours = 24,
                firstSeen = false,
            ),
        )
    }

    @ParameterizedTest
    @CsvSource("4, 1", "5, 2", "24, 6", "96, 24", "240, 24")
    fun `시즌 나이에 따라 창이 넓어진다`(
        seasonAgeHours: Long,
        expectedWindowHours: Int,
    ) {
        // given
        // 첫 시간 칸에 하한만큼 두어 넓히지 않게 한다
        addRanked(age = Duration.ZERO, count = PlayerPercentile.MIN_DENOMINATOR.toInt())
        val firstSeenAt = ago(Duration.ofHours(seasonAgeHours))

        // when
        val draft = plan(firstSeenAtBySeasonId = mapOf(51 to firstSeenAt))

        // then
        assertThat(draft.rankedWindow).isEqualTo(
            PlayerPercentileRankedWindow(
                rankedSeasonId = 51,
                firstSeenAt = firstSeenAt,
                seasonAgeHours = seasonAgeHours,
                windowHours = expectedWindowHours,
                firstSeen = false,
            ),
        )
    }

    @Test
    fun `분모가 하한에 못 미치면 한 시간씩 넓힌다`() {
        // given
        // 나이 4시간의 창은 1시간에서 시작하고 4시간까지 넓힐 수 있다
        addRanked(age = Duration.ofMinutes(30), count = 400)
        addRanked(age = Duration.ofMinutes(90), count = 400)
        addRanked(age = Duration.ofMinutes(150), count = 400)
        addRanked(age = Duration.ofMinutes(210), count = 400)

        // when
        val draft = plan(firstSeenAtBySeasonId = mapOf(51 to ago(Duration.ofHours(4))))

        // then
        assertThat(draft.rankedWindow?.windowHours).isEqualTo(3)
        assertThat(draft.ranked?.denominator).isEqualTo(1_200)
    }

    @Test
    fun `창을 넓힐지는 가중한 수가 아니라 표본의 참가자 수로 정한다`() {
        // given
        // 1시간 안의 참가자는 999명이다. 가중치 10 을 곱하면 9,990명이라 하한을 넘지만 창은 넓어져야 한다
        addRanked(age = Duration.ZERO, count = 999)
        addRanked(age = Duration.ofMinutes(90))
        val requestedHours = mutableListOf<Int>()

        // when
        val draft =
            plan(firstSeenAtBySeasonId = mapOf(51 to ago(Duration.ofHours(4)))) { windowHours ->
                requestedHours += windowHours
                weights(pool = mapOf(0 to 1_000L), sample = mapOf(0 to 100L))
            }

        // then
        assertThat(draft.rankedWindow?.windowHours).isEqualTo(2)
        assertThat(requestedHours).containsExactly(2)
        assertThat(draft.ranked?.sampleCount).isEqualTo(1_000)
        assertThat(draft.ranked?.denominator).isEqualTo(10_000)
    }

    @Test
    fun `현재 시즌이 없으면 경쟁전의 가중치도 없다`() {
        // given
        addRanked(age = Duration.ZERO, rankedSeasonId = 0, rankedRank = 0, rankedElo = 0, highestSeasonRankedElo = 0)
        val requestedHours = mutableListOf<Int>()

        // when
        val draft =
            plan { windowHours ->
                requestedHours += windowHours
                UNIT_WEIGHTS
            }

        // then
        assertThat(draft.rankedWindow).isNull()
        assertThat(draft.rankedWeights).isNull()
        assertThat(requestedHours).isEmpty()
    }

    @Test
    fun `넓혀도 시즌이 처음 보인 때를 넘지 않는다`() {
        // given
        addRanked(age = Duration.ofMinutes(30), count = 400)
        addRanked(age = Duration.ofMinutes(90), count = 400)
        addRanked(age = Duration.ofMinutes(150), count = 400)

        // when
        val draft = plan(firstSeenAtBySeasonId = mapOf(51 to ago(Duration.ofHours(2))))

        // then
        assertThat(draft.rankedWindow?.seasonAgeHours).isEqualTo(2)
        assertThat(draft.rankedWindow?.windowHours).isEqualTo(2)
        assertThat(draft.ranked?.denominator).isEqualTo(800)
    }

    @Test
    fun `시즌 나이는 시간 단위로 올린다`() {
        // given
        addRanked(age = Duration.ZERO, count = 400)
        addRanked(age = Duration.ofMinutes(160), rankedElo = 4_000)
        addRanked(age = Duration.ofMinutes(190), count = 400)

        // when
        val draft = plan(firstSeenAtBySeasonId = mapOf(51 to ago(Duration.ofMinutes(150))))

        // then
        // 2시간 30분을 3시간으로 올려, 2시간 40분 전에 받은 줄이 든 시간 칸까지 넓힌다
        assertThat(draft.rankedWindow?.seasonAgeHours).isEqualTo(3)
        assertThat(draft.rankedWindow?.windowHours).isEqualTo(3)
        assertThat(draft.ranked?.countsByValue).isEqualTo(mapOf(3_100 to 400L, 4_000 to 1L))
    }

    @Test
    fun `넓혀도 상한을 넘지 않는다`() {
        // given
        // 나이 이틀의 창은 12시간에서 시작하고 상한 24시간까지 넓힐 수 있다
        addRanked(age = Duration.ZERO)
        addRanked(age = Duration.ofHours(24))
        addRanked(age = Duration.ofHours(30))

        // when
        val draft = plan(firstSeenAtBySeasonId = mapOf(51 to ago(Duration.ofDays(2))))

        // then
        assertThat(draft.rankedWindow?.seasonAgeHours).isEqualTo(48)
        assertThat(draft.rankedWindow?.windowHours).isEqualTo(24)
        assertThat(draft.ranked?.denominator).isEqualTo(1)
    }

    @Test
    fun `지난 시즌의 계정은 분포에 없다`() {
        // given
        addRanked(age = Duration.ZERO, rankedSeasonId = 51, rankedElo = 3_100)
        addRanked(age = Duration.ZERO, rankedSeasonId = 50, rankedElo = 5_000)

        // when
        val draft = plan(firstSeenAtBySeasonId = mapOf(50 to ago(Duration.ofDays(60)), 51 to ago(Duration.ofDays(10))))

        // then
        assertThat(draft.rankedWindow?.rankedSeasonId).isEqualTo(51)
        assertThat(draft.ranked?.countsByValue).isEqualTo(mapOf(3_100 to 1L))
    }

    @Test
    fun `트로피와 브롤러의 분포는 트로피 창의 것이다`() {
        // given
        val counter = counter(trophyWindowDays = 3)
        counter.add(
            account(
                receivedAt = ago(Duration.ofDays(3).minusSeconds(1)),
                trophies = 100,
                brawlers = mapOf(BRAWLER_A to 10),
            ),
        )
        counter.add(
            account(
                receivedAt = ago(Duration.ofDays(3)),
                trophies = 200,
                brawlers = mapOf(BRAWLER_A to 20, BRAWLER_B to 30),
            ),
        )

        // when
        val draft = plan(firstSeenAtBySeasonId = emptyMap(), counts = counter.counts())

        // then
        assertThat(draft.trophyWindowHours).isEqualTo(72)
        assertThat(draft.trophy.countsByValue).isEqualTo(mapOf(100 to 1L))
        assertThat(draft.brawlerTrophies.mapValues { it.value.countsByValue }).isEqualTo(mapOf(BRAWLER_A to mapOf(10 to 1L)))
    }

    @Test
    fun `트로피와 브롤러의 분포는 층의 가중치로 센 것이다`() {
        // given
        val trophyWeights = weights(pool = mapOf(0 to 300L), sample = mapOf(0 to 100L))
        val counter = counter(trophyWeights = trophyWeights)
        counter.add(account(receivedAt = referenceAt, trophies = 100, brawlers = mapOf(BRAWLER_A to 10)))

        // when
        val draft = plan(counts = counter.counts())

        // then
        assertThat(draft.trophyWeights).isSameAs(trophyWeights)
        assertThat(draft.trophy.countsByValue).isEqualTo(mapOf(100 to 3L))
        assertThat(draft.trophy.sampleCount).isEqualTo(1)
        assertThat(draft.brawlerTrophies.mapValues { it.value.countsByValue }).isEqualTo(mapOf(BRAWLER_A to mapOf(10 to 3L)))
    }

    @Test
    fun `셀 것이 없어도 초안이 나온다`() {
        // given
        // 아무것도 더하지 않는다

        // when
        val draft = plan(firstSeenAtBySeasonId = emptyMap())

        // then
        assertThat(draft.referenceAt).isEqualTo(referenceAt)
        assertThat(draft.trophyWindowHours).isEqualTo(168)
        assertThat(draft.trophy.denominator).isZero()
        assertThat(draft.brawlerTrophies).isEmpty()
        assertThat(draft.rankedWindow).isNull()
        assertThat(draft.ranked).isNull()
    }

    @Test
    fun `기록의 처음 보인 때가 기준 시각보다 늦으면 나이 0 이다`() {
        // given
        // 겹친 실행에서 다른 실행이 더 늦은 기준 시각으로 시즌을 먼저 적었다
        addRanked(age = Duration.ZERO)
        val recordedAt = referenceAt.plus(Duration.ofHours(1))

        // when
        val draft = plan(firstSeenAtBySeasonId = mapOf(51 to recordedAt))

        // then
        assertThat(draft.rankedWindow).isEqualTo(
            PlayerPercentileRankedWindow(
                rankedSeasonId = 51,
                firstSeenAt = recordedAt,
                seasonAgeHours = 0,
                windowHours = 1,
                firstSeen = false,
            ),
        )
    }

    @Test
    fun `설정값이 범위 밖이면 던진다`() {
        // given
        val counts = counter.counts()
        val calls =
            listOf(
                { plan(counts = counts, rankedWindowDivisor = 0) },
                { plan(counts = counts, rankedWindowCapHours = 0) },
                { plan(counts = counts, rankedWindowCapHours = PlayerPercentileCounter.MAX_RANKED_WINDOW_HOURS + 1) },
            )

        // when
        val exceptions = calls.map { call -> catchThrowableOfType(IllegalArgumentException::class.java) { call() } }

        // then
        assertThat(exceptions).doesNotContainNull()
    }

    private fun plan(
        firstSeenAtBySeasonId: Map<Int, Instant?> = emptyMap(),
        counts: PlayerPercentileCounts = counter.counts(),
        rankedWindowDivisor: Int = 4,
        rankedWindowCapHours: Int = 24,
        rankedWeightsOf: (windowHours: Int) -> PlayerPercentileWeights = { UNIT_WEIGHTS },
    ): PlayerPercentileGenerationDraft =
        sut.plan(
            referenceAt = referenceAt,
            counts = counts,
            firstSeenAtBySeasonId = firstSeenAtBySeasonId,
            rankedWindowDivisor = rankedWindowDivisor,
            rankedWindowCapHours = rankedWindowCapHours,
            rankedWeightsOf = rankedWeightsOf,
        )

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

    /** 경쟁전 줄을 [count] 개 더한다. 기본값은 시즌 51 에 참가한 계정이다(랭크 10 의 시작 점수는 3,000). */
    private fun addRanked(
        age: Duration,
        count: Int = 1,
        rankedSeasonId: Int = 51,
        rankedRank: Int = 10,
        rankedElo: Int = 3_100,
        highestSeasonRankedElo: Int = rankedElo + 100,
        counter: PlayerPercentileCounter = this.counter,
    ) {
        repeat(count) {
            counter.add(
                account(
                    receivedAt = ago(age),
                    rankedSeasonId = rankedSeasonId,
                    rankedRank = rankedRank,
                    rankedElo = rankedElo,
                    highestSeasonRankedElo = highestSeasonRankedElo,
                ),
            )
        }
    }

    private fun account(
        receivedAt: Instant,
        trophies: Int = 30_000,
        brawlers: Map<Long, Int> = mapOf(BRAWLER_A to 500),
        rankedSeasonId: Int = 51,
        rankedRank: Int = 10,
        rankedElo: Int = 3_100,
        highestSeasonRankedElo: Int = 3_200,
    ) = PlayerPercentileAccount(
        collectionPlayerId = 1L,
        receivedAt = receivedAt,
        found = true,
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

    companion object {
        private const val BRAWLER_A = 16_000_000L
        private const val BRAWLER_B = 16_000_001L
        private val UNIT_WEIGHTS = PlayerPercentileWeights.of(poolCounts = mapOf(0 to 1L), sampleCounts = mapOf(0 to 1L))
    }
}
