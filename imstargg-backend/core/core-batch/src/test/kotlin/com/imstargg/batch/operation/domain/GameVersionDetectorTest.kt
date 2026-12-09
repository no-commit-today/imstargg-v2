package com.imstargg.batch.operation.domain

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

/**
 * 사례는 게임 데이터 공개 리포의 최근 커밋 16개에 판정을 돌려 본 결과(`docs/superpowers/specs/2026-11-30-brawler-info-update-automation-design.md` 3.2)를 줄인 것이다.
 */
class GameVersionDetectorTest {
    @Test
    fun `부모에 없던 게임 버전 폴더를 찾는다`() {
        // when
        val versions =
            GameVersionDetector.detect(
                folderNames = setOf(".github", ".vscode", "CN-55.100", "69.230", "70.648"),
                parentFolderNames = setOf(".github", ".vscode", "CN-55.100", "69.230"),
            )

        // then
        assertThat(versions).containsExactly("70.648")
    }

    @Test
    fun `게임 버전 꼴이 아닌 새 폴더는 빼낸다`() {
        // when
        val versions =
            GameVersionDetector.detect(
                folderNames = setOf("69.230", "CN-56.1", "tools"),
                parentFolderNames = setOf("69.230"),
            )

        // then
        assertThat(versions).isEmpty()
    }

    @Test
    fun `같은 버전을 고친 커밋은 폴더가 같아 없다`() {
        // when
        val versions =
            GameVersionDetector.detect(
                folderNames = setOf("69.230", "70.648"),
                parentFolderNames = setOf("69.230", "70.648"),
            )

        // then
        assertThat(versions).isEmpty()
    }

    @Test
    fun `여럿이면 숫자 마디 순이다`() {
        // when
        val versions =
            GameVersionDetector.detect(
                folderNames = setOf("71.10", "71.9", "62.250"),
                parentFolderNames = emptySet(),
            )

        // then
        assertThat(versions).containsExactly("62.250", "71.9", "71.10")
    }

    @Test
    fun `마디가 셋인 버전도 게임 버전이다`() {
        // when
        val versions =
            GameVersionDetector.detect(
                folderNames = setOf("62.250.0"),
                parentFolderNames = emptySet(),
            )

        // then
        assertThat(versions).containsExactly("62.250.0")
    }
}
