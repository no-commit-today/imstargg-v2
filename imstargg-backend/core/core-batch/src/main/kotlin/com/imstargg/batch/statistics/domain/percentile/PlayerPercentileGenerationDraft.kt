package com.imstargg.batch.statistics.domain.percentile

import java.time.Instant

/**
 * 쓰기 전의 세대 한 벌. 한 번의 다시 세기에서 나온 지표마다의 분포다. 분포는 모두 층의 가중치로 센 것이다.
 *
 * @property trophyWindowHours 총 트로피 · 브롤러 트로피를 센 창의 길이(시간).
 * @property trophyWeights 총 트로피 · 브롤러 트로피에 쓴 가중치.
 * @property rankedWindow 경쟁전 창. 24시간 안의 줄에 현재 시즌이 없으면 null 이다.
 * @property rankedWeights 경쟁전에 쓴 가중치. [rankedWindow] 의 창으로 냈다. [rankedWindow] 가 null 이면 null 이다.
 * @property ranked 현재 시즌에 참가한 계정의 점수 분포. [rankedWindow] 가 null 이면 null 이다.
 *   표본의 계정 수가 하한에 못 미쳐도 낸다. 값을 내지 않는 것은 읽는 쪽이 정한다.
 * @property brawlerTrophies 브롤러 ID → 그 브롤러를 가진 계정의 트로피 분포. 창 안에 센 계정이 없는 브롤러는 없다.
 */
data class PlayerPercentileGenerationDraft(
    val referenceAt: Instant,
    val trophyWindowHours: Int,
    val trophyWeights: PlayerPercentileWeights,
    val rankedWindow: PlayerPercentileRankedWindow?,
    val rankedWeights: PlayerPercentileWeights?,
    val trophy: PlayerPercentileDistribution,
    val ranked: PlayerPercentileDistribution?,
    val brawlerTrophies: Map<Long, PlayerPercentileDistribution>,
)
