package com.imstargg.batch.statistics.domain.percentile

import com.imstargg.core.enums.PlayerEmptyAccountPolicy
import com.imstargg.core.enums.RankedParticipationPolicy
import java.time.Instant
import java.time.temporal.ChronoUnit

/**
 * 계정을 하나씩 받아 지표마다 값별 계정 수를 센다(`docs/superpowers/specs/2026-12-03-player-percentile-design.md` 3.5 의 다시 세기).
 *
 * 창은 `(referenceAt − 창, referenceAt]` 이다. 줄의 나이(`referenceAt − receivedAt`)를 하루로 나눈 날 슬롯, 한 시간으로 나눈
 * 시간 슬롯에 갈라 세어 두고, 창은 [PlayerPercentileCounts] 가 슬롯을 합쳐 낸다. 경쟁전은 현재 시즌이 정해지기 전에 세므로
 * (시즌 ID, 시간 슬롯)마다 센다.
 *
 * 슬롯마다 값을 인덱스로 하는 늘어나는 [IntArray] 로 센다. 값마다 맵에 담으면 힙이 모자란다.
 *
 * 같은 줄을 층의 가중치로도 센다(`docs/superpowers/specs/2026-12-22-player-percentile-registration-weight-design.md` 4.2).
 * 트로피 창은 읽기 전에 정해져 있어 값마다 가중치를 바로 더한다. 경쟁전은 창이 뒤에 정해지므로 상한 안의 참가 줄을 모아 둔다.
 * 층마다 값 배열을 두면 힙이 층의 수에 비례해 늘므로 두지 않는다.
 *
 * [counts] 는 센 배열을 복사하지 않고 넘기므로, 그 뒤에는 더할 수 없다.
 *
 * @property trophyWindowDays 가중해 세는 트로피 창(일).
 * @property rankedWindowCapHours 경쟁전 창의 상한(시간). 가중한 경쟁전 분포는 이 시간 안의 창으로만 낼 수 있다.
 * @property trophyWeights 트로피 창의 가중치.
 */
class PlayerPercentileCounter(
    private val referenceAt: Instant,
    private val trophyWindowDays: Int,
    private val rankedWindowCapHours: Int,
    private val trophyWeights: PlayerPercentileWeights,
) {
    private var readCount = 0L
    private var notFoundCount = 0L
    private var emptyAccountCount = 0L
    private val trophyCountsByDaySlot = emptySlots(MAX_TROPHY_WINDOW_DAYS)
    private val brawlerTrophyCountsByDaySlot = HashMap<Long, Array<IntArray>>()
    private val rankedEloCountsByHourSlot = HashMap<Int, Array<IntArray>>()
    private val rankedNonParticipantCountsByHourSlot = HashMap<Int, LongArray>()
    private val sampleCountsByHourSlot = Array(MAX_RANKED_WINDOW_HOURS) { NO_SAMPLE_COUNTS }
    private var weightedTrophyCounts = NO_WEIGHTED_COUNTS
    private val weightedBrawlerTrophyCounts = HashMap<Long, DoubleArray>()
    private val rankedAccounts = PlayerPercentileRankedAccounts()
    private var counted = false

    init {
        require(trophyWindowDays in 1..MAX_TROPHY_WINDOW_DAYS) { "트로피 창은 1~${MAX_TROPHY_WINDOW_DAYS}일이어야 한다: $trophyWindowDays" }
        require(rankedWindowCapHours in 1..MAX_RANKED_WINDOW_HOURS) {
            "경쟁전 창의 상한은 1~${MAX_RANKED_WINDOW_HOURS}시간이어야 한다: $rankedWindowCapHours"
        }
    }

    fun add(account: PlayerPercentileAccount) {
        check(!counted) { "센 수를 낸 뒤에는 더할 수 없다" }
        readCount++
        // 받은 시각이 기준 시각보다 늦은 줄은 겹친 실행에서만 생긴다. 초 단위로 자르면 1초 안의 차이가 나이 0 이 되므로 시각끼리 견준다
        if (account.receivedAt.isAfter(referenceAt)) return
        // 나이가 음수가 아니므로 초 단위로 자른 값이 내림이고, 두 슬롯을 모두 이 나이에서 바로 낸다
        val ageSeconds = account.receivedAt.until(referenceAt, ChronoUnit.SECONDS)
        val daySlot = ageSeconds / SECONDS_PER_DAY
        val hourSlot = ageSeconds / SECONDS_PER_HOUR
        val inTrophyWindow = daySlot < MAX_TROPHY_WINDOW_DAYS
        val inRankedWindow = hourSlot < MAX_RANKED_WINDOW_HOURS
        if (!inTrophyWindow && !inRankedWindow) return
        val stratum = PlayerPercentileStratum.of(account.collectionPlayerId)
        // 풀의 줄 수에 없는 태그와 빈 계정도 들므로 표본의 줄 수도 거르기 앞에서 센다
        if (inRankedWindow) addSample(stratum = stratum, hourSlot = hourSlot.toInt())
        if (!account.found) {
            notFoundCount++
            return
        }
        if (isEmptyAccount(account)) {
            emptyAccountCount++
            return
        }
        if (inTrophyWindow) addTrophies(account = account, stratum = stratum, daySlot = daySlot.toInt())
        if (inRankedWindow) addRanked(account = account, stratum = stratum, hourSlot = hourSlot.toInt())
    }

    fun counts(): PlayerPercentileCounts {
        counted = true
        return PlayerPercentileCounts(
            readCount = readCount,
            notFoundCount = notFoundCount,
            emptyAccountCount = emptyAccountCount,
            trophyCountsByDaySlot = trophyCountsByDaySlot,
            brawlerTrophyCountsByDaySlot = brawlerTrophyCountsByDaySlot,
            rankedEloCountsByHourSlot = rankedEloCountsByHourSlot,
            rankedNonParticipantCountsByHourSlot = rankedNonParticipantCountsByHourSlot,
            trophyWindowDays = trophyWindowDays,
            rankedWindowCapHours = rankedWindowCapHours,
            trophyWeights = trophyWeights,
            sampleCountsByHourSlot = sampleCountsByHourSlot,
            weightedTrophyCounts = weightedTrophyCounts,
            weightedBrawlerTrophyCounts = weightedBrawlerTrophyCounts,
            rankedAccounts = rankedAccounts,
        )
    }

    private fun isEmptyAccount(account: PlayerPercentileAccount): Boolean =
        PlayerEmptyAccountPolicy.isEmpty(
            trophies = account.trophies,
            highestTrophies = account.highestTrophies,
            expLevel = account.expLevel,
            brawlerCount = account.brawlerCount,
            victories3vs3 = account.victories3vs3,
            victoriesSolo = account.victoriesSolo,
            victoriesDuo = account.victoriesDuo,
        )

    private fun addSample(
        stratum: Int,
        hourSlot: Int,
    ) {
        val counts = sampleCountsByHourSlot[hourSlot]
        if (stratum >= counts.size) {
            sampleCountsByHourSlot[hourSlot] = counts.copyOf(maxOf(stratum + 1, counts.size * 2))
        }
        sampleCountsByHourSlot[hourSlot][stratum]++
    }

    /** 날 슬롯에 세고, 가중하는 창 안이면 층의 가중치도 더한다. 묶음은 한 번만 훑는다. */
    private fun addTrophies(
        account: PlayerPercentileAccount,
        stratum: Int,
        daySlot: Int,
    ) {
        val weighted = daySlot < trophyWindowDays
        val weight = if (weighted) trophyWeights.weightOf(stratum) else 0.0
        increment(countsBySlot = trophyCountsByDaySlot, slot = daySlot, value = account.trophies)
        if (weighted) {
            weightedTrophyCounts = addWeight(weightedCounts = weightedTrophyCounts, value = account.trophies, weight = weight)
        }
        // 묶음의 키를 풀지 않고 그대로 찾는다. Long 으로 풀었다 다시 싸면 브롤러마다 객체가 생긴다
        for (entry in account.trophiesByBrawlerId.entries) {
            val countsBySlot = brawlerTrophyCountsByDaySlot.getOrPut(entry.key) { emptySlots(MAX_TROPHY_WINDOW_DAYS) }
            increment(countsBySlot = countsBySlot, slot = daySlot, value = entry.value)
            if (weighted) {
                val weightedCounts = weightedBrawlerTrophyCounts[entry.key] ?: NO_WEIGHTED_COUNTS
                val added = addWeight(weightedCounts = weightedCounts, value = entry.value, weight = weight)
                if (added !== weightedCounts) weightedBrawlerTrophyCounts[entry.key] = added
            }
        }
    }

    /** [value] 의 자리에 [weight] 를 더한다. 배열이 짧으면 값이 들어가고 두 배 이상이 되게 늘린 새 배열을, 아니면 받은 배열을 돌려준다. */
    private fun addWeight(
        weightedCounts: DoubleArray,
        value: Int,
        weight: Double,
    ): DoubleArray {
        val target =
            if (value < weightedCounts.size) weightedCounts else weightedCounts.copyOf(maxOf(value + 1, weightedCounts.size * 2))
        target[value] += weight
        return target
    }

    private fun addRanked(
        account: PlayerPercentileAccount,
        stratum: Int,
        hourSlot: Int,
    ) {
        val rankedSeasonId = account.rankedSeasonId
        // 시즌이 현재 시즌인지는 합칠 때 가린다. 여기서는 줄의 시즌을 현재 시즌 자리에도 넣어 점수만으로 가린다
        val participant =
            RankedParticipationPolicy.isParticipant(
                rankedSeasonId = rankedSeasonId,
                currentRankedSeasonId = rankedSeasonId,
                rankedRank = account.rankedRank,
                rankedElo = account.rankedElo,
                highestSeasonRankedElo = account.highestSeasonRankedElo,
            )
        if (participant) {
            val countsBySlot = rankedEloCountsByHourSlot.getOrPut(rankedSeasonId) { emptySlots(MAX_RANKED_WINDOW_HOURS) }
            increment(countsBySlot = countsBySlot, slot = hourSlot, value = account.rankedElo)
            if (hourSlot < rankedWindowCapHours) {
                rankedAccounts.add(
                    rankedSeasonId = rankedSeasonId,
                    rankedElo = account.rankedElo,
                    stratum = stratum,
                    hourSlot = hourSlot,
                )
            }
        } else {
            rankedNonParticipantCountsByHourSlot.getOrPut(rankedSeasonId) { LongArray(MAX_RANKED_WINDOW_HOURS) }[hourSlot]++
        }
    }

    /** [countsBySlot] 의 [slot] 에서 [value] 의 수를 하나 올린다. 배열이 짧으면 값이 들어가고 두 배 이상이 되게 늘린다. */
    private fun increment(
        countsBySlot: Array<IntArray>,
        slot: Int,
        value: Int,
    ) {
        require(value >= 0) { "음수 값은 셀 수 없다: $value" }
        val counts = countsBySlot[slot]
        if (value >= counts.size) {
            countsBySlot[slot] = counts.copyOf(maxOf(value + 1, counts.size * 2))
        }
        countsBySlot[slot][value]++
    }

    private fun emptySlots(slotCount: Int): Array<IntArray> = Array(slotCount) { NO_COUNTS }

    companion object {
        const val MAX_TROPHY_WINDOW_DAYS = 7
        const val MAX_RANKED_WINDOW_HOURS = 168
        private const val SECONDS_PER_DAY = 86_400L
        private const val SECONDS_PER_HOUR = 3_600L

        /** 아직 센 값이 없는 슬롯. 길이가 0 이라 처음 셀 때 새 배열로 바뀌므로 여러 슬롯이 함께 가리켜도 된다. */
        private val NO_COUNTS = IntArray(0)
        private val NO_SAMPLE_COUNTS = LongArray(0)
        private val NO_WEIGHTED_COUNTS = DoubleArray(0)
    }
}
