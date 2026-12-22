package com.imstargg.batch.statistics.implement.percentile

import com.imstargg.batch.statistics.domain.percentile.PlayerPercentileAccount
import com.imstargg.batch.statistics.domain.percentile.PlayerPercentileCounter
import com.imstargg.batch.statistics.domain.percentile.PlayerPercentileGenerationPlanner
import com.imstargg.batch.statistics.domain.percentile.PlayerPercentileStratum
import com.imstargg.batch.statistics.domain.percentile.PlayerPercentileWeights
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import java.time.Duration
import java.time.Instant

class PlayerPercentileSummaryTest {
    private val referenceAt = Instant.parse("2026-12-11T00:00:00Z")
    private val properties = PlayerPercentileProperties()
    private val counter = counterOf(trophyWeights = UNIT_WEIGHTS)
    private val sut = PlayerPercentileSummary

    @Test
    fun `갈래 아홉 줄을 차례로 낸다`() {
        // given
        add(
            account(
                age = Duration.ofMinutes(30),
                trophies = 30_000,
                brawlers = mapOf(BRAWLER_A to 500, BRAWLER_B to 1_000),
                rankedElo = 4_600,
            ),
        )
        // 시작 점수(랭크 10 은 3,000)이면서 시즌 최고와 같아 미참가다
        add(
            account(
                age = Duration.ofHours(2),
                trophies = 10_000,
                brawlers = mapOf(BRAWLER_A to 1_500),
                rankedElo = 3_000,
                highestSeasonRankedElo = 3_000,
            ),
        )
        add(account(age = Duration.ofHours(5), trophies = 50_000, brawlers = mapOf(BRAWLER_A to 800), rankedRank = 18, rankedElo = 7_600))
        add(
            account(
                age = Duration.ofHours(12),
                trophies = 80_000,
                brawlers = mapOf(BRAWLER_A to 1_200),
                rankedSeasonId = 0,
                rankedRank = 0,
                rankedElo = 0,
                highestSeasonRankedElo = 0,
            ),
        )
        add(account(age = Duration.ofDays(4), trophies = 20_000, brawlers = mapOf(BRAWLER_A to 100), rankedSeasonId = 50))
        val sync =
            sync(
                previousSyncedReceivedAt = referenceAt.minus(Duration.ofHours(1)),
                syncedReceivedAt = referenceAt,
                foundCount = 17,
                notFoundCount = 1,
                emptyAccountCount = 2,
                brawlerCountSum = 1_000,
            )
        val recount = recount(firstSeenAtBySeasonId = mapOf(51 to referenceAt.minus(Duration.ofHours(10))))

        // when
        val lines = sut.lines(sync = sync, recount = recount)

        // then
        assertThat(lines).containsExactly(
            "[playerPercentileJob] 옮기기 read=20 inserted=3 updated=15 skipped=2 " +
                "previousCheckpoint=2026-12-10T23:00:00Z checkpoint=2026-12-11T00:00:00Z elapsedMs=1500",
            // 1,000 ÷ 17 = 58.8 은 정수로 내린다
            "[playerPercentileJob] 옮긴 구성 found=17 notFound=1 emptyAccount=2 averageBrawlerCount=58",
            "[playerPercentileJob] 다시 세기 generation=7 referenceAt=2026-12-11T00:00:00Z read=5 elapsedMs=3000 " +
                "trophyDenominator=5 rankedDenominator=2 brawlerCount=2 minBrawlerDenominator=1 maxBrawlerDenominator=5 " +
                "distributionValueCount=12 trophySampleCount=5 rankedSampleCount=2 minBrawlerSampleCount=1",
            "[playerPercentileJob] 가중 trophyStrata=1 trophyGroups=1 trophyMinGroupSample=1 trophyMinWeight=1.00 trophyMaxWeight=1.00 " +
                "rankedGroups=1 rankedMinGroupSample=1 rankedMinWeight=1.00 rankedMaxWeight=1.00 " +
                "unweighted50000=40.0000 weighted50000=40.0000 unweighted100000=0.0000 weighted100000=0.0000 countElapsedMs=40",
            // 표본의 참가자가 하한에 못 미쳐 창이 시즌 나이(10시간)까지 넓어졌다
            "[playerPercentileJob] 경쟁전 seasonCounts=0:1,51:3 participants=2 nonParticipants=1 currentSeason=51 " +
                "seasonAgeHours=10 windowHours=10",
            "[playerPercentileJob] 분위수 trophyMedian=30000 trophyTop10=80000 trophyTop1=80000 " +
                "rankedMedian=7600 rankedTop10=7600 rankedTop1=7600",
            "[playerPercentileJob] 경쟁전 창별 " +
                "1h.participants=1 1h.ranked3000=100.0000 1h.ranked4500=100.0000 1h.ranked6000=0.0000 1h.ranked7500=0.0000 " +
                "3h.participants=1 3h.ranked3000=100.0000 3h.ranked4500=100.0000 3h.ranked6000=0.0000 3h.ranked7500=0.0000 " +
                "6h.participants=2 6h.ranked3000=100.0000 6h.ranked4500=100.0000 6h.ranked6000=50.0000 6h.ranked7500=50.0000 " +
                "12h.participants=2 12h.ranked3000=100.0000 12h.ranked4500=100.0000 12h.ranked6000=50.0000 12h.ranked7500=50.0000 " +
                "24h.participants=2 24h.ranked3000=100.0000 24h.ranked4500=100.0000 24h.ranked6000=50.0000 24h.ranked7500=50.0000 " +
                "72h.participants=2 72h.ranked3000=100.0000 72h.ranked4500=100.0000 72h.ranked6000=50.0000 72h.ranked7500=50.0000 " +
                "168h.participants=2 168h.ranked3000=100.0000 168h.ranked4500=100.0000 168h.ranked6000=50.0000 " +
                "168h.ranked7500=50.0000",
            "[playerPercentileJob] 트로피 창별 " +
                "1d.trophyDenominator=4 1d.trophyMedian=50000 1d.trophyTop10=80000 1d.trophyTop1=80000 1d.minBrawlerDenominator=1 " +
                "3d.trophyDenominator=4 3d.trophyMedian=50000 3d.trophyTop10=80000 3d.trophyTop1=80000 3d.minBrawlerDenominator=1 " +
                "7d.trophyDenominator=5 7d.trophyMedian=30000 7d.trophyTop10=80000 7d.trophyTop1=80000 7d.minBrawlerDenominator=1",
            "[playerPercentileJob] 표기 흔들림 " +
                "trophy10000=5/5:100.0000 trophy30000=3/5:60.0000 trophy50000=2/5:40.0000 trophy80000=1/5:20.0000 " +
                "ranked3000=2/2:100.0000 ranked4500=2/2:100.0000 ranked6000=1/2:50.0000 ranked7500=1/2:50.0000 " +
                "maxBrawler=16000000 minBrawler=16000001 " +
                "maxBrawler500=4/5:80.0000 maxBrawler1000=2/5:40.0000 maxBrawler1500=1/5:20.0000 " +
                "minBrawler500=1/1:100.0000 minBrawler1000=1/1:100.0000 minBrawler1500=0/1:0.0000",
        )
    }

    @Test
    fun `가중한 백분위와 그대로 센 백분위를 함께 적는다`() {
        // given
        val counter = counterOf(trophyWeights = TWO_STRATA_WEIGHTS)
        counter.add(account(age = Duration.ZERO, stratum = 0, trophies = 60_000))
        counter.add(account(age = Duration.ZERO, stratum = 1, trophies = 10_000))
        // 층 1 의 표본이 적어 한 묶음이 된다. 500 ÷ 300 = 1.666… 은 둘째 자리로 반올림한다
        val rankedWeights =
            PlayerPercentileWeights.of(poolCounts = mapOf(0 to 480L, 1 to 20L), sampleCounts = mapOf(0 to 290L, 1 to 10L))

        // when
        val lines = sut.lines(sync = sync(), recount = recount(counter = counter, rankedWeights = rankedWeights))

        // then
        assertThat(lineOf(lines = lines, name = "가중")).isEqualTo(
            "[playerPercentileJob] 가중 trophyStrata=2 trophyGroups=2 trophyMinGroupSample=100 trophyMinWeight=1.00 trophyMaxWeight=3.00 " +
                "rankedGroups=1 rankedMinGroupSample=300 rankedMinWeight=1.67 rankedMaxWeight=1.67 " +
                "unweighted50000=50.0000 weighted50000=75.0000 unweighted100000=0.0000 weighted100000=0.0000 countElapsedMs=40",
        )
    }

    @Test
    fun `세대의 분모는 가중한 수이고 표본 수와 참가자 수는 그대로 센 수다`() {
        // given
        val counter = counterOf(trophyWeights = TWO_STRATA_WEIGHTS)
        counter.add(account(age = Duration.ZERO, stratum = 0, brawlers = mapOf(BRAWLER_A to 500, BRAWLER_B to 500)))
        counter.add(account(age = Duration.ZERO, stratum = 0, rankedElo = 3_000, highestSeasonRankedElo = 3_000))
        counter.add(account(age = Duration.ZERO, stratum = 1))

        // when
        val lines = sut.lines(sync = sync(), recount = recount(counter = counter, rankedWeights = TWO_STRATA_WEIGHTS))

        // then
        val recountValues = valuesOf(lineOf(lines = lines, name = "다시 세기"))
        assertThat(recountValues.filterKeys { it.endsWith("Denominator") || it.endsWith("SampleCount") }).containsExactlyEntriesOf(
            linkedMapOf(
                "trophyDenominator" to "7",
                "rankedDenominator" to "4",
                "minBrawlerDenominator" to "3",
                "maxBrawlerDenominator" to "7",
                "trophySampleCount" to "3",
                "rankedSampleCount" to "2",
                "minBrawlerSampleCount" to "1",
            ),
        )
        val rankedValues = valuesOf(lineOf(lines = lines, name = "경쟁전"))
        assertThat(rankedValues["participants"]).isEqualTo("2")
        assertThat(rankedValues["nonParticipants"]).isEqualTo("1")
        assertThat(valuesOf(lineOf(lines = lines, name = "경쟁전 창별"))["1h.participants"]).isEqualTo("2")
        assertThat(valuesOf(lineOf(lines = lines, name = "트로피 창별"))["1d.trophyDenominator"]).isEqualTo("3")
    }

    @Test
    fun `묶음이 없으면 가중 줄의 값은 줄표다`() {
        // given
        // 트로피 창에 표본이 한 줄도 없다
        val recount = recountOf(poolCounts = mapOf(0 to 10L), sampleCounts = emptyMap())

        // when
        val lines = sut.lines(sync = sync(), recount = recount)

        // then
        assertThat(lineOf(lines = lines, name = "가중")).isEqualTo(
            "[playerPercentileJob] 가중 trophyStrata=- trophyGroups=- trophyMinGroupSample=- trophyMinWeight=- trophyMaxWeight=- " +
                "rankedGroups=- rankedMinGroupSample=- rankedMinWeight=- rankedMaxWeight=- " +
                "unweighted50000=- weighted50000=- unweighted100000=- weighted100000=- countElapsedMs=40",
        )
        assertThat(sut.lowSampleStrata(recount)).isEmpty()
    }

    @Test
    fun `가장 새 층을 뺀 층의 표본이 1000줄 미만이면 낸다`() {
        // given
        // 층 2 는 표본이 하한에 못 미쳐 층 1 과 한 묶음이다. 묶음이 아니라 층마다 본다
        val recount =
            recountOf(
                poolCounts = mapOf(0 to 2_000L, 1 to 2_000L, 2 to 2_000L),
                sampleCounts =
                    mapOf(
                        0 to 999L,
                        1 to 1_000L,
                        2 to 5L,
                    ),
            )

        // when
        val lowSampleStrata = sut.lowSampleStrata(recount)

        // then
        assertThat(lowSampleStrata).isEqualTo(mapOf(0 to 999L))
    }

    @Test
    fun `표본이 없는 층도 층 차례로 낸다`() {
        // given
        val recount = recountOf(poolCounts = mapOf(0 to 2_000L, 1 to 2_000L, 2 to 2_000L), sampleCounts = mapOf(1 to 10L, 2 to 1_000L))

        // when
        val lowSampleStrata = sut.lowSampleStrata(recount)

        // then
        assertThat(lowSampleStrata).containsExactlyEntriesOf(linkedMapOf(0 to 0L, 1 to 10L))
    }

    @Test
    fun `옮기기 줄에 넣은 수 고친 수 건너뛴 수와 지점이 든다`() {
        // given
        add(account(age = Duration.ZERO))
        // 처음 옮긴 실행이라 앞 지점이 없다
        val sync =
            sync(
                readCount = 10,
                insertedCount = 4,
                updatedCount = 5,
                skippedCount = 1,
                previousSyncedReceivedAt = null,
                syncedReceivedAt = referenceAt,
                elapsedMillis = 250,
            )

        // when
        val lines = sut.lines(sync = sync, recount = recount())

        // then
        assertThat(lineOf(lines = lines, name = "옮기기")).isEqualTo(
            "[playerPercentileJob] 옮기기 read=10 inserted=4 updated=5 skipped=1 " +
                "previousCheckpoint=- checkpoint=2026-12-11T00:00:00Z elapsedMs=250",
        )
    }

    @Test
    fun `옮긴 구성의 평균은 쓴 있음 줄이 없으면 줄표다`() {
        // given
        add(account(age = Duration.ZERO))
        val sync = sync(foundCount = 0, notFoundCount = 3, emptyAccountCount = 0, brawlerCountSum = 0)

        // when
        val lines = sut.lines(sync = sync, recount = recount())

        // then
        assertThat(lineOf(lines = lines, name = "옮긴 구성"))
            .isEqualTo("[playerPercentileJob] 옮긴 구성 found=0 notFound=3 emptyAccount=0 averageBrawlerCount=-")
    }

    @Test
    fun `옮긴 구성의 평균은 있음 줄로만 낸다`() {
        // given
        add(account(age = Duration.ZERO))
        // 없는 태그의 줄까지 나누면 100 ÷ 5 = 20 이다
        val sync = sync(foundCount = 2, notFoundCount = 3, emptyAccountCount = 1, brawlerCountSum = 100)

        // when
        val lines = sut.lines(sync = sync, recount = recount())

        // then
        assertThat(lineOf(lines = lines, name = "옮긴 구성"))
            .isEqualTo("[playerPercentileJob] 옮긴 구성 found=2 notFound=3 emptyAccount=1 averageBrawlerCount=50")
    }

    @Test
    fun `경쟁전 창별 줄에 창 일곱의 참가자 수가 든다`() {
        // given
        // 창마다 하나씩 더 든다. 창은 (기준 시각 − 창, 기준 시각] 이라 나이가 창과 같으면 빠지므로 창 안쪽에 둔다
        listOf(
            Duration.ofMinutes(30),
            Duration.ofHours(2),
            Duration.ofHours(5),
            Duration.ofHours(11),
            Duration.ofHours(23),
            Duration.ofHours(71),
            Duration.ofHours(167),
        ).forEach { add(account(age = it)) }

        // when
        val lines = sut.lines(sync = sync(), recount = recount())

        // then
        val values = valuesOf(lineOf(lines = lines, name = "경쟁전 창별"))
        assertThat(values.filterKeys { it.endsWith(".participants") }).containsExactlyEntriesOf(
            linkedMapOf(
                "1h.participants" to "1",
                "3h.participants" to "2",
                "6h.participants" to "3",
                "12h.participants" to "4",
                "24h.participants" to "5",
                "72h.participants" to "6",
                "168h.participants" to "7",
            ),
        )
    }

    @Test
    fun `트로피 창별 줄에 창 셋의 분모가 든다`() {
        // given
        add(account(age = Duration.ofHours(12), brawlers = mapOf(BRAWLER_A to 500, BRAWLER_B to 500)))
        add(account(age = Duration.ofDays(2), brawlers = mapOf(BRAWLER_A to 500, BRAWLER_B to 500)))
        // 7일 창에만 드는 브롤러 C 는 1일 · 3일 창의 가장 작은 분모에 0 으로 들지 않는다
        add(account(age = Duration.ofDays(6), brawlers = mapOf(BRAWLER_A to 500, BRAWLER_B to 500, BRAWLER_C to 500)))

        // when
        val lines = sut.lines(sync = sync(), recount = recount())

        // then
        val values = valuesOf(lineOf(lines = lines, name = "트로피 창별"))
        assertThat(values.filterKeys { it.endsWith(".trophyDenominator") || it.endsWith(".minBrawlerDenominator") })
            .containsExactlyEntriesOf(
                linkedMapOf(
                    "1d.trophyDenominator" to "1",
                    "1d.minBrawlerDenominator" to "1",
                    "3d.trophyDenominator" to "2",
                    "3d.minBrawlerDenominator" to "2",
                    "7d.trophyDenominator" to "3",
                    "7d.minBrawlerDenominator" to "1",
                ),
            )
    }

    @Test
    fun `표기 흔들림 줄의 백분위는 반올림하지 않은 소수 넷째 자리다`() {
        // given
        addProbeAccounts()

        // when
        val lines = sut.lines(sync = sync(), recount = recount())

        // then
        val probeValues = valuesOf(lineOf(lines = lines, name = "표기 흔들림"))
        assertThat(probeValues["trophy10000"]).endsWith(":83.9645")
        // 2 ÷ 3 = 66.66666… 은 넷째 자리 아래를 버린다(반올림하면 66.6667 이다)
        assertThat(probeValues["ranked3000"]).isEqualTo("2/3:66.6666")
        assertThat(valuesOf(lineOf(lines = lines, name = "경쟁전 창별"))["1h.ranked3000"]).isEqualTo("66.6666")
    }

    @Test
    fun `표기 흔들림 줄에 분자와 분모와 브롤러 ID 가 든다`() {
        // given
        addProbeAccounts()

        // when
        val lines = sut.lines(sync = sync(), recount = recount())

        // then
        val values = valuesOf(lineOf(lines = lines, name = "표기 흔들림"))
        assertThat(values["trophy10000"]).isEqualTo("167929/200000:83.9645")
        assertThat(values["maxBrawler"]).isEqualTo("16000000")
        assertThat(values["maxBrawler1000"]).isEqualTo("167929/200000:83.9645")
        assertThat(values["minBrawler"]).isEqualTo("16000001")
        assertThat(values["minBrawler500"]).isEqualTo("1/1:100.0000")
    }

    @Test
    fun `분모가 같은 브롤러는 ID 가 작은 쪽을 고른다`() {
        // given
        add(account(age = Duration.ZERO, brawlers = mapOf(BRAWLER_D to 500, BRAWLER_C to 500, BRAWLER_B to 500, BRAWLER_A to 500)))
        add(account(age = Duration.ZERO, brawlers = mapOf(BRAWLER_D to 500, BRAWLER_C to 500)))

        // when
        val lines = sut.lines(sync = sync(), recount = recount())

        // then
        // 분모는 A · B 가 1, C · D 가 2 다
        val values = valuesOf(lineOf(lines = lines, name = "표기 흔들림"))
        assertThat(values["maxBrawler"]).isEqualTo(BRAWLER_C.toString())
        assertThat(values["minBrawler"]).isEqualTo(BRAWLER_A.toString())
    }

    @Test
    fun `경쟁전이 없으면 경쟁전 창별 줄이 없다`() {
        // given
        add(account(age = Duration.ZERO, rankedSeasonId = 0, rankedRank = 0, rankedElo = 0, highestSeasonRankedElo = 0))

        // when
        val lines = sut.lines(sync = sync(), recount = recount())

        // then
        assertThat(lines.map { nameOf(it) })
            .containsExactly("옮기기", "옮긴 구성", "다시 세기", "가중", "경쟁전", "분위수", "트로피 창별", "표기 흔들림")
        assertThat(lineOf(lines = lines, name = "가중")).contains(
            " trophyMaxWeight=1.00 rankedGroups=- rankedMinGroupSample=- rankedMinWeight=- rankedMaxWeight=- unweighted50000=0.0000 ",
        )
        assertThat(lineOf(lines = lines, name = "경쟁전")).isEqualTo(
            "[playerPercentileJob] 경쟁전 seasonCounts=0:1 participants=- nonParticipants=- currentSeason=- " +
                "seasonAgeHours=- windowHours=-",
        )
        val quantiles = valuesOf(lineOf(lines = lines, name = "분위수"))
        assertThat(listOf(quantiles["rankedMedian"], quantiles["rankedTop10"], quantiles["rankedTop1"])).containsOnly("-")
        val probeValues = valuesOf(lineOf(lines = lines, name = "표기 흔들림"))
        assertThat(listOf(3_000, 4_500, 6_000, 7_500).map { probeValues["ranked$it"] }).containsOnly("-")
    }

    @Test
    fun `분모가 0 이면 분위수와 백분위는 줄표다`() {
        // given
        // 창 안의 줄이 모두 없는 태그라 센 계정이 없다
        add(account(age = Duration.ZERO, found = false))

        // when
        val lines = sut.lines(sync = sync(), recount = recount())

        // then
        val quantiles = valuesOf(lineOf(lines = lines, name = "분위수"))
        assertThat(quantiles).containsExactlyEntriesOf(
            linkedMapOf(
                "trophyMedian" to "-",
                "trophyTop10" to "-",
                "trophyTop1" to "-",
                "rankedMedian" to "-",
                "rankedTop10" to "-",
                "rankedTop1" to "-",
            ),
        )
        val trophyWindows = valuesOf(lineOf(lines = lines, name = "트로피 창별"))
        assertThat(trophyWindows.filterKeys { it.startsWith("1d.") }).containsExactlyEntriesOf(
            linkedMapOf(
                "1d.trophyDenominator" to "0",
                "1d.trophyMedian" to "-",
                "1d.trophyTop10" to "-",
                "1d.trophyTop1" to "-",
                "1d.minBrawlerDenominator" to "-",
            ),
        )
        assertThat(lineOf(lines = lines, name = "표기 흔들림")).isEqualTo(
            "[playerPercentileJob] 표기 흔들림 " +
                "trophy10000=0/0:- trophy30000=0/0:- trophy50000=0/0:- trophy80000=0/0:- " +
                "ranked3000=- ranked4500=- ranked6000=- ranked7500=- " +
                "maxBrawler=- minBrawler=- " +
                "maxBrawler500=- maxBrawler1000=- maxBrawler1500=- " +
                "minBrawler500=- minBrawler1000=- minBrawler1500=-",
        )
    }

    @Test
    fun `참가자가 없는 시즌은 경쟁전의 분위수와 백분위가 줄표다`() {
        // given
        add(account(age = Duration.ZERO, rankedElo = 3_000, highestSeasonRankedElo = 3_000))

        // when
        // 시즌 기록이 하나도 없던 첫 실행이라 시즌 나이를 모르고 창이 상한이다
        val lines = sut.lines(sync = sync(), recount = recount(firstSeenAtBySeasonId = emptyMap()))

        // then
        assertThat(lineOf(lines = lines, name = "경쟁전")).isEqualTo(
            "[playerPercentileJob] 경쟁전 seasonCounts=51:1 participants=0 nonParticipants=1 currentSeason=51 " +
                "seasonAgeHours=- windowHours=24",
        )
        val quantiles = valuesOf(lineOf(lines = lines, name = "분위수"))
        assertThat(listOf(quantiles["rankedMedian"], quantiles["rankedTop10"], quantiles["rankedTop1"])).containsOnly("-")
        val rankedWindows = valuesOf(lineOf(lines = lines, name = "경쟁전 창별"))
        assertThat(rankedWindows.filterKeys { it.startsWith("1h.") }).containsExactlyEntriesOf(
            linkedMapOf(
                "1h.participants" to "0",
                "1h.ranked3000" to "-",
                "1h.ranked4500" to "-",
                "1h.ranked6000" to "-",
                "1h.ranked7500" to "-",
            ),
        )
        assertThat(valuesOf(lineOf(lines = lines, name = "표기 흔들림"))["ranked3000"]).isEqualTo("0/0:-")
    }

    /**
     * 총 트로피 10,000 이상이 200,000 가운데 167,929 계정(83.9645%)이고, 브롤러 A 의 트로피 1,000 이상도 같다.
     * 시즌 51 의 참가자 셋 가운데 둘이 3,000 이상이고, 브롤러 B 는 그 가운데 하나만 가졌다.
     */
    private fun addProbeAccounts() {
        val high = account(age = Duration.ofMinutes(30), trophies = 10_000, brawlers = mapOf(BRAWLER_A to 1_000), rankedSeasonId = 0)
        val low = account(age = Duration.ofMinutes(30), trophies = 9_999, brawlers = mapOf(BRAWLER_A to 999), rankedSeasonId = 0)
        repeat(167_929) { add(high) }
        repeat(32_068) { add(low) }
        add(
            account(
                age = Duration.ofMinutes(30),
                trophies = 9_999,
                brawlers = mapOf(BRAWLER_A to 999, BRAWLER_B to 500),
                rankedElo = 3_100,
            ),
        )
        add(account(age = Duration.ofMinutes(30), trophies = 9_999, brawlers = mapOf(BRAWLER_A to 999), rankedElo = 3_200))
        add(account(age = Duration.ofMinutes(30), trophies = 9_999, brawlers = mapOf(BRAWLER_A to 999), rankedElo = 2_900))
    }

    private fun add(account: PlayerPercentileAccount) {
        counter.add(account)
    }

    private fun counterOf(trophyWeights: PlayerPercentileWeights) =
        PlayerPercentileCounter(
            referenceAt = referenceAt,
            trophyWindowDays = properties.trophyWindowDays,
            rankedWindowCapHours = properties.rankedWindowCapHours,
            trophyWeights = trophyWeights,
        )

    /** 층마다 [sampleCounts] 만큼의 계정을 센 다시 세기 결과. */
    private fun recountOf(
        poolCounts: Map<Int, Long>,
        sampleCounts: Map<Int, Long>,
    ): PlayerPercentileRecountResult {
        val weights = PlayerPercentileWeights.of(poolCounts = poolCounts, sampleCounts = sampleCounts)
        val counter = counterOf(trophyWeights = weights)
        sampleCounts.forEach { (stratum, sampleCount) ->
            repeat(sampleCount.toInt()) { counter.add(account(age = Duration.ZERO, stratum = stratum)) }
        }
        return recount(counter = counter, rankedWeights = weights)
    }

    /** 운영 설정의 기본값으로 세대의 초안을 낸 다시 세기 결과. */
    private fun recount(
        firstSeenAtBySeasonId: Map<Int, Instant?> = mapOf(51 to referenceAt.minus(Duration.ofDays(10))),
        counter: PlayerPercentileCounter = this.counter,
        rankedWeights: PlayerPercentileWeights = UNIT_WEIGHTS,
    ): PlayerPercentileRecountResult {
        val counts = counter.counts()
        val draft =
            PlayerPercentileGenerationPlanner.plan(
                referenceAt = referenceAt,
                counts = counts,
                firstSeenAtBySeasonId = firstSeenAtBySeasonId,
                rankedWindowDivisor = properties.rankedWindowDivisor,
                rankedWindowCapHours = properties.rankedWindowCapHours,
                rankedWeightsOf = { rankedWeights },
            )
        return PlayerPercentileRecountResult(
            generationId = 7,
            counts = counts,
            draft = draft,
            distributionValueCount = 12,
            stratumCountElapsedMillis = 40,
            elapsedMillis = 3_000,
        )
    }

    private fun sync(
        readCount: Long = 20,
        insertedCount: Long = 3,
        updatedCount: Long = 15,
        skippedCount: Long = 2,
        foundCount: Long = 17,
        notFoundCount: Long = 1,
        emptyAccountCount: Long = 2,
        brawlerCountSum: Long = 1_000,
        previousSyncedReceivedAt: Instant? = referenceAt.minus(Duration.ofHours(1)),
        syncedReceivedAt: Instant? = referenceAt,
        elapsedMillis: Long = 1_500,
    ) = PlayerPercentileSyncResult(
        readCount = readCount,
        insertedCount = insertedCount,
        updatedCount = updatedCount,
        skippedCount = skippedCount,
        foundCount = foundCount,
        notFoundCount = notFoundCount,
        emptyAccountCount = emptyAccountCount,
        brawlerCountSum = brawlerCountSum,
        previousSyncedReceivedAt = previousSyncedReceivedAt,
        syncedReceivedAt = syncedReceivedAt,
        elapsedMillis = elapsedMillis,
    )

    /** 빈 계정이 아닌 계정. 기본값은 시즌 51 에 참가한 계정이다(랭크 10 의 시작 점수는 3,000). */
    private fun account(
        age: Duration,
        stratum: Int = 0,
        found: Boolean = true,
        trophies: Int = 30_000,
        brawlers: Map<Long, Int> = mapOf(BRAWLER_A to 500),
        rankedSeasonId: Int = 51,
        rankedRank: Int = 10,
        rankedElo: Int = 3_100,
        highestSeasonRankedElo: Int = rankedElo + 100,
    ) = PlayerPercentileAccount(
        collectionPlayerId = stratum * PlayerPercentileStratum.SIZE + 1,
        receivedAt = referenceAt.minus(age),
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

    /** 줄의 갈래. 머리 `[playerPercentileJob]` 뒤에서 `key=value` 앞까지다(갈래에는 `=` 가 없다). */
    private fun nameOf(line: String): String =
        line
            .removePrefix(PREFIX)
            .split(" ")
            .takeWhile { !it.contains("=") }
            .joinToString(" ")

    /** 갈래가 [name] 인 줄. `경쟁전` 이 `경쟁전 창별` 의 앞부분이라 갈래 전체로 견준다. */
    private fun lineOf(
        lines: List<String>,
        name: String,
    ): String = lines.single { nameOf(it) == name }

    /** 줄의 `key=value` 를 차례대로 담는다. */
    private fun valuesOf(line: String): Map<String, String> =
        line
            .removePrefix(PREFIX)
            .split(" ")
            .filter { it.contains("=") }
            .associateTo(LinkedHashMap()) { it.substringBefore("=") to it.substringAfter("=") }

    companion object {
        private const val PREFIX = "[playerPercentileJob] "
        private const val BRAWLER_A = 16_000_000L
        private const val BRAWLER_B = 16_000_001L
        private const val BRAWLER_C = 16_000_002L
        private const val BRAWLER_D = 16_000_003L
        private val UNIT_WEIGHTS = PlayerPercentileWeights.of(poolCounts = mapOf(0 to 1L), sampleCounts = mapOf(0 to 1L))

        /** 층 0 의 가중치는 3, 층 1 의 가중치는 1 이다. */
        private val TWO_STRATA_WEIGHTS =
            PlayerPercentileWeights.of(poolCounts = mapOf(0 to 300L, 1 to 100L), sampleCounts = mapOf(0 to 100L, 1 to 100L))
    }
}
