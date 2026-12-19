package com.imstargg.worker.brawlstars.implement.collection

import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionPlayerEntity
import com.imstargg.worker.brawlstars.domain.collection.CollectionPlayerCandidateRate
import org.springframework.stereotype.Component
import kotlin.math.ceil

/**
 * 조건에 맞는 플레이어를 [neededCount] 명 채우려 한다. 후보 읽기는 [MAX_READ_COUNT] 번까지만 한다 —
 * 통계 수집은 하나뿐인 스케줄 스레드에서 돌아, 끝없이 다시 읽으면 워커의 모든 스케줄이 멈춘다.
 */
@Component
class CollectionPlayerTargetReader(
    private val candidateReader: CollectionPlayerCandidateReader,
) {
    /**
     * 첫 읽기는 [rate] 의 추정값으로, 다시 읽을 때는 추정값과 이 틱에서 본 비율 가운데 작은 쪽으로 고를 ID 의 수를 정한다.
     * 읽을 때마다 고른 수와 맞은 수(필요한 수로 자르기 전)를 [rate] 에 적는다.
     */
    fun read(
        neededCount: Int,
        rate: CollectionPlayerCandidateRate,
        isTarget: (CollectionPlayerEntity) -> Boolean,
    ): CollectionPlayerTargets {
        val cap = neededCount * ID_COUNT_CAP_MULTIPLIER
        val playersById = LinkedHashMap<Long, CollectionPlayerEntity>()
        var idCount = 0
        var candidateCount = 0
        var targetCount = 0
        var readCount = 0
        while (readCount < MAX_READ_COUNT) {
            val needed = neededCount - playersById.size
            if (needed <= 0) break
            val requestedIdCount =
                if (readCount == 0) {
                    rate.idCountFor(neededCount = needed, margin = MARGIN, cap = cap)
                } else {
                    rereadIdCount(needed = needed, rate = rate, idCountSoFar = idCount, targetCountSoFar = targetCount, cap = cap)
                }
            val candidates = candidateReader.read(requestedIdCount)
            readCount++
            val targets = candidates.players.filter(isTarget)
            rate.record(idCount = candidates.idCount, targetCount = targets.size)
            idCount += candidates.idCount
            candidateCount += candidates.players.size
            targetCount += targets.size
            targets
                .asSequence()
                .filter { it.id!! !in playersById }
                .take(needed)
                .forEach { playersById[it.id!!] = it }
        }
        return CollectionPlayerTargets(
            players = playersById.values.toList(),
            idCount = idCount,
            candidateCount = candidateCount,
            targetCount = targetCount,
            readCount = readCount,
        )
    }

    /**
     * 추정값과 이 틱에서 본 비율 가운데 작은 쪽(하한 [CollectionPlayerCandidateRate.MIN_VALUE])으로 낸 수.
     * 비율이 작을수록 수가 크므로 두 수의 큰 쪽을 쓴다. 본 비율은 나눗셈을 마지막에 해 실수 오차로 하나 더 고르지 않게 한다.
     */
    private fun rereadIdCount(
        needed: Int,
        rate: CollectionPlayerCandidateRate,
        idCountSoFar: Int,
        targetCountSoFar: Int,
        cap: Int,
    ): Int {
        val byEstimate = rate.idCountFor(neededCount = needed, margin = MARGIN, cap = cap)
        if (idCountSoFar == 0) return byEstimate
        val seenRate = targetCountSoFar.toDouble() / idCountSoFar
        val byThisTick =
            if (seenRate <= CollectionPlayerCandidateRate.MIN_VALUE) {
                ceil(needed * MARGIN / CollectionPlayerCandidateRate.MIN_VALUE)
            } else {
                ceil(needed * MARGIN * idCountSoFar / targetCountSoFar)
            }
        return maxOf(byEstimate, byThisTick.toInt()).coerceAtMost(cap).coerceAtLeast(needed)
    }

    companion object {
        const val MAX_READ_COUNT = 3
        const val MARGIN = 2.0
        const val ID_COUNT_CAP_MULTIPLIER = 40
    }
}
