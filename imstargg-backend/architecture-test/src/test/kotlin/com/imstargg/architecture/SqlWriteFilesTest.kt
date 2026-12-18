package com.imstargg.architecture

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class SqlWriteFilesTest {
    private val eraser = Violation(rule = "QUERYDSL_WRITE", source = "$IMPLEMENT/ExStatsEraser.kt", target = "")
    private val bulkWriter = Violation(rule = "STRING_SQL", source = "$IMPLEMENT/ExStatsBulkWriter.kt", target = "")

    // 아래 넷은 판정 분기마다 그 분기 하나만 걸리게 만든 예제다
    private val clauseWriter = Violation(rule = "QUERYDSL_WRITE", source = "$IMPLEMENT/ExStatsClauseWriter.kt", target = "")
    private val nativeQueryWriter = Violation(rule = "STRING_SQL", source = "$IMPLEMENT/ExStatsNativeQueryWriter.kt", target = "")
    private val preparedWriter = Violation(rule = "STRING_SQL", source = "$IMPLEMENT/ExStatsPreparedWriter.kt", target = "")
    private val annotatedWriter = Violation(rule = "STRING_SQL", source = "$IMPLEMENT/ExStatsAnnotatedWriter.kt", target = "")

    private val expected get() = setOf(eraser, bulkWriter, clauseWriter, nativeQueryWriter, preparedWriter, annotatedWriter)

    @Test
    fun `예제에서 쓰는 파일은 정확히 여섯이다`() {
        assertThat(found).containsExactlyInAnyOrderElementsOf(expected)
    }

    @Test
    fun `목록에 있는 파일이면 통과한다`() {
        assertThat(comparePinned(found, expected).isSame).isTrue()
    }

    @Test
    fun `목록에 없는 새 파일이면 실패한다`() {
        val diff = comparePinned(found, expected - bulkWriter)

        assertThat(diff.added).containsExactly(bulkWriter)
    }

    private val found by lazy { sqlWriteFiles(listOf("/architecture-test/src/main/kotlin/")) }

    private companion object {
        const val IMPLEMENT = "com/imstargg/archexample/api/statistics/implement"
    }
}
