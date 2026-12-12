package com.imstargg.batch.statistics.measure

import com.imstargg.batch.statistics.domain.percentile.PlayerPercentileCounts
import com.imstargg.batch.statistics.domain.percentile.PlayerPercentileDistribution
import com.imstargg.batch.statistics.implement.percentile.PlayerPercentileSyncResult
import com.imstargg.core.enums.PlayerPercentile
import java.time.Instant

/**
 * 요약 로그(Task 9)의 대역. Task 9 가 낼 계산을 [PlayerPercentileCounts] 와 [PlayerPercentile.rawOf] 로 해 보고 문자열까지 만든다.
 * 만든 줄은 부르는 쪽이 측정 기록에 남긴다(단계의 시간 밖에서). 값과 갈래는 계획의 Task 9 를 따르고, 평균 키는 운영 코드처럼
 * `averageBrawlerCount` 다.
 */
object PlayerPercentileMeasureSummary {
    val TROPHY_PROBES = listOf(10_000, 30_000, 50_000, 80_000)
    val RANKED_PROBES = listOf(3_000, 4_500, 6_000, 7_500)
    val BRAWLER_TROPHY_PROBES = listOf(500, 1_000, 1_500)
    val RANKED_WINDOW_HOURS = listOf(1, 3, 6, 12, 24, 72, 168)
    val TROPHY_WINDOW_DAYS = listOf(1, 3, 7)
    private const val CURRENT_SEASON_WITHIN_HOURS = 24

    /** 기준 시각에서 거슬러 24시간 안의 줄에서 가장 큰 시즌 ID. 시즌 0 은 시즌이 아니다. */
    fun currentRankedSeasonId(counts: PlayerPercentileCounts): Int? =
        counts
            .rankedSeasonCounts(CURRENT_SEASON_WITHIN_HOURS)
            .keys
            .filter { it > 0 }
            .maxOrNull()

    fun lines(
        sync: PlayerPercentileSyncResult,
        counts: PlayerPercentileCounts,
        referenceAt: Instant,
        trophyWindowDays: Int,
        rankedSeasonId: Int?,
        rankedWindowHours: Int,
    ): List<String> {
        val trophy = counts.trophyDistribution(trophyWindowDays)
        val brawlerDenominators = counts.brawlerDenominators(trophyWindowDays)
        val brawlerDistributions = counts.brawlerTrophyDistributions(trophyWindowDays)
        val ranked = rankedSeasonId?.let { counts.rankedDistribution(it, rankedWindowHours) }
        val maxBrawler = brawlerDenominators.maxByOrNull { it.value }?.key
        val minBrawler = brawlerDenominators.minByOrNull { it.value }?.key
        val distributionValueCount =
            trophy.countsByValue.size.toLong() + (ranked?.countsByValue?.size ?: 0) +
                brawlerDistributions.values.sumOf { it.countsByValue.size.toLong() }
        val lines = mutableListOf<String>()
        lines +=
            "[playerPercentileJob] 옮기기 read=${sync.readCount} inserted=${sync.insertedCount} updated=${sync.updatedCount} " +
            "skipped=${sync.skippedCount} previousCheckpoint=${sync.previousSyncedReceivedAt ?: "-"} " +
            "checkpoint=${sync.syncedReceivedAt ?: "-"} elapsedMs=${sync.elapsedMillis}"
        val averageBrawlerCount = if (sync.foundCount == 0L) "-" else (sync.brawlerCountSum / sync.foundCount).toString()
        lines +=
            "[playerPercentileJob] 옮긴 구성 found=${sync.foundCount} notFound=${sync.notFoundCount} " +
            "emptyAccount=${sync.emptyAccountCount} averageBrawlerCount=$averageBrawlerCount"
        lines +=
            "[playerPercentileJob] 다시 세기 referenceAt=$referenceAt read=${counts.readCount} trophyDenominator=${trophy.denominator} " +
            "rankedDenominator=${ranked?.denominator ?: "-"} brawlerCount=${brawlerDenominators.size} " +
            "minBrawlerDenominator=${brawlerDenominators.values.minOrNull() ?: "-"} " +
            "maxBrawlerDenominator=${brawlerDenominators.values.maxOrNull() ?: "-"} distributionValueCount=$distributionValueCount"
        val seasonCounts = counts.rankedSeasonCounts(CURRENT_SEASON_WITHIN_HOURS)
        val nonParticipants =
            rankedSeasonId?.let { counts.rankedNonParticipantCount(rankedSeasonId = it, windowHours = rankedWindowHours) }
        lines +=
            "[playerPercentileJob] 경쟁전 seasonCounts=$seasonCounts participants=${ranked?.denominator ?: "-"} " +
            "nonParticipants=${nonParticipants ?: "-"} currentSeason=${rankedSeasonId ?: "-"} seasonAgeHours=- " +
            "windowHours=${if (rankedSeasonId == null) "-" else rankedWindowHours}"
        lines +=
            "[playerPercentileJob] 분위수 trophyMedian=${top(trophy, 50.0)} trophyTop10=${top(trophy, 10.0)} " +
            "trophyTop1=${top(trophy, 1.0)} rankedMedian=${ranked?.let { top(it, 50.0) } ?: "-"} " +
            "rankedTop10=${ranked?.let { top(it, 10.0) } ?: "-"} rankedTop1=${ranked?.let { top(it, 1.0) } ?: "-"}"
        if (rankedSeasonId != null) {
            lines +=
                "[playerPercentileJob] 경쟁전 창별 " +
                RANKED_WINDOW_HOURS.joinToString(" ") { hours ->
                    val distribution = counts.rankedDistribution(rankedSeasonId, hours)
                    "${hours}h:participants=${distribution.denominator}," +
                        RANKED_PROBES.joinToString(",") { probe -> "$probe=${raw(distribution, probe)}" }
                }
        }
        lines +=
            "[playerPercentileJob] 트로피 창별 " +
            TROPHY_WINDOW_DAYS.joinToString(" ") { days ->
                val distribution = counts.trophyDistribution(days)
                "${days}d:trophyDenominator=${distribution.denominator},trophyMedian=${top(distribution, 50.0)}," +
                    "trophyTop10=${top(distribution, 10.0)},trophyTop1=${top(distribution, 1.0)}," +
                    "minBrawlerDenominator=${counts.brawlerDenominators(days).values.minOrNull() ?: "-"}"
            }
        lines +=
            "[playerPercentileJob] 표기 흔들림 " +
            TROPHY_PROBES.joinToString(" ") { "trophy$it=${fraction(trophy, it)}" } + " " +
            (ranked?.let { distribution -> RANKED_PROBES.joinToString(" ") { "ranked$it=${fraction(distribution, it)}" } } ?: "") +
            " maxBrawler=${maxBrawler ?: "-"} " +
            (
                maxBrawler?.let { id -> BRAWLER_TROPHY_PROBES.joinToString(" ") { "max$it=${fraction(brawlerDistributions[id]!!, it)}" } }
                    ?: ""
            ) +
            " minBrawler=${minBrawler ?: "-"} " +
            (
                minBrawler?.let { id -> BRAWLER_TROPHY_PROBES.joinToString(" ") { "min$it=${fraction(brawlerDistributions[id]!!, it)}" } }
                    ?: ""
            )
        return lines
    }

    private fun top(
        distribution: PlayerPercentileDistribution,
        percent: Double,
    ): String = distribution.valueAtTopPercent(percent)?.toString() ?: "-"

    private fun raw(
        distribution: PlayerPercentileDistribution,
        value: Int,
    ): String =
        PlayerPercentile
            .rawOf(atOrAboveCount = distribution.atOrAboveCount(value), denominator = distribution.denominator)
            ?.toPlainString() ?: "-"

    private fun fraction(
        distribution: PlayerPercentileDistribution,
        value: Int,
    ): String = "${distribution.atOrAboveCount(value)}/${distribution.denominator}:${raw(distribution, value)}"
}
