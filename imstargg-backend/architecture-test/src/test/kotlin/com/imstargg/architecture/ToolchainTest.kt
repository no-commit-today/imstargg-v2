package com.imstargg.architecture

import com.lemonappdev.konsist.api.Konsist
import org.junit.jupiter.api.Test
import org.springframework.modulith.core.ApplicationModules
import java.io.File
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertTrue

class ToolchainTest {
    @Test
    fun `네 앱의 클래스가 한 클래스패스에 실린다`() {
        val names =
            listOf(
                "com.imstargg.CoreApiApplication",
                "com.imstargg.CoreAdminApplication",
                "com.imstargg.CoreWorkerApplication",
                "com.imstargg.CoreBatchApplication",
            )

        names.forEach { name ->
            assertNotNull(Class.forName(name), name)
        }
    }

    @Test
    fun `Modulith 가 패키지 이름으로 모듈을 읽는다`() {
        val modules = ApplicationModules.of("com.imstargg.archexample")

        assertNotNull(modules)
    }

    @Test
    fun `Konsist 가 네 앱 모듈의 소스를 읽는다`() {
        val backendRoot = File("..").canonicalPath
        val files = Konsist.scopeFromProduction().files
        assertTrue(files.isNotEmpty(), "Konsist 가 읽은 운영 소스가 비어 있다")

        val outside = files.map { it.path }.filterNot { it.startsWith("$backendRoot/") }
        assertEquals(emptyList(), outside, "이 워크트리의 imstargg-backend 밖의 파일을 읽었다")

        val apps =
            mapOf(
                "/core/core-api/src/main/" to "CoreApiApplication.kt",
                "/core/core-admin/src/main/" to "CoreAdminApplication.kt",
                "/core/core-worker/src/main/" to "CoreWorkerApplication.kt",
                "/core/core-batch/src/main/" to "CoreBatchApplication.kt",
            )
        apps.forEach { (pathPiece, applicationFile) ->
            val inModule = files.filter { it.path.contains(pathPiece) }
            assertTrue(inModule.isNotEmpty(), "$pathPiece 의 소스를 읽지 못했다")
            assertTrue(
                inModule.any { it.path.endsWith("/$applicationFile") },
                "$pathPiece 에서 $applicationFile 을 찾지 못했다",
            )
        }
    }
}
