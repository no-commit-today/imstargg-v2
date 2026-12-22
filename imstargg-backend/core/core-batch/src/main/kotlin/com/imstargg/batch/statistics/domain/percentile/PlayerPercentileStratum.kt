package com.imstargg.batch.statistics.domain.percentile

/**
 * 풀 ID 를 [SIZE] 개씩 나눈 층. ID 는 등록한 차례라, 한 층의 계정은 등록 시기가 비슷하다
 * (`docs/superpowers/specs/2026-12-22-player-percentile-registration-weight-design.md` 4.2).
 */
object PlayerPercentileStratum {
    const val SIZE = 500_000L

    fun of(collectionPlayerId: Long): Int = (collectionPlayerId / SIZE).toInt()
}
