package com.imstargg.api.statistics.domain

import com.imstargg.core.enums.CollectionEventModeType

object StatsRate {
    /**
     * 3명 팀에서 X 의 짝 수. X 의 팀 하나는 X 기준 2인 줄 둘로 쌓인다.
     * 결과형 수집 모드가 모두 2×3 이라는 전제([CollectionEventModeType.RESULT_SLOTS_PER_GAME])에서 나온다.
     */
    const val PAIRS_PER_BRAWLER = 2

    /**
     * 한 게임에서 X 가 만나는 적 수(상대 팀 3명). 카운터 테이블에서 X 의 게임 하나는 X 기준 행 3개로 쌓인다.
     * 결과형 모드가 모두 2×3 이라는 전제([CollectionEventModeType.RESULT_SLOTS_PER_GAME])에서 나온다.
     */
    const val ENEMY_SLOTS_PER_GAME = 3

    fun winRate(
        victoryCount: Long,
        defeatCount: Long,
    ): Double {
        val total = victoryCount + defeatCount
        return if (total > 0) victoryCount.toDouble() / total else 0.0
    }

    /**
     * 결과형 슬롯 합을 게임 수로 환산한다. `슬롯 합 ÷ 6` 이고 정수 나눗셈이라 나머지는 버린다.
     * 6 은 [CollectionEventModeType.RESULT_SLOTS_PER_GAME] 이다.
     *
     * - 1인 통계만 쓴다. 조합·카운터 분모는 각 테이블에서 낸다([pairTeamCount]·[enemyGameCount]).
     * - 이벤트마다 나누지 않고 합산 후 한 번 나눈다. 결과형 수집 모드가 모두 2×3 이라 이벤트마다 슬롯 수가 달라지지 않는다
     *   (`docs/superpowers/specs/2026-11-03-stats-event-mode-whitelist-design.md` 3.3). 이 동작은 `BrawlerResultStatsTest` 가 고정한다.
     *
     * @param resultSlotSum 조회 범위 안 결과형 통계의 슬롯 합 (victory + defeat + draw)
     */
    fun resultGameCount(resultSlotSum: Long): Long = resultSlotSum / CollectionEventModeType.RESULT_SLOTS_PER_GAME

    /**
     * X 기준 2인 줄 합을 X 의 팀 수로 환산한다. `줄 합 ÷ 2`([PAIRS_PER_BRAWLER]) 이고 정수 나눗셈이라 나머지는 버린다.
     * 2인 조합 픽률의 분모다(`docs/superpowers/specs/2026-11-16-patch-statistics-switch-design.md` 3.3).
     *
     * 2인 줄은 X 기준이고 상위 티어도 X 본인 트로피로 판정해, 3명 팀이면 X 의 팀 하나가 줄 둘로 쌓인다.
     * 2×3 이 아닌 전투가 섞인 기간은 근사다(같은 문서 결정 14).
     *
     * @param pairSlotSum 조회 조건(패치, 티어 구간) 안 X 기준 2인 줄의 `total_count` 합. 하한을 적용하기 전 전부다.
     */
    fun pairTeamCount(pairSlotSum: Long): Long = pairSlotSum / PAIRS_PER_BRAWLER

    /**
     * X 기준 카운터 슬롯 합을 X 의 게임 수로 환산한다. `슬롯 합 ÷ 3`([ENEMY_SLOTS_PER_GAME]) 이고 정수 나눗셈이라
     * 나머지는 버린다. 카운터 픽률의 분모다(`docs/superpowers/specs/2026-11-04-combo-stats-redesign-design.md` 결정 12).
     *
     * @param enemySlotSum 조회 조건(패치, 티어 구간) 안 X 기준 카운터 행의 `total_count` 합
     */
    fun enemyGameCount(enemySlotSum: Long): Long = enemySlotSum / ENEMY_SLOTS_PER_GAME

    /**
     * 픽률 = 항목(브롤러/조합/상대) 등장 수 / 분모.
     *
     * **분모·분자 의미의 단일 정본** (Result/Pair/Enemy 통계 공통):
     * - 1인 통계 분모 `totalBattleCount` 는 **게임 수** 여야 한다(슬롯 합이 아니다). 슬롯 합 ↔ 게임 수 환산 규칙은 [resultGameCount] 참조.
     * - 조합 픽률 = X 의 팀 중 그 짝(들)과 함께한 비율. 분모는 X 기준 줄의 합에서 낸 X 의 팀 수다
     *   (`docs/superpowers/specs/2026-11-16-patch-statistics-switch-design.md` 3.3). 2인은 [pairTeamCount] 로 바꾸고,
     *   3인은 줄 하나가 팀 하나라 합 그대로다. 하한 아래 줄도 분모에 든다.
     * - 카운터 픽률 = X 의 게임 중 Y 를 만난 비율. 분모는 X 기준 카운터 행의 합을 [enemyGameCount] 로 바꾼 X 의 게임 수다.
     * - item 단위 `battleCount` 는 **해당 항목의 슬롯 수** 다. 전역 게임 수를 복사하면 모든 항목의 전투 수가 같게 보인다.
     *
     * Pair/Trio/Enemy 통계 클래스는 구조가 닮았지만 **중복 유지가 의도된 설계**다.
     * 이 규칙을 고칠 때는 각 사본의 단위 테스트(BrawlerResultStatsTest, BrawlerPairResultStatsTest,
     * BrawlerTrioResultStatsTest, BrawlerEnemyResultStatsTest)를 함께 갱신할 것.
     */
    fun pickRate(
        battleCount: Long,
        totalBattleCount: Long,
    ): Double = if (totalBattleCount > 0) battleCount.toDouble() / totalBattleCount else 0.0

    /**
     * 밴 슬롯 합을 밴 전투 수로 환산한다. `밴 슬롯 합 ÷ 6` 이고 정수 나눗셈이라 나머지는 버린다.
     * 6 은 [CollectionEventModeType.RESULT_SLOTS_PER_GAME] 이다. 밴 전투는 여섯 밴 슬롯이 모두 찬 경쟁전 전투다.
     *
     * 밴률의 분모다. 브롤러로 거르기 전 범위의 밴 줄 전부에서 낸다(밴만 되고 픽이 없는 브롤러의 슬롯도 든다).
     *
     * @param banSlotSum 조회 범위 안 밴 통계 줄 전부의 `total_count` 합
     */
    fun banBattleCount(banSlotSum: Long): Long = banSlotSum / CollectionEventModeType.RESULT_SLOTS_PER_GAME

    /**
     * 밴률 = X 가 밴된 전투 수 ÷ 밴 전투 수([banBattleCount]).
     *
     * 밴 전투 수가 0 이면 null 이다(밴 데이터가 없는 범위). 밴 전투가 있는데 X 가 밴된 적이 없으면 0.0 이다.
     *
     * @param bannedBattleCount 조회 범위 안 X 의 밴 통계 줄 `battle_count` 합
     * @param banBattleCount 범위의 밴 줄 전부에서 낸 밴 전투 수. 거르기 전 값이다.
     */
    fun banRate(
        bannedBattleCount: Long,
        banBattleCount: Long,
    ): Double? = if (banBattleCount > 0) bannedBattleCount.toDouble() / banBattleCount else null

    fun starPlayerRate(
        starPlayerCount: Long,
        totalBattleCount: Long,
    ): Double = if (totalBattleCount > 0) starPlayerCount.toDouble() / totalBattleCount else 0.0
}
