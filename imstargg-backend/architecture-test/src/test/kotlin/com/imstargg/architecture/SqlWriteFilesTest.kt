package com.imstargg.architecture

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class SqlWriteFilesTest {
    private val eraser = Violation("QUERYDSL_WRITE", "$IMPLEMENT/ExStatsEraser.kt", "")
    private val bulkWriter = Violation("STRING_SQL", "$IMPLEMENT/ExStatsBulkWriter.kt", "")

    // 아래 넷은 판정 분기마다 그 분기 하나만 걸리게 만든 예제다
    private val clauseWriter = Violation("QUERYDSL_WRITE", "$IMPLEMENT/ExStatsClauseWriter.kt", "")
    private val nativeQueryWriter = Violation("STRING_SQL", "$IMPLEMENT/ExStatsNativeQueryWriter.kt", "")
    private val preparedWriter = Violation("STRING_SQL", "$IMPLEMENT/ExStatsPreparedWriter.kt", "")
    private val annotatedWriter = Violation("STRING_SQL", "$IMPLEMENT/ExStatsAnnotatedWriter.kt", "")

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
