package com.imstargg.architecture

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class RelationsTest {
    @Test
    fun `허용 관계 선언의 도메인은 다섯이다`() {
        assertThat(ALLOWED_RELATIONS.keys).containsExactlyInAnyOrderElementsOf(DOMAINS)
        assertThat(ALLOWED_RELATIONS.values.flatMap { it.keys }).isSubsetOf(DOMAINS)
    }

    @Test
    fun `선언이 없는 도메인을 짚는다`() {
        assertThat(undeclaredDomains(EXAMPLE_BASE_PACKAGE)).containsExactly("batch" to "misc")
    }
}
