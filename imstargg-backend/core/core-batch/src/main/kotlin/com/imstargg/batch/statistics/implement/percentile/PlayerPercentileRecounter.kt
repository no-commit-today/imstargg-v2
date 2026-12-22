package com.imstargg.batch.statistics.implement.percentile

import com.imstargg.batch.statistics.domain.percentile.PlayerPercentileCounter
import com.imstargg.batch.statistics.domain.percentile.PlayerPercentileCounts
import com.imstargg.batch.statistics.domain.percentile.PlayerPercentileGenerationDraft
import com.imstargg.batch.statistics.domain.percentile.PlayerPercentileGenerationPlanner
import com.imstargg.batch.statistics.domain.percentile.PlayerPercentileWeights
import com.imstargg.batch.support.transaction.JpaBatchTransactionRunner
import com.imstargg.infrastructure.db.core.statistics.percentile.repository.PlayerPercentileRankedSeasonJpaRepository
import org.springframework.stereotype.Component
import java.time.Duration
import java.time.Instant

/**
 * 백분위 값 테이블을 창으로 다시 세어 한 세대를 낸다(`docs/superpowers/specs/2026-12-03-player-percentile-design.md` 3.5 의 다시 세기).
 *
 * 값 줄을 흘려 읽으며 세고, 시즌 기록과 함께 세대의 초안을 정한 뒤 [PlayerPercentileGenerationWriter] 로 쓴다.
 * 읽기와 시즌 기록 읽기는 저마다의 트랜잭션에서 한다. 배치 스텝의 영속성 컨텍스트에 쌓이지 않게 하려는 것이다.
 *
 * 값 줄을 읽기 전에 층마다 표본과 풀을 세어 가중치를 낸다
 * (`docs/superpowers/specs/2026-12-22-player-percentile-registration-weight-design.md` 4.2).
 */
@Component
class PlayerPercentileRecounter(
    private val stratumCountReader: PlayerPercentileStratumCountReader,
    private val reader: PlayerPercentileValueReader,
    private val writer: PlayerPercentileGenerationWriter,
    private val rankedSeasonRepository: PlayerPercentileRankedSeasonJpaRepository,
    private val transactionRunner: JpaBatchTransactionRunner,
    private val properties: PlayerPercentileProperties,
) {
    /** @param referenceAt 기준 시각. 옮긴 지점이고 배치의 시계가 아니다. */
    fun recount(referenceAt: Instant): PlayerPercentileRecountResult {
        val startedAt = System.nanoTime()
        // 표본을 먼저 센다. 그래야 표본의 줄이 모두 풀의 수에 든다
        val sampleCounts =
            stratumCountReader.readSampleCounts(
                receivedAfter = referenceAt.minus(Duration.ofDays(properties.trophyWindowDays.toLong())),
                receivedAtOrBefore = referenceAt,
            )
        val poolCounts = stratumCountReader.readPoolCounts()
        val stratumCountElapsedMillis = elapsedMillisSince(startedAt)
        val counter =
            PlayerPercentileCounter(
                referenceAt = referenceAt,
                trophyWindowDays = properties.trophyWindowDays,
                rankedWindowCapHours = properties.rankedWindowCapHours,
                trophyWeights = PlayerPercentileWeights.of(poolCounts = poolCounts, sampleCounts = sampleCounts),
            )
        // 트로피 창 설정과 상관없이 가장 긴 창을 읽는다. 창별 견줌에 쓴다. 창 밖의 줄은 카운터가 거른다
        reader.read(from = referenceAt.minus(MAX_WINDOW)) { counter.add(it) }
        val counts = counter.counts()
        checkSampleUnchanged(sampleCounts = sampleCounts, counts = counts)
        val draft =
            PlayerPercentileGenerationPlanner.plan(
                referenceAt = referenceAt,
                counts = counts,
                firstSeenAtBySeasonId = readFirstSeenAtBySeasonId(),
                rankedWindowDivisor = properties.rankedWindowDivisor,
                rankedWindowCapHours = properties.rankedWindowCapHours,
                rankedWeightsOf = { hours ->
                    PlayerPercentileWeights.of(poolCounts = poolCounts, sampleCounts = counts.sampleCountsByStratum(hours))
                },
            )
        val generationId = writer.write(draft)
        return PlayerPercentileRecountResult(
            generationId = generationId,
            counts = counts,
            draft = draft,
            distributionValueCount = distributionValueCountOf(draft),
            stratumCountElapsedMillis = stratumCountElapsedMillis,
            elapsedMillis = elapsedMillisSince(startedAt),
        )
    }

    /** 먼저 센 표본과 읽으면서 센 표본이 다르면 그 사이 값 줄이 바뀐 것이다(겹친 실행). 가중치가 읽은 줄과 맞지 않으므로 실패한다. */
    private fun checkSampleUnchanged(
        sampleCounts: Map<Int, Long>,
        counts: PlayerPercentileCounts,
    ) {
        val countedSampleCounts = counts.sampleCountsByStratum(counts.trophyWindowDays * HOURS_PER_DAY)
        check(countedSampleCounts == sampleCounts) {
            val changes = sampleChangesOf(sampleCounts = sampleCounts, countedSampleCounts = countedSampleCounts)
            "표본을 센 뒤 값 줄이 바뀌었다: (층=먼저 센 수→읽으며 센 수) $changes"
        }
    }

    /** 표본 수가 다른 층만 층의 차례로 적는다. 실패 알림은 길면 잘리므로 같은 층은 뺀다. */
    private fun sampleChangesOf(
        sampleCounts: Map<Int, Long>,
        countedSampleCounts: Map<Int, Long>,
    ): String =
        (sampleCounts.keys + countedSampleCounts.keys)
            .sorted()
            .filter { sampleCounts[it] != countedSampleCounts[it] }
            .joinToString { "$it=${sampleCounts[it] ?: 0L}→${countedSampleCounts[it] ?: 0L}" }

    private fun elapsedMillisSince(startedAt: Long): Long = (System.nanoTime() - startedAt) / 1_000_000

    /** 시즌 기록 전체. 기록이 하나도 없었는지는 계획이 이 맵으로 가린다. */
    private fun readFirstSeenAtBySeasonId(): Map<Int, Instant?> =
        transactionRunner.run { _, _ ->
            rankedSeasonRepository.findAll().associate { it.rankedSeasonId to it.firstSeenAt }
        }

    /** 쓰는 분포 줄(총 트로피, 경쟁전, 브롤러마다)의 값 가짓수 합. */
    private fun distributionValueCountOf(draft: PlayerPercentileGenerationDraft): Long =
        listOfNotNull(draft.trophy, draft.ranked)
            .plus(draft.brawlerTrophies.values)
            .sumOf { it.countsByValue.size.toLong() }

    companion object {
        private const val HOURS_PER_DAY = 24
        private val MAX_WINDOW: Duration = Duration.ofDays(PlayerPercentileCounter.MAX_TROPHY_WINDOW_DAYS.toLong())
    }
}
