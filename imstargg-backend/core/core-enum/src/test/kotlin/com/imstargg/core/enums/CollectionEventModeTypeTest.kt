package com.imstargg.core.enums

import com.imstargg.core.enums.BattleEventModeResultType.RANK
import com.imstargg.core.enums.BattleEventModeResultType.RESULT
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.tuple
import org.junit.jupiter.api.Test

class CollectionEventModeTypeTest {
    @Test
    fun `유형과 구성은 넷으로 고정한다`() {
        assertThat(CollectionEventModeType.entries)
            .extracting("resultType", "teamCount", "teamSize")
            .containsExactly(
                tuple(RESULT, 2, 3),
                tuple(RANK, 10, 1),
                tuple(RANK, 5, 2),
                tuple(RANK, 4, 3),
            )
    }

    @Test
    fun `결과형 유형의 1게임당 슬롯 수는 RESULT_SLOTS_PER_GAME 과 같다`() {
        assertThat(CollectionEventModeType.entries.filter { it.resultType == RESULT })
            .allSatisfy { assertThat(it.teamCount * it.teamSize).isEqualTo(CollectionEventModeType.RESULT_SLOTS_PER_GAME) }
    }

    @Test
    fun `수집 하한은 트로피 1000 과 경쟁전 신화 1 이다`() {
        // 통계의 가장 낮은 구간 이름(TROPHY_1000_PLUS, RANKED_MYTHIC_PLUS)이 이 값을 담고 있다. 바꾸면 구간 이름도 함께 바꾼다
        assertThat(CollectionEventModeType.MIN_TROPHY).isEqualTo(1000)
        assertThat(CollectionEventModeType.MIN_RANKED_RANK).isEqualTo(RankedRank.MYTHIC_1)
    }

    @Test
    fun `팀 구성으로 유형을 찾는다`() {
        assertThat(CollectionEventModeType.find(RESULT, listOf(3, 3))).isEqualTo(CollectionEventModeType.RESULT_3VS3)
        assertThat(CollectionEventModeType.find(RANK, List(10) { 1 })).isEqualTo(CollectionEventModeType.SOLO_SHOWDOWN)
        assertThat(CollectionEventModeType.find(RANK, List(5) { 2 })).isEqualTo(CollectionEventModeType.DUO_SHOWDOWN)
        assertThat(CollectionEventModeType.find(RANK, List(4) { 3 })).isEqualTo(CollectionEventModeType.TRIO_SHOWDOWN)
    }

    @Test
    fun `어느 유형에도 맞지 않는 구성이면 null 이다`() {
        // 20인 솔로(75), 10팀 듀오(86), 5대5, 듀얼 1대1, 3팀, 3대2, 결과형 구성의 순위 전투, 솔로 9팀
        listOf(
            RANK to List(20) { 1 },
            RANK to List(10) { 2 },
            RESULT to listOf(5, 5),
            RESULT to listOf(1, 1),
            RESULT to listOf(3, 3, 3),
            RESULT to listOf(3, 2),
            RANK to listOf(3, 3),
            RANK to List(9) { 1 },
        ).forEach { (resultType, teamSizes) ->
            assertThat(CollectionEventModeType.find(resultType, teamSizes)).describedAs("$resultType $teamSizes").isNull()
        }
    }
}
