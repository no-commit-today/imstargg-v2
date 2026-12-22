package com.imstargg.batch.statistics.implement.percentile

import com.imstargg.batch.statistics.domain.percentile.PlayerPercentileCounts
import com.imstargg.batch.statistics.domain.percentile.PlayerPercentileDistribution
import com.imstargg.batch.statistics.domain.percentile.PlayerPercentileGenerationDraft
import com.imstargg.batch.statistics.domain.percentile.PlayerPercentileWeights
import com.imstargg.batch.statistics.implement.StatsJobNames
import com.imstargg.core.enums.PlayerPercentile
import java.math.BigDecimal
import java.math.RoundingMode

/**
 * 플레이어 백분위 잡이 실행마다 남기는 요약 로그의 줄(`docs/superpowers/specs/2026-12-03-player-percentile-design.md` 3.9,
 * `docs/superpowers/specs/2026-12-22-player-percentile-registration-weight-design.md` 4.6).
 * 1단계에는 API · 화면이 없어 운영은 이 줄로만 판단한다(설계 4장의 확인). 갈래 · 키 · 차례를 바꾸면 운영 문서와 조회도 바꿔야 한다.
 *
 * 줄은 모두 `[playerPercentileJob] <갈래> key=value …` 이고 한 칸씩 띄운다. 키는 한 줄 안에서 겹치지 않는다.
 * 값이 없어도 키를 빼지 않고 `-` 로 적는다. 시각은 ISO-8601(`Instant.toString()`, UTC)이다.
 * 백분위는 [PlayerPercentile.rawOf] 그대로(소수 넷째 자리, 그 아래는 버림)이고 다시 반올림하지 않는다. 분모가 0 이면 `-` 다.
 * 분위수(`…Median` · `…Top10` · `…Top1`)는 [PlayerPercentileDistribution.valueAtTopPercent] 의 50 · 10 · 1 이고, 분모가 0 이면 `-` 다.
 *
 * 수는 둘로 갈린다. **가중한 수**는 층의 가중치로 센 것이라 추정한 풀의 계정 수이고, **그대로 센 수**는 표본의 계정 수(줄 수)다.
 * 세대가 내는 값은 가중한 수로 보고, 표본이 넉넉한지(하한 1,000)는 그대로 센 수로 본다.
 *
 * | 갈래 | 수 |
 * |---|---|
 * | `옮기기` · `옮긴 구성` | 그대로 센 수(이 실행이 옮긴 줄) |
 * | `다시 세기` | `…Denominator` 는 가중한 수, `read` · `…SampleCount` 는 그대로 센 수 |
 * | `가중` | `weighted…` 는 가중한 수, `…MinGroupSample` · `unweighted…` 는 그대로 센 수 |
 * | `경쟁전` · `경쟁전 창별` · `트로피 창별` | 모두 그대로 센 수(`trophyDenominator` · `minBrawlerDenominator` 도 그렇다) |
 * | `분위수` · `표기 흔들림` | 모두 가중한 수 |
 *
 * ```
 * [playerPercentileJob] 옮기기 read=<n> inserted=<n> updated=<n> skipped=<n> previousCheckpoint=<시각|-> checkpoint=<시각|-> elapsedMs=<n>
 * [playerPercentileJob] 옮긴 구성 found=<n> notFound=<n> emptyAccount=<n> averageBrawlerCount=<n|->
 * [playerPercentileJob] 다시 세기 generation=<세대 ID> referenceAt=<시각> read=<n> elapsedMs=<n> trophyDenominator=<n>
 *   rankedDenominator=<n|-> brawlerCount=<n> minBrawlerDenominator=<n|-> maxBrawlerDenominator=<n|-> distributionValueCount=<n>
 *   trophySampleCount=<n> rankedSampleCount=<n|-> minBrawlerSampleCount=<n|->
 * [playerPercentileJob] 가중 trophyStrata=<n|-> trophyGroups=<n|-> trophyMinGroupSample=<n|-> trophyMinWeight=<가중치|->
 *   trophyMaxWeight=<가중치|-> rankedGroups=<n|-> rankedMinGroupSample=<n|-> rankedMinWeight=<가중치|-> rankedMaxWeight=<가중치|->
 *   unweighted50000=<백분위|-> weighted50000=<백분위|-> unweighted100000=<백분위|-> weighted100000=<백분위|-> countElapsedMs=<n>
 * [playerPercentileJob] 경쟁전 seasonCounts=<시즌 ID:수,…|-> participants=<n|-> nonParticipants=<n|-> currentSeason=<시즌 ID|->
 *   seasonAgeHours=<n|-> windowHours=<n|->
 * [playerPercentileJob] 분위수 trophyMedian=<값|-> trophyTop10=<값|-> trophyTop1=<값|-> rankedMedian=<값|-> rankedTop10=<값|-> rankedTop1=<값|->
 * [playerPercentileJob] 경쟁전 창별 1h.participants=<n> 1h.ranked3000=<백분위|-> 1h.ranked4500=… 1h.ranked6000=… 1h.ranked7500=…
 *   3h.… 6h.… 12h.… 24h.… 72h.… 168h.…(창마다 같은 다섯 키)
 * [playerPercentileJob] 트로피 창별 1d.trophyDenominator=<n> 1d.trophyMedian=<값|-> 1d.trophyTop10=<값|-> 1d.trophyTop1=<값|->
 *   1d.minBrawlerDenominator=<n|-> 3d.… 7d.…(창마다 같은 다섯 키)
 * [playerPercentileJob] 표기 흔들림 trophy10000=<탐침> trophy30000=… trophy50000=… trophy80000=… ranked3000=<탐침|-> ranked4500=…
 *   ranked6000=… ranked7500=… maxBrawler=<브롤러 ID|-> minBrawler=<브롤러 ID|-> maxBrawler500=<탐침|-> maxBrawler1000=…
 *   maxBrawler1500=… minBrawler500=<탐침|-> minBrawler1000=… minBrawler1500=…
 * ```
 * (위의 들여 쓴 줄은 앞 줄에 한 칸으로 이어진다. 실제 로그는 갈래마다 한 줄이다.)
 *
 * - `옮기기` · `옮긴 구성`: [PlayerPercentileSyncResult] 그대로다. `averageBrawlerCount` 는 가진 브롤러 수의 합 ÷ `found` 를 정수로 내린 값이고,
 *   `found` 가 0 이면 `-` 다. 구성은 실제로 쓴 줄(넣은 줄 + 고친 줄)에서만 센다.
 * - `다시 세기` · `분위수` · `표기 흔들림`: 이 실행이 쓴 세대(초안)의 값이다. `generation` 은 이 실행이 쓴 세대의 ID 이고,
 *   지금 읽히는 세대라는 뜻은 아니다. `read` 는 다시 세기가 읽은 줄 수(창 밖 줄 포함)다. 브롤러의 분모와 표본 수는 창 안에 센 계정이 있는
 *   브롤러만 본다. 분모가 가장 작은 브롤러와 표본 수가 가장 작은 브롤러는 다를 수 있다.
 * - `가중`: `trophy…` 는 트로피 창의, `ranked…` 는 세대의 경쟁전 창의 가중치([PlayerPercentileWeights])다. `trophyStrata` 는 합치기 전의 층의 수,
 *   `…Groups` 는 합친 뒤의 묶음의 수, `…MinGroupSample` 은 표본이 가장 적은 묶음의 표본 줄 수(없는 태그와 빈 계정도 든다)다.
 *   가중치는 소수 둘째 자리로 반올림한다. 묶음이 없거나 현재 시즌이 없으면 그 키는 모두 `-` 다.
 *   백분위는 총 트로피 [WEIGHTED_TROPHY_PROBES] 를 트로피 창에서 그대로 센 것(`unweighted…`)과 가중한 것(`weighted…`)이고,
 *   `countElapsedMs` 는 층마다 표본과 풀을 세는 데 걸린 시간이다(`다시 세기` 의 `elapsedMs` 에 든다).
 * - `경쟁전`: `seasonCounts` 는 기준 시각에서 24시간 안의 줄을 시즌 ID 차례로 센 것이다(시즌 0 포함, 참가 · 미참가 합, 빈 계정 제외).
 *   `participants` 는 세대의 경쟁전 창에 든 표본의 참가자 수(`다시 세기` 의 `rankedSampleCount`), `nonParticipants` 는 같은 시즌 · 같은 창의
 *   미참가 수다. 현재 시즌이 없으면 `seasonCounts` 밖은 모두 `-` 다. `seasonAgeHours` 는 처음 보인 때를 모르면 `-` 다.
 * - `경쟁전 창별`: 현재 시즌을 창 [RANKED_WINDOW_HOURS] 시간으로 셌을 때의 참가자 수와 [RANKED_PROBES] 의 백분위다. 현재 시즌이 없으면 줄을 남기지 않는다.
 * - `트로피 창별`: 창 [TROPHY_WINDOW_DAYS] 일로 셌을 때의 총 트로피 분모 · 분위수와 브롤러 분모의 가장 작은 값이다.
 * - `표기 흔들림`: `<탐침>` 은 `<같거나 높은 계정 수>/<분모>:<백분위>` 다(분모가 0 이면 `0/0:-`). 분포가 없으면(경쟁전이 없거나 브롤러가 없으면) `-` 다.
 *   두 브롤러는 세대의 창에 든 브롤러 가운데 분모가 가장 큰 것과 가장 작은 것이고, 분모가 같으면 브롤러 ID 가 작은 쪽을 고른다.
 *   이웃한 실행끼리는 브롤러 ID 가 같은 값끼리만 견주고, 표기(소수 둘째 자리 · 한 자리 · 정수)마다 `<같거나 높은 계정 수>/<분모>` 에서 다시 낸다.
 *   넷째 자리로 자른 백분위를 다시 반올림하면 경계가 어긋난다.
 */
object PlayerPercentileSummary {
    /** 표기의 흔들림을 볼 총 트로피 값. */
    val TROPHY_PROBES = listOf(10_000, 30_000, 50_000, 80_000)

    /** 랭크 시작 점수(`RankedParticipationPolicy.START_ELO_BY_RANK` 의 값) 넷. */
    val RANKED_PROBES = listOf(3_000, 4_500, 6_000, 7_500)
    val BRAWLER_TROPHY_PROBES = listOf(500, 1_000, 1_500)
    val RANKED_WINDOW_HOURS = listOf(1, 3, 6, 12, 24, 72, 168)
    val TROPHY_WINDOW_DAYS = listOf(1, 3, 7)

    /** 가중이 백분위를 얼마나 옮기는지 볼 총 트로피 값. */
    val WEIGHTED_TROPHY_PROBES = listOf(50_000, 100_000)

    /** 시즌 ID 별 수를 세는 범위(시간). 세대가 현재 시즌을 고르는 범위(설계가 고정한 24시간)와 같다. */
    private const val SEASON_COUNT_WITHIN_HOURS = 24

    /** 옛 층의 표본 줄 수가 이보다 적으면 알린다. */
    private const val MIN_STRATUM_SAMPLE_COUNT = 1_000L
    private const val WEIGHT_SCALE = 2
    private const val NO_VALUE = "-"
    private const val PREFIX = "[${StatsJobNames.PLAYER_PERCENTILE_JOB}]"

    fun lines(
        sync: PlayerPercentileSyncResult,
        recount: PlayerPercentileRecountResult,
    ): List<String> =
        listOfNotNull(
            syncLine(sync),
            syncedAccountsLine(sync),
            recountLine(recount),
            weightLine(recount),
            rankedLine(recount),
            quantilesLine(recount.draft),
            rankedWindowsLine(recount),
            trophyWindowsLine(recount.counts),
            probesLine(recount.draft),
        )

    /**
     * 트로피 창에서 가장 새 층을 뺀 층 가운데 표본이 [MIN_STRATUM_SAMPLE_COUNT] 줄 미만인 것. 층 → 표본 줄 수이고 층 차례다.
     * 옛 계정을 거의 받지 못하면 옛 층의 표본이 마르고 가중이 무너진다. 가장 새 층은 등록이 덜 차 적을 수 있어 뺀다.
     *
     * 묶음으로 합치기 전의 층마다 본다. 표본이 하나도 없는 층도 0 으로 든다.
     */
    fun lowSampleStrata(recount: PlayerPercentileRecountResult): Map<Int, Long> {
        val sampleCounts = recount.counts.sampleCountsByStratum(recount.draft.trophyWindowHours)
        return strataOf(recount.counts.trophyWeights)
            .sorted()
            .dropLast(1)
            .associateWith { sampleCounts[it] ?: 0L }
            .filterValues { it < MIN_STRATUM_SAMPLE_COUNT }
    }

    private fun syncLine(sync: PlayerPercentileSyncResult): String =
        line(
            name = "옮기기",
            values =
                listOf(
                    "read" to sync.readCount,
                    "inserted" to sync.insertedCount,
                    "updated" to sync.updatedCount,
                    "skipped" to sync.skippedCount,
                    "previousCheckpoint" to sync.previousSyncedReceivedAt,
                    "checkpoint" to sync.syncedReceivedAt,
                    "elapsedMs" to sync.elapsedMillis,
                ),
        )

    private fun syncedAccountsLine(sync: PlayerPercentileSyncResult): String {
        val averageBrawlerCount = if (sync.foundCount == 0L) null else sync.brawlerCountSum / sync.foundCount
        return line(
            name = "옮긴 구성",
            values =
                listOf(
                    "found" to sync.foundCount,
                    "notFound" to sync.notFoundCount,
                    "emptyAccount" to sync.emptyAccountCount,
                    "averageBrawlerCount" to averageBrawlerCount,
                ),
        )
    }

    private fun recountLine(recount: PlayerPercentileRecountResult): String {
        val draft = recount.draft
        val brawlerDenominators = draft.brawlerTrophies.values.map { it.denominator }
        return line(
            name = "다시 세기",
            values =
                listOf(
                    "generation" to recount.generationId,
                    "referenceAt" to draft.referenceAt,
                    "read" to recount.counts.readCount,
                    "elapsedMs" to recount.elapsedMillis,
                    "trophyDenominator" to draft.trophy.denominator,
                    "rankedDenominator" to draft.ranked?.denominator,
                    "brawlerCount" to draft.brawlerTrophies.size,
                    "minBrawlerDenominator" to brawlerDenominators.minOrNull(),
                    "maxBrawlerDenominator" to brawlerDenominators.maxOrNull(),
                    "distributionValueCount" to recount.distributionValueCount,
                    "trophySampleCount" to draft.trophy.sampleCount,
                    "rankedSampleCount" to draft.ranked?.sampleCount,
                    "minBrawlerSampleCount" to draft.brawlerTrophies.values.minOfOrNull { it.sampleCount },
                ),
        )
    }

    private fun weightLine(recount: PlayerPercentileRecountResult): String {
        val draft = recount.draft
        val unweightedTrophy = recount.counts.trophyDistribution(recount.counts.trophyWindowDays)
        val probeValues =
            WEIGHTED_TROPHY_PROBES.flatMap { probe ->
                listOf(
                    "unweighted$probe" to rawPercentileOf(distribution = unweightedTrophy, value = probe),
                    "weighted$probe" to rawPercentileOf(distribution = draft.trophy, value = probe),
                )
            }
        return line(
            name = "가중",
            values =
                listOf("trophyStrata" to strataOf(draft.trophyWeights).size.takeIf { it > 0 }) +
                    weightGroupsOf(keyPrefix = "trophy", weights = draft.trophyWeights) +
                    weightGroupsOf(keyPrefix = "ranked", weights = draft.rankedWeights) +
                    probeValues +
                    listOf("countElapsedMs" to recount.stratumCountElapsedMillis),
        )
    }

    private fun rankedLine(recount: PlayerPercentileRecountResult): String {
        val counts = recount.counts
        val rankedWindow = recount.draft.rankedWindow
        val nonParticipantCount =
            rankedWindow?.let {
                counts.rankedNonParticipantCount(rankedSeasonId = it.rankedSeasonId, windowHours = it.windowHours)
            }
        return line(
            name = "경쟁전",
            values =
                listOf(
                    "seasonCounts" to seasonCountsOf(counts.rankedSeasonCounts(SEASON_COUNT_WITHIN_HOURS)),
                    "participants" to recount.draft.ranked?.sampleCount,
                    "nonParticipants" to nonParticipantCount,
                    "currentSeason" to rankedWindow?.rankedSeasonId,
                    "seasonAgeHours" to rankedWindow?.seasonAgeHours,
                    "windowHours" to rankedWindow?.windowHours,
                ),
        )
    }

    private fun quantilesLine(draft: PlayerPercentileGenerationDraft): String =
        line(
            name = "분위수",
            values =
                quantilesOf(keyPrefix = "trophy", distribution = draft.trophy) +
                    quantilesOf(keyPrefix = "ranked", distribution = draft.ranked),
        )

    /** 현재 시즌이 없으면 null(줄을 남기지 않는다). */
    private fun rankedWindowsLine(recount: PlayerPercentileRecountResult): String? {
        val rankedSeasonId = recount.draft.rankedWindow?.rankedSeasonId ?: return null
        val values =
            RANKED_WINDOW_HOURS.flatMap { hours ->
                val distribution = recount.counts.rankedDistribution(rankedSeasonId = rankedSeasonId, windowHours = hours)
                listOf("${hours}h.participants" to distribution.denominator) +
                    RANKED_PROBES.map { probe -> "${hours}h.ranked$probe" to rawPercentileOf(distribution = distribution, value = probe) }
            }
        return line(name = "경쟁전 창별", values = values)
    }

    private fun trophyWindowsLine(counts: PlayerPercentileCounts): String {
        val values =
            TROPHY_WINDOW_DAYS.flatMap { days ->
                val distribution = counts.trophyDistribution(days)
                listOf("${days}d.trophyDenominator" to distribution.denominator) +
                    quantilesOf(keyPrefix = "${days}d.trophy", distribution = distribution) +
                    listOf("${days}d.minBrawlerDenominator" to counts.brawlerDenominators(days).values.minOrNull())
            }
        return line(name = "트로피 창별", values = values)
    }

    private fun probesLine(draft: PlayerPercentileGenerationDraft): String {
        // 분모가 같으면 브롤러 ID 가 작은 쪽이다. 맵의 차례에 기대지 않고 ID 차례로 늘어놓아, 가장 크고 작은 것 가운데 처음 것을 고른다
        val brawlers = draft.brawlerTrophies.entries.sortedBy { it.key }
        val maxBrawler = brawlers.maxByOrNull { it.value.denominator }
        val minBrawler = brawlers.minByOrNull { it.value.denominator }
        val values =
            probesOf(keyPrefix = "trophy", probes = TROPHY_PROBES, distribution = draft.trophy) +
                probesOf(keyPrefix = "ranked", probes = RANKED_PROBES, distribution = draft.ranked) +
                listOf("maxBrawler" to maxBrawler?.key, "minBrawler" to minBrawler?.key) +
                probesOf(keyPrefix = "maxBrawler", probes = BRAWLER_TROPHY_PROBES, distribution = maxBrawler?.value) +
                probesOf(keyPrefix = "minBrawler", probes = BRAWLER_TROPHY_PROBES, distribution = minBrawler?.value)
        return line(name = "표기 흔들림", values = values)
    }

    /** 탐침마다 `<keyPrefix><탐침>` 과 [probeOf]. 분포가 없으면 값은 모두 null 이다. */
    private fun probesOf(
        keyPrefix: String,
        probes: List<Int>,
        distribution: PlayerPercentileDistribution?,
    ): List<Pair<String, String?>> =
        probes.map { probe ->
            "$keyPrefix$probe" to
                distribution?.let { probeOf(distribution = it, value = probe) }
        }

    /** `<keyPrefix>Median` · `<keyPrefix>Top10` · `<keyPrefix>Top1`. 분포가 없으면 값은 모두 null 이다. */
    private fun quantilesOf(
        keyPrefix: String,
        distribution: PlayerPercentileDistribution?,
    ): List<Pair<String, Int?>> =
        listOf(
            "${keyPrefix}Median" to distribution?.valueAtTopPercent(50.0),
            "${keyPrefix}Top10" to distribution?.valueAtTopPercent(10.0),
            "${keyPrefix}Top1" to distribution?.valueAtTopPercent(1.0),
        )

    /** 묶음에 든 층. */
    private fun strataOf(weights: PlayerPercentileWeights): List<Int> = weights.groups.flatMap { it.strata }

    /**
     * `<keyPrefix>Groups` · `<keyPrefix>MinGroupSample` · `<keyPrefix>MinWeight` · `<keyPrefix>MaxWeight`.
     * 가중치가 없거나 묶음이 없으면 값은 모두 null 이다.
     */
    private fun weightGroupsOf(
        keyPrefix: String,
        weights: PlayerPercentileWeights?,
    ): List<Pair<String, Any?>> {
        val groups = weights?.groups.orEmpty()
        return listOf(
            "${keyPrefix}Groups" to groups.size.takeIf { it > 0 },
            "${keyPrefix}MinGroupSample" to groups.minOfOrNull { it.sampleCount },
            "${keyPrefix}MinWeight" to groups.minOfOrNull { it.weight }?.let { roundedWeightOf(it) },
            "${keyPrefix}MaxWeight" to groups.maxOfOrNull { it.weight }?.let { roundedWeightOf(it) },
        )
    }

    private fun roundedWeightOf(weight: Double): String =
        BigDecimal
            .valueOf(weight)
            .setScale(WEIGHT_SCALE, RoundingMode.HALF_UP)
            .toPlainString()

    /** 시즌 ID 차례의 `시즌 ID:수` 를 쉼표로 잇는다. 없으면 null 이다. */
    private fun seasonCountsOf(seasonCounts: Map<Int, Long>): String? =
        seasonCounts
            .toSortedMap()
            .entries
            .joinToString(",") { (rankedSeasonId, count) -> "$rankedSeasonId:$count" }
            .ifEmpty { null }

    /** `<같거나 높은 계정 수>/<분모>:<백분위>`. */
    private fun probeOf(
        distribution: PlayerPercentileDistribution,
        value: Int,
    ): String {
        val atOrAboveCount = distribution.atOrAboveCount(value)
        val rawPercentile = PlayerPercentile.rawOf(atOrAboveCount = atOrAboveCount, denominator = distribution.denominator)
        return "$atOrAboveCount/${distribution.denominator}:${rawPercentile?.toPlainString() ?: NO_VALUE}"
    }

    private fun rawPercentileOf(
        distribution: PlayerPercentileDistribution,
        value: Int,
    ): String? =
        PlayerPercentile
            .rawOf(atOrAboveCount = distribution.atOrAboveCount(value), denominator = distribution.denominator)
            ?.toPlainString()

    /** `[playerPercentileJob] <갈래> key=value …`. 값이 null 이면 `-` 다. */
    private fun line(
        name: String,
        values: List<Pair<String, Any?>>,
    ): String = "$PREFIX $name " + values.joinToString(" ") { (key, value) -> "$key=${value ?: NO_VALUE}" }
}
