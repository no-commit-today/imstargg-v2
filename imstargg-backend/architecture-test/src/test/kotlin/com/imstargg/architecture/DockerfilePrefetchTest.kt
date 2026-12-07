package com.imstargg.architecture

import org.junit.jupiter.api.Test
import java.io.File
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class DockerfilePrefetchTest {
    @Test
    fun `Dockerfile 의 COPY 목록은 settings 의 include 와 같다`() {
        val includePaths = includedModulePaths(File("../settings.gradle.kts").readText())
        val copyPaths = copiedModulePaths(File("../Dockerfile").readText())

        assertTrue(includePaths.isNotEmpty(), "settings 의 include 가 비어 있다")
        assertTrue(copyPaths.isNotEmpty(), "Dockerfile 의 COPY 목록이 비어 있다")
        assertEquals(includePaths, copyPaths)
    }

    private fun includedModulePaths(settings: String): Set<String> {
        val block =
            Regex("""include\((.*?)\)""", RegexOption.DOT_MATCHES_ALL)
                .find(settings)
                ?.groupValues
                ?.get(1)
                .orEmpty()
        return Regex(""""([^"]+)"""")
            .findAll(block)
            .map { it.groupValues[1].replace(':', '/') }
            .toSet()
    }

    private fun copiedModulePaths(dockerfile: String): Set<String> =
        Regex("""^COPY\s+(\S+)/build\.gradle\.kts\s""", RegexOption.MULTILINE)
            .findAll(dockerfile)
            .map { it.groupValues[1] }
            .toSet()
}
