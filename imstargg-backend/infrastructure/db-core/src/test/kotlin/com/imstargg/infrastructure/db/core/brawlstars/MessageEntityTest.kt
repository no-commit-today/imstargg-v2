package com.imstargg.infrastructure.db.core.brawlstars

import com.imstargg.core.enums.Language
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.catchThrowableOfType
import org.junit.jupiter.params.ParameterizedTest
import org.junit.jupiter.params.provider.ValueSource

class MessageEntityTest {
    @ParameterizedTest
    @ValueSource(strings = ["", " ", "\t\n"])
    fun `내용이 비었거나 공백뿐이면 만들 수 없다`(content: String) {
        // when
        val thrown =
            catchThrowableOfType(IllegalArgumentException::class.java) {
                MessageEntity(
                    type = MessageType.BATTLE_EVENT_NAME,
                    brawlStarsId = 15000026L,
                    lang = Language.KOREAN,
                    content = content,
                )
            }

        // then
        assertThat(thrown).isNotNull()
    }

    @ParameterizedTest
    @ValueSource(strings = ["광산 분쟁", " 광산 분쟁 "])
    fun `글자가 하나라도 있으면 그대로 만든다`(content: String) {
        // when
        val sut =
            MessageEntity(
                type = MessageType.BATTLE_EVENT_NAME,
                brawlStarsId = 15000026L,
                lang = Language.KOREAN,
                content = content,
            )

        // then
        assertThat(sut.content).isEqualTo(content)
    }
}
