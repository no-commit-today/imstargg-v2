package com.imstargg.batch.statistics.domain.percentile

import java.time.Instant

/**
 * 세대의 경쟁전 창. 현재 시즌과 그 시즌의 나이, 고른 창의 길이다.
 *
 * @property firstSeenAt 시즌 기록이 지니는 그 시즌의 처음 보인 때. 기록에 있으면 그 값이고, 처음 봤으면 기준 시각이다.
 *   null 이면 처음 보인 때를 모른다(기록이 하나도 없던 첫 실행에서 본 시즌).
 * @property seasonAgeHours 시간 단위로 올린 시즌 나이. 처음 보인 때를 모르면 null 이다.
 * @property windowHours 고른 창의 길이(시간). 창은 `(기준 시각 − 창, 기준 시각]` 이다.
 * @property firstSeen 이 실행이 그 시즌을 처음 봤다(시즌 기록에 줄을 넣어야 한다).
 */
data class PlayerPercentileRankedWindow(
    val rankedSeasonId: Int,
    val firstSeenAt: Instant?,
    val seasonAgeHours: Long?,
    val windowHours: Int,
    val firstSeen: Boolean,
)
