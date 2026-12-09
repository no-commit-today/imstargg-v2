package com.imstargg.api.brawlstars.controller.response

import com.fasterxml.jackson.databind.ObjectMapper
import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.api.brawlstars.domain.Messages
import com.imstargg.api.brawlstars.domain.collection.CollectionEventModeTypes
import com.imstargg.api.brawlstars.domain.event.BattleEventMode
import com.imstargg.core.enums.BattleEventModeResultType
import com.imstargg.core.enums.CollectionEventModeType.RESULT_3VS3
import com.imstargg.core.enums.CollectionEventModeType.SOLO_SHOWDOWN
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class BattleEventModeResponseTest {
    private val types =
        CollectionEventModeTypes(
            mapOf(
                BrawlStarsId(20) to RESULT_3VS3,
                BrawlStarsId(6) to SOLO_SHOWDOWN,
            ),
        )

    @Test
    fun `수집 모드는 그 유형의 resultType 을 낸다`() {
        val result = BattleEventModeResponse.of(mode(20), types)
        val rank = BattleEventModeResponse.of(mode(6), types)

        assertThat(result.resultType).isEqualTo(BattleEventModeResultType.RESULT)
        assertThat(rank.resultType).isEqualTo(BattleEventModeResultType.RANK)
    }

    @Test
    fun `수집하지 않는 모드는 resultType 이 null 이다`() {
        val response = BattleEventModeResponse.of(mode(25), types)

        assertThat(response.resultType).isNull()
    }

    @Test
    fun `모드 색 키를 colorKey 로 직렬화한다`() {
        val json = ObjectMapper().readTree(ObjectMapper().writeValueAsString(BattleEventModeResponse.of(mode(20), types)))

        assertThat(json.get("colorKey").asText()).isEqualTo("knockout")
    }

    @Test
    fun `색을 정하지 않은 모드는 colorKey 가 null 이다`() {
        val json = ObjectMapper().readTree(ObjectMapper().writeValueAsString(BattleEventModeResponse.of(mode(1), types)))

        assertThat(json.has("colorKey")).isTrue()
        assertThat(json.get("colorKey").isNull).isTrue()
    }

    private fun mode(id: Long) =
        BattleEventMode(
            id = BrawlStarsId(id),
            name = Messages.newDefault("mode"),
            iconImageUrl = null,
        )
}
