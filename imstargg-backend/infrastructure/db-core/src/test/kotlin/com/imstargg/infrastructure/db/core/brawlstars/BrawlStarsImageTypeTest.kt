package com.imstargg.infrastructure.db.core.brawlstars

import com.imstargg.core.enums.BuffyType
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class BrawlStarsImageTypeTest {
    @Test
    fun `버피 유형마다 버피 이미지 유형이 하나씩 대응한다`() {
        // when
        val result = BuffyType.entries.associateWith { BrawlStarsImageType.ofBuffy(it) }

        // then
        assertThat(result).containsExactlyInAnyOrderEntriesOf(
            mapOf(
                BuffyType.GADGET to BrawlStarsImageType.BUFFY_GADGET,
                BuffyType.STAR_POWER to BrawlStarsImageType.BUFFY_STAR_POWER,
                BuffyType.HYPER_CHARGE to BrawlStarsImageType.BUFFY_HYPER_CHARGE,
            ),
        )
    }
}
