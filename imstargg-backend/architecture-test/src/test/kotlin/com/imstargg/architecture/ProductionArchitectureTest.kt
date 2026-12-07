package com.imstargg.architecture

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

const val PRODUCTION_BASE_PACKAGE = "com.imstargg"

val PRODUCTION_APP_SOURCE_ROOTS =
    listOf(
        "/core/core-api/src/main/kotlin/",
        "/core/core-admin/src/main/kotlin/",
        "/core/core-worker/src/main/kotlin/",
        "/core/core-batch/src/main/kotlin/",
    )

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
    fun `운영은 네 앱을 모두 읽는다`() {
        val read = readApps(PRODUCTION_BASE_PACKAGE)

        assertThat(read.modules.keys).containsExactlyInAnyOrder("api", "admin", "worker", "batch")
        assertThat(read.skipped).isEmpty()
    }
}
