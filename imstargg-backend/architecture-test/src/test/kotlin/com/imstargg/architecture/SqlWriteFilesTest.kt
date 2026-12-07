package com.imstargg.architecture

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class SqlWriteFilesTest {
    private val eraser = Violation("QUERYDSL_WRITE", "$IMPLEMENT/ExStatsEraser.kt", "")
    private val bulkWriter = Violation("STRING_SQL", "$IMPLEMENT/ExStatsBulkWriter.kt", "")

    @Test
    fun `예제에서 쓰는 파일은 정확히 둘이다`() {
        assertThat(found).containsExactlyInAnyOrder(eraser, bulkWriter)
    }

    @Test
    fun `목록에 있는 파일이면 통과한다`() {
        assertThat(comparePinned(found, setOf(eraser, bulkWriter)).isSame).isTrue()
    }

    @Test
    fun `목록에 없는 새 파일이면 실패한다`() {
        val diff = comparePinned(found, setOf(eraser))

        assertThat(diff.added).containsExactly(bulkWriter)
    }

    private val found by lazy { sqlWriteFiles(listOf("/architecture-test/src/main/kotlin/")) }

    private companion object {
        const val IMPLEMENT = "com/imstargg/archexample/api/statistics/implement"
    }
}
