package com.imstargg.core.batch.domain.statistics.patch

/**
 * 전투를 패치 통계의 키별 값으로 모은다. 저장 단위 하나, 또는 범위를 맞추는 하루마다 새로 만든다.
 *
 * ## 공통 집계 규칙
 * - **집계 키**: 티어 구간 + 집계기별 차원. 패치와 날짜는 키에 없다(호출하는 쪽이 패치별로 나눠 집계한다)
 * - **티어 구간**: [com.imstargg.core.enums.StatsTierRange.resolveAll] 로 정한다. 하나의 전투가 여러 티어 구간에 동시에 집계될 수 있다
 * - **알 수 없는 전투 유형/결과**: 파싱할 수 없으면 그 전투를 건너뛴다
 * - **봇 전투**: 봇 전투([com.imstargg.core.batch.domain.statistics.StatsBotBattlePolicy])는 전투 단위로 건너뛴다.
 *   티어 구간을 정하기 전이라 어느 티어 줄에도 들지 않는다
 */
interface PatchStatsAggregator<TBattle> {
    fun aggregate(battle: TBattle)

    /**
     * 키마다 한 줄. 훑을 때 한 줄씩 만들어 주고 목록으로 모아 두지 않는다
     * (3인 조합 하루치는 100만 줄을 넘어, 목록으로 만들면 집계 맵의 1.6배를 더 쥔다).
     * 다 훑기 전에 [aggregate] 를 부르지 않는다.
     */
    fun toCounts(): Sequence<PatchStatsCount>
}
