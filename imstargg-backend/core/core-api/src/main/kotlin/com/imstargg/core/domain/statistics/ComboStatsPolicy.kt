package com.imstargg.core.domain.statistics

/**
 * 조합(2인·3인)·카운터 통계의 최소 표본과 응답 상위 N, 조합 목록의 정렬 값.
 *
 * | 목록 | 하한 | 상위 N | 정렬 |
 * |---|---|---|---|
 * | 브롤러 기준 2인·3인 | [BRAWLER_MIN_BATTLE_COUNT] | [BRAWLER_TOP_N] | 수축 승률 내림차순 |
 * | 브롤러 기준 카운터 | [BRAWLER_MIN_BATTLE_COUNT] | [BRAWLER_TOP_N] | `winRate` 오름차순 |
 *
 * ## 근거 (2026-11 스펙 B 결정 9, 부록 B.1)
 * - 하한: 이전 이벤트 패널은 승률순 상위 10 중 30판 미만이 판수 가중 56~86%(10판 미만 35~57%)였다.
 *   얇은 표본이 승률 극단값으로 위에 올라오므로, 30판 미만은 목록에서 뺀다.
 * - 상위 N: 3인 조합은 상한이 없으면 Redis 캐시 항목 하나가 최대 약 1.3MB 다. 캐시에는 하한·상위 N 을
 *   적용한 결과만 저장한다. 2인·카운터는 짝이 107개 이하라 실제로는 상한에 걸리지 않는다.
 * - 상위 티어는 하한을 넘는 조합이 적어 빈 목록이 날 수 있다. 값을 바꿀 때는 캐시 키 버전도 올린다.
 *
 * ## 목록 순서 (2026-11 패치 통계 전환 스펙 3.3, 결정 6)
 * 조합 목록은 등급 없이 수축 승률 내림차순으로만 정한다. 승률이 같으면 판 수가 많은 쪽, 그다음 짝 id 순이다.
 * - 수축 판 수 [SHRINKAGE_BATTLE_COUNT] 는 1인 티어 점수의 수축 판 수에서 온 값이다.
 * - 기준 승률은 전역 0.5 가 아니라 X 자기 평균([baselineWinRate])이다. 조합 재설계 설계(2026-11-04) §8 8번이
 *   0.5 로 고정한 까닭은 같은 조합의 등급이 화면마다 달라지지 않게, 그리고 전체 순위를 맞추기 위해서였다.
 *   등급과 전체 순위가 없어졌으므로 이 까닭은 사라졌다. 0.5 를 두면 평균 승률이 낮은 브롤러의 화면에서
 *   표본이 적은 조합이 위로 올라온다.
 * - 기준은 하한을 적용하기 전 X 의 조합 전부로 낸다. 하한 아래 조합도 X 의 실제 성적이기 때문이다.
 */
object ComboStatsPolicy {
    /** 브롤러 기준 2인·3인·카운터 목록에 남기는 최소 판 수(`battleCount` 이상). */
    const val BRAWLER_MIN_BATTLE_COUNT = 30L

    /** 브롤러 기준 2인·3인·카운터 목록의 최대 항목 수. */
    const val BRAWLER_TOP_N = 200

    /** 목록 순서를 정하는 수축 승률의 수축 판 수. */
    const val SHRINKAGE_BATTLE_COUNT = 300.0

    private const val DEFAULT_BASELINE_WIN_RATE = 0.5

    /**
     * 수축 기준 승률 = `Σ승 ÷ Σ(승 + 패)`. 분모가 0 이면 50% 다.
     */
    fun baselineWinRate(resultCounts: Collection<ResultCount>): Double {
        val decided = resultCounts.sumOf { it.victoryCount + it.defeatCount }
        if (decided == 0L) return DEFAULT_BASELINE_WIN_RATE
        return resultCounts.sumOf { it.victoryCount }.toDouble() / decided
    }

    /**
     * 수축 승률 = `(n × 승률 + 300 × 기준 승률) ÷ (n + 300)`. n 은 무승부까지 센 전투 수다.
     * 전투가 없으면 기준 승률이다.
     */
    fun shrunkWinRate(
        resultCount: ResultCount,
        baselineWinRate: Double,
    ): Double {
        val n = resultCount.totalCount.toDouble()
        return (n * resultCount.winRate + SHRINKAGE_BATTLE_COUNT * baselineWinRate) / (n + SHRINKAGE_BATTLE_COUNT)
    }
}
