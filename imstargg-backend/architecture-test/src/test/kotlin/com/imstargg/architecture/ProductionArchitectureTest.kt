package com.imstargg.architecture

import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatCode
import org.junit.jupiter.api.Test

const val PRODUCTION_BASE_PACKAGE = "com.imstargg"

val PRODUCTION_APP_SOURCE_ROOTS =
    listOf(
        "/core/core-api/src/main/kotlin/",
        "/core/core-admin/src/main/kotlin/",
        "/core/core-worker/src/main/kotlin/",
        "/core/core-batch/src/main/kotlin/",
    )

/** 앱 루트와 그 앱의 이름 */
private val PRODUCTION_APP_ROOTS = PRODUCTION_APP_SOURCE_ROOTS.zip(APPS)

val PRODUCTION_SQL_SOURCE_ROOTS = PRODUCTION_APP_SOURCE_ROOTS + "/infrastructure/db-core/src/main/kotlin/"

class ProductionArchitectureTest {
    @Test
    fun `운영의 도메인 사이 위반은 고정 목록과 같다`() {
        assertPinned(crossDomainViolations(PRODUCTION_BASE_PACKAGE, PRODUCTION_APP_SOURCE_ROOTS), PINNED_CROSS_DOMAIN)
    }

    @Test
    fun `운영의 소스 규칙 위반은 고정 목록과 같다`() {
        assertPinned(sourceRuleViolations(PRODUCTION_BASE_PACKAGE, PRODUCTION_APP_SOURCE_ROOTS), PINNED_SOURCE_RULES)
    }

    @Test
    fun `운영의 쓰기 위반은 고정 목록과 같다`() {
        assertPinned(writeOwnerViolations(PRODUCTION_BASE_PACKAGE), PINNED_WRITE_OWNER)
    }

    @Test
    fun `운영에서 SQL 로 쓰는 파일은 고정 목록과 같다`() {
        assertPinned(sqlWriteFiles(PRODUCTION_SQL_SOURCE_ROOTS), PINNED_SQL_WRITE_FILES)
    }

    @Test
    fun `운영의 도메인은 모두 허용 관계가 선언돼 있다`() {
        assertThat(undeclaredDomains(PRODUCTION_BASE_PACKAGE)).isEmpty()
    }

    @Test
    fun `운영 앱의 파일은 그 앱의 패키지에 있다`() {
        PRODUCTION_APP_ROOTS.forEach { (root, app) ->
            val files = readSourceFiles(listOf(root)).map { it.path to it.packagee?.name }
            assertThat(files).describedAs(root).isNotEmpty()

            assertThat(misplacedAppFiles(basePackage = PRODUCTION_BASE_PACKAGE, app = app, files = files)).describedAs(root).isEmpty()
        }
    }

    @Test
    fun `운영 앱마다 Modulith 의 verify 가 통과한다`() {
        val read = readApps(PRODUCTION_BASE_PACKAGE)

        read.modules.forEach { (app, modules) ->
            assertThatCode { modules.verify() }.describedAs(app).doesNotThrowAnyException()
        }
    }

    @Test
    fun `운영의 패키지는 돌아가며 의존하지 않는다`() {
        assertNoPackageCycles(basePackage = PRODUCTION_BASE_PACKAGE, excludedPackage = EXAMPLE_BASE_PACKAGE)
    }

    @Test
    fun `운영은 네 앱을 모두 읽는다`() {
        val read = readApps(PRODUCTION_BASE_PACKAGE)

        assertThat(read.modules.keys).containsExactlyInAnyOrder("api", "admin", "worker", "batch")
        assertThat(read.skipped).isEmpty()
    }
}
