package com.imstargg.architecture

import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.Test

class PackageCyclesTest {
    @Test
    fun `예제의 순환을 경로와 함께 알린다`() {
        assertThatThrownBy { assertNoPackageCycles(EXAMPLE_BASE_PACKAGE) }
            .isInstanceOf(AssertionError::class.java)
            .hasMessageContaining("Cycle detected: Slice api.config")
            .hasMessageContaining("Slice api.support")
            .hasMessageContaining("ExSupportPeek.kt")
    }
}
