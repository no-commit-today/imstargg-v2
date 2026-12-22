package com.imstargg.batch.statistics.implement.percentile

import com.imstargg.batch.statistics.domain.percentile.PlayerPercentileCounts
import com.imstargg.batch.statistics.domain.percentile.PlayerPercentileGenerationDraft

/**
 * 다시 세기 한 번의 결과(요약 로그용, `docs/superpowers/specs/2026-12-03-player-percentile-design.md` 3.9).
 *
 * @property generationId 쓴 세대의 번호.
 * @property counts 센 수. 창별 견줌에 쓴다.
 * @property draft 쓴 세대의 초안.
 * @property distributionValueCount 쓴 분포 줄들의 값 가짓수 합.
 * @property stratumCountElapsedMillis 층마다 표본과 풀을 세는 데 걸린 시간. [elapsedMillis] 에 든다.
 * @property elapsedMillis 층을 세는 것부터 쓰기까지 걸린 시간.
 */
class PlayerPercentileRecountResult(
    val generationId: Long,
    val counts: PlayerPercentileCounts,
    val draft: PlayerPercentileGenerationDraft,
    val distributionValueCount: Long,
    val stratumCountElapsedMillis: Long,
    val elapsedMillis: Long,
)
