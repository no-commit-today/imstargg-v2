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

    @Test
    fun `실패 메시지는 개수와 함께 정렬해 한 줄에 하나씩 적는다`() {
        val first = Violation(rule = "B_RULE", source = "b/File.kt", target = "b.Target")
        val second = Violation(rule = "A_RULE", source = "z/File.kt", target = "z.Target")
        val third = Violation(rule = "A_RULE", source = "a/File.kt", target = "a.Target")
        val vanished = Violation(rule = "C_RULE", source = "c/File.kt", target = "c.Target")

        assertThatThrownBy { assertPinned(setOf(first, second, third), setOf(vanished)) }
            .isInstanceOf(AssertionError::class.java)
            .hasMessage(
                """
                구조 검사의 고정 목록과 다르다. 새 위반은 목록에 더하지 말고 코드를 고치고, 사라진 항목은 목록에서 지운다.
                목록에 있던 파일을 옮겨 둘이 짝으로 나왔으면 목록의 경로만 고친다.
                규칙의 뜻: imstargg-backend/architecture-test/README.md
                added(목록에 없는 새 위반) 3건:
                  A_RULE a/File.kt -> a.Target
                  A_RULE z/File.kt -> z.Target
                  B_RULE b/File.kt -> b.Target
                vanished(목록에 있는데 사라진 항목) 1건:
                  C_RULE c/File.kt -> c.Target
                """.trimIndent(),
            )
    }
}
