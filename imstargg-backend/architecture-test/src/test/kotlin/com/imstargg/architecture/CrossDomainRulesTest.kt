package com.imstargg.architecture

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class CrossDomainRulesTest {
    @Test
    fun `예제의 위반은 정확히 열이다`() {
        val apps = readApps(BASE_PACKAGE)
        assertThat(apps.modules.keys).containsExactlyInAnyOrder("api", "worker")
        assertThat(apps.skipped).containsExactlyInAnyOrder("admin", "batch")

        assertThat(violations).containsExactlyInAnyOrder(
            violation("DIRECTION", "api/brawlstars/implement/ExBackward.kt", "api.statistics.domain.ExTier"),
            violation(
                "NON_PUBLIC",
                "api/operation/implement/ExOperationPeek.kt",
                "api.brawlstars.implement.ExBrawlerRepository",
            ),
            violation(
                "NON_PUBLIC",
                "api/operation/implement/ExOperationPeek.kt",
                "api.brawlstars.implement.ExBrawlerCache",
            ),
            violation(
                "NON_PUBLIC",
                "api/operation/controller/ExOperationController.kt",
                "api.brawlstars.controller.v1.request.ExBrawlerRequest",
            ),
            violation(
                "SERVICE_SYNC_CALL",
                "api/operation/implement/ExOperationReader.kt",
                "api.brawlstars.application.ExBrawlerService",
            ),
            violation(
                "SERVICE_CALLER",
                "api/renewal/controller/ExRenewalController.kt",
                "api.brawlstars.application.ExBrawlerService",
            ),
            violation(
                "RESPONSE_USER",
                "api/renewal/application/ExRenewalService.kt",
                "api.statistics.controller.response.ExStatisticsResponse",
            ),
            violation(
                "NON_PUBLIC",
                "api/operation/application/ExOperationService.kt",
                "api.brawlstars.implement.ExBrawlerCache",
            ),
            violation(
                "DIRECTION",
                "api/brawlstars/implement/ExBackwardCaller.kt",
                "api.statistics.application.ExStatisticsService",
            ),
            violation(
                "SERVICE_SYNC_CALL",
                "api/operation/controller/ExOperationController.kt",
                "api.brawlstars.application.ExBrawlerService",
            ),
        )

        val twoRules = violations.groupBy { it.source to it.target }.filterValues { it.size > 1 }
        assertThat(twoRules).describedAs("같은 (출발 파일, 대상 타입)에 규칙이 둘 이상이다").isEmpty()
    }

    @Test
    fun `허용된 참조는 위반이 아니다`() {
        assertThat(violations).describedAs("위반이 비어 있다").isNotEmpty()
        assertThat(readApps(BASE_PACKAGE).modules.keys).contains("api", "worker")

        val sourceFileNames = violations.map { it.source.substringAfterLast('/') }

        assertThat(sourceFileNames).doesNotContainAnyElementsOf(
            listOf(
                "ExBrawlerReader.kt",
                "ExStatisticsComposer.kt",
                "ExStatisticsController.kt",
                "ExStatisticsResponse.kt",
                "ExRenewalExecutor.kt",
                "ExBrawlerService.kt",
            ),
        )
    }

    @Test
    fun `방향이 없으면 Konsist 규칙은 걸리지 않는다`() {
        // brawlstars → statistics 는 관계 표에 없다. 이 방향은 Modulith 의 DIRECTION 하나로만 적는다.
        // 대상 이름이 Modulith 와 갈리는 import(중첩 타입, companion 멤버, 최상위 함수)도 넣었다.
        val noDirection =
            listOf(
                "api.brawlstars.implement" to "api.statistics.application.ExStatisticsService",
                "api.brawlstars.implement" to "api.statistics.application.ExStatisticsService.Command",
                "api.brawlstars.implement" to "api.statistics.application.ExStatisticsService.Companion.create",
                "api.brawlstars.implement" to "api.statistics.application.statisticsOf",
                "api.brawlstars.controller" to "api.statistics.application.ExStatisticsService",
                "api.brawlstars.controller" to "api.statistics.controller.response.ExStatisticsResponse",
                "api.brawlstars.application" to "api.statistics.controller.response.ExStatisticsResponse",
                "api.brawlstars.application" to "api.statistics.controller.response.toResponse",
            )

        noDirection.forEach { (sourcePackage, importName) ->
            assertThat(rules(sourcePackage, importName)).describedAs("$sourcePackage → $importName").isEmpty()
        }
    }

    @Test
    fun `방향이 있으면 Konsist 규칙을 본다`() {
        assertThat(rules("api.operation.implement", "api.brawlstars.application.ExBrawlerService"))
            .containsExactly(CrossDomainRule.SERVICE_SYNC_CALL)
        assertThat(rules("api.operation.controller", "api.brawlstars.application.ExBrawlerService"))
            .containsExactly(CrossDomainRule.SERVICE_SYNC_CALL, CrossDomainRule.SERVICE_CALLER)
        assertThat(rules("api.renewal.controller", "api.brawlstars.application.ExBrawlerService"))
            .containsExactly(CrossDomainRule.SERVICE_CALLER)
        assertThat(rules("api.renewal.application", "api.statistics.controller.response.ExStatisticsResponse"))
            .containsExactly(CrossDomainRule.RESPONSE_USER)
        assertThat(rules("api.renewal.application", "api.statistics.controller.response.toResponse"))
            .containsExactly(CrossDomainRule.RESPONSE_USER)
        assertThat(rules("api.statistics.controller.query", "api.brawlstars.application.ExBrawlerService")).isEmpty()
    }

    companion object {
        private const val BASE_PACKAGE = "com.imstargg.archexample"

        private fun rules(
            sourcePackage: String,
            importName: String,
        ) = importRules(BASE_PACKAGE, "$BASE_PACKAGE.$sourcePackage", "$BASE_PACKAGE.$importName")

        private val violations by lazy {
            crossDomainViolations(BASE_PACKAGE, listOf("/architecture-test/src/main/kotlin/"))
        }

        private fun violation(
            rule: String,
            file: String,
            target: String,
        ) = Violation(rule, "com/imstargg/archexample/$file", "$BASE_PACKAGE.$target")
    }
}
