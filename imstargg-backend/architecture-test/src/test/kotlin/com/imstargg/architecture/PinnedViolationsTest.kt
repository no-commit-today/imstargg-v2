package com.imstargg.architecture

import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatCode
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.Test

class PinnedViolationsTest {
    private val found = crossDomainViolations(EXAMPLE_BASE_PACKAGE, listOf("/architecture-test/src/main/kotlin/"))
    private val pinned = EXPECTED_EXAMPLE_VIOLATIONS.toSet()

    @Test
    fun `한 파일이 같은 패키지의 두 타입을 쓰면 두 건이다`() {
        val peek = found.filter { it.source.endsWith("/ExOperationPeek.kt") }

        assertThat(peek).containsExactlyInAnyOrderElementsOf(
            listOf(EXPECTED_EXAMPLE_VIOLATIONS[1], EXPECTED_EXAMPLE_VIOLATIONS[2]),
        )
    }

    @Test
    fun `목록과 같으면 통과한다`() {
        assertThat(found).isNotEmpty()
        assertThat(comparePinned(found, pinned).isSame).isTrue()
        assertThatCode { assertPinned(found, pinned) }.doesNotThrowAnyException()
    }

    @Test
    fun `새 위반이 있으면 실패한다`() {
        val third = EXPECTED_EXAMPLE_VIOLATIONS[2]
        val withoutThird = pinned - third

        val diff = comparePinned(found, withoutThird)

        assertThat(diff.added).containsExactly(third)
        assertThat(diff.vanished).isEmpty()
        assertThatThrownBy { assertPinned(found, withoutThird) }
            .isInstanceOf(AssertionError::class.java)
            .hasMessageContaining("added")
    }

    @Test
    fun `사라진 항목이 있으면 실패한다`() {
        val first = EXPECTED_EXAMPLE_VIOLATIONS[0]
        val withoutFirst = found - first

        val diff = comparePinned(withoutFirst, pinned)

        assertThat(diff.vanished).containsExactly(first)
        assertThat(diff.added).isEmpty()
        assertThatThrownBy { assertPinned(withoutFirst, pinned) }
            .isInstanceOf(AssertionError::class.java)
            .hasMessageContaining("vanished")
    }
}
