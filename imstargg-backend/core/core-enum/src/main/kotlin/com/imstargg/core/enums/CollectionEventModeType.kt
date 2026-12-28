package com.imstargg.core.enums

import java.time.LocalDate

/**
 * 통계 수집 유형. 모드 → 유형 대응은 DB `stats_event_mode` 에 있고, 관리자 화면에서 정한다.
 * 유형별 규칙(결과형/순위형, 팀 수, 팀당 인원)만 이 enum 이 단일 출처로 갖는다.
 * 대응이 없는 모드의 전투는 core-worker 수집 단계에서 버린다.
 *
 * battlelog 의 `battle.mode` 문자열은 믿을 수 없어(45 는 `brawlBall`, 48 은 `siege` 로 온다) 모드는 `modeBrawlStarsId` 로만 식별한다.
 * 수집 대상 모드를 고른 근거(모드별 전투 비중, 뺀 모드와 이유)는 `docs/superpowers/specs/2026-11-03-stats-event-mode-whitelist-design.md` 에 있다.
 *
 * ## 모드를 추가하는 절차
 * 1. battlelog 표본으로 팀 구성을 확인한다.
 * 2. 관리자 화면에서 유형을 지정한다.
 * 3. 필요하면 core-api `BattleEventModeColor`(`api/brawlstars/domain/event/BattleEventModeColor.kt`)에 모드 번호를 더한다.
 *    새 색 키면 디자인 시스템 ModeLabel 의 `data-mode` 값과 같은 글자여야 한다. 색을 정하지 않은 모드는 색이 없다(null).
 * 4. 기존 유형에 맞지 않으면 새 유형이 필요하다. 이때는 코드 변경이다.
 *    결과형 유형은 반드시 2×3 이어야 한다. [RESULT_SLOTS_PER_GAME] 의 전제다.
 *    순위형 유형이면 core-batch 의 봇 로비 판정(`StatsBotBattlePolicy` 의 쇼다운 임계값)과
 *    감시(`StatsBotLobbyMonitor` 의 `SPECS`)에도 유형을 더한다.
 *
 * @property resultType 통계 수집 유형. 결과(승/패/무)를 모으는지, 순위를 모으는지 나타낸다
 * @property teamCount 한 게임의 팀 수
 * @property teamSize 팀당 플레이어 수
 */
enum class CollectionEventModeType(
    val resultType: BattleEventModeResultType,
    val teamCount: Int,
    val teamSize: Int,
) {
    RESULT_3VS3(BattleEventModeResultType.RESULT, 2, 3),
    SOLO_SHOWDOWN(BattleEventModeResultType.RANK, 10, 1),
    DUO_SHOWDOWN(BattleEventModeResultType.RANK, 5, 2),
    TRIO_SHOWDOWN(BattleEventModeResultType.RANK, 4, 3),
    ;

    /** 팀 수가 [teamCount] 이고 모든 팀이 [teamSize] 명이면 일치한다. */
    fun matches(teamSizes: List<Int>): Boolean = teamSizes.size == teamCount && teamSizes.all { it == teamSize }

    companion object {
        /**
         * 순위형 전투를 로비 단위로 다루기 시작하는 날짜(KST 전투 날짜).
         * 이 날짜 이상인 순위형 전투는 로비 하나를 한 줄로 저장하고(core-worker) 로비의 모든 슬롯을 집계한다(core-batch).
         * 두 앱이 함께 보므로 설정값이 아니라 상수다.
         *
         * 운영 반영이 끝나는 날의 이틀 뒤 이후여야 하고, 한번 지난 뒤에는 옮기지 않는다.
         * 옮기면 겹치는 날짜에 두 키 방식이 섞인다.
         * 설계: `docs/superpowers/specs/2026-11-29-showdown-all-slot-stats-design.md`
         *
         * 지울 조건: 이 날짜 '앞' 분기(core-worker `CollectionBattleAggregateApplier.rankBattleKey` 의 수집자 팀 키,
         * core-batch `BrawlerBattleRankPatchStatsAggregator` 의 수집자 팀만 세는 집계)는 원본 보관 기간(45일,
         * core-batch `PartitionManageJobConfig.RETENTION_DAYS`)이 지나면, 곧 2027-01-24 무렵부터 타지 않는다.
         * 그 날짜가 지나고 그 앞 날짜를 다시 집계하지 않게 된 뒤 두 분기를 한 번에 걷는다.
         */
        val RANK_LOBBY_START_DATE: LocalDate = LocalDate.of(2026, 12, 10)

        /**
         * 결과형 1게임당 슬롯 수.
         * 결과형 유형이 모두 2×3 이라는 전제에서 나온다(CollectionEventModeTypeTest 가 고정).
         */
        const val RESULT_SLOTS_PER_GAME = 6

        /**
         * 수집이 받는 전투의 최대 나이(일). 정확히 이만큼 지난 전투도 받지 않는다. 수집 전투와 전체 수집 전투가 같은 값을 쓴다(core-worker).
         * 전투가 며칠 늦게 저장될 수 있는지도 이 값이 정하므로, core-batch 의 등록 잡이 다시 읽는 날짜와 패치 집계가 상한 id 를 찾는 날짜의 폭이 여기서 나온다.
         */
        const val MAX_BATTLE_AGE_DAYS = 7L

        /**
         * 수집 전투의 최소 트로피(포함). 경쟁전이 아닌 전투는 모든 플레이어의 브롤러 트로피가 이 값 이상이어야 수집한다.
         * 통계 티어 구간의 가장 낮은 트로피 구간(`StatsTierRange.TROPHY_1000_PLUS`)이 이 값에서 시작한다.
         */
        const val MIN_TROPHY = 1000

        /**
         * 경쟁전 수집 전투의 최소 랭크(포함). 경쟁전 전투는 모든 플레이어의 랭크가 이 값 이상이어야 수집한다.
         * 통계 티어 구간의 가장 낮은 경쟁전 구간(`StatsTierRange.RANKED_MYTHIC_PLUS`)이 이 값에서 시작한다.
         */
        val MIN_RANKED_RANK = RankedRank.MYTHIC_1

        /** 팀 구성에 맞는 유형을 찾는다. 어느 유형에도 맞지 않으면 null. */
        fun find(
            resultType: BattleEventModeResultType,
            teamSizes: List<Int>,
        ): CollectionEventModeType? = entries.find { it.resultType == resultType && it.matches(teamSizes) }
    }
}
