package com.imstargg.architecture

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class SourcesTest {
    @Test
    fun `패키지가 있으면 패키지 경로 아래 파일 이름이다`() {
        assertThat(sourcePathOf("com.imstargg.archexample.api.operation.implement", "ExOperationPeek.kt"))
            .isEqualTo("com/imstargg/archexample/api/operation/implement/ExOperationPeek.kt")
    }

    @Test
    fun `패키지가 없으면 파일 이름만이다`() {
        assertThat(sourcePathOf(null, "Script.kt")).isEqualTo("Script.kt")
        assertThat(sourcePathOf("", "Script.kt")).isEqualTo("Script.kt")
    }
}
