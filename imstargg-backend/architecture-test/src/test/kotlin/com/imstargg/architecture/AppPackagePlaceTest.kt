package com.imstargg.architecture

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class AppPackagePlaceTest {
    @Test
    fun `루트의 Application 파일과 앱 패키지 아래는 통과한다`() {
        val files =
            listOf(
                "/core-api/src/main/kotlin/com/imstargg/CoreApiApplication.kt" to BASE,
                "/core-api/src/main/kotlin/com/imstargg/api/brawlstars/controller/A.kt" to "$BASE.api.brawlstars.controller",
                "/core-api/src/main/kotlin/com/imstargg/api/config/B.kt" to "$BASE.api.config",
            )

        assertThat(misplacedAppFiles(basePackage = BASE, app = "api", files = files)).isEmpty()
    }

    @Test
    fun `루트의 다른 이름 파일은 어긋난다`() {
        val path = "/core-api/src/main/kotlin/com/imstargg/Foo.kt"

        assertThat(misplacedAppFiles(basePackage = BASE, app = "api", files = listOf(path to BASE))).containsExactly(path)
    }

    @Test
    fun `다른 앱의 패키지는 어긋난다`() {
        val path = "/core-api/src/main/kotlin/com/imstargg/batch/statistics/job/Foo.kt"

        assertThat(
            misplacedAppFiles(basePackage = BASE, app = "api", files = listOf(path to "$BASE.batch.statistics.job")),
        ).containsExactly(path)
    }

    @Test
    fun `옛 패키지와 앱 이름만 닮은 패키지는 어긋난다`() {
        val old = "/core-api/src/main/kotlin/com/imstargg/core/api/Foo.kt"
        val similar = "/core-api/src/main/kotlin/com/imstargg/apix/Bar.kt"
        val other = "/core-api/src/main/kotlin/com/imstargg/foo/Baz.kt"

        assertThat(
            misplacedAppFiles(
                basePackage = BASE,
                app = "api",
                files =
                    listOf(
                        old to "$BASE.core.api",
                        similar to "$BASE.apix",
                        other to "$BASE.foo",
                    ),
            ),
        ).containsExactly(old, similar, other)
    }

    @Test
    fun `패키지 선언이 없는 파일은 어긋난다`() {
        val path = "/core-api/src/main/kotlin/Foo.kt"

        assertThat(misplacedAppFiles(basePackage = BASE, app = "api", files = listOf(path to null))).containsExactly(path)
    }

    companion object {
        private const val BASE = "com.imstargg"
    }
}
