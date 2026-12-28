package com.imstargg.architecture

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class SourceRulesTest {
    @Test
    fun `예제의 위반은 정확히 스물네 건이다`() {
        assertThat(violations).containsExactlyInAnyOrderElementsOf(EXPECTED_SOURCE_RULE_VIOLATIONS)
    }

    @Test
    fun `허용된 파일은 위반이 아니다`() {
        val sourceFileNames = violations.map { it.source.substringAfterLast('/') }

        assertThat(sourceFileNames).doesNotContainAnyElementsOf(
            listOf(
                "ExWebConfig.kt",
                "ExPureTier.kt",
                "ExWorkerCacheWriter.kt",
                "ExWorkerDbService.kt",
                "ExWorkerApiCaller.kt",
                "ExCollectTask.kt",
                "ExPage.kt",
                "ExBrawlerReader.kt",
                "ExOperationDataReader.kt",
                "ExStatsJobConfig.kt",
                "ExStatsTask.kt",
                "ExBrawlerService.kt",
                "ExBrawlerQueryService.kt",
            ),
        )
    }

    @Test
    fun `domain 의 허용 접두어`() {
        val notAllowed =
            listOf(
                "kotlinx.coroutines.flow.Flow",
                "javax.annotation.Nullable",
                "$BASE.worker.brawlstars.domain.ExBrawler",
            )
        val allowed =
            listOf(
                "kotlin.collections.List",
                "java.time.Instant",
                "$BASE.core.enums.ExMode",
                "$BASE.api.brawlstars.domain.ExBrawler",
            )

        notAllowed.forEach {
            assertThat(
                importRulesOf(basePackage = BASE, sourcePackage = "$BASE.api.statistics.domain", rawImportName = it),
            ).describedAs(it).containsExactly(SourceRule.DOMAIN_PURITY)
        }
        allowed.forEach {
            assertThat(
                importRulesOf(basePackage = BASE, sourcePackage = "$BASE.api.statistics.domain", rawImportName = it),
            ).describedAs(it).isEmpty()
        }
    }

    @Test
    fun `앱 이름 다음 자리`() {
        listOf("$BASE.api.brawlstars.domain", "$BASE.api.support", "$BASE.api.config.sub", "$BASE.core.enums").forEach {
            assertThat(appNextSegmentOf(BASE, it)).describedAs(it).isNull()
        }
        assertThat(appNextSegmentOf(BASE, "$BASE.api")).isEqualTo("$BASE.api")
        assertThat(appNextSegmentOf(BASE, "$BASE.api.misc.sub")).isEqualTo("$BASE.api.misc")
    }

    @Test
    fun `도메인 다음 자리`() {
        listOf(
            "$BASE.api.brawlstars.controller",
            "$BASE.api.brawlstars.controller.response",
            "$BASE.worker.renewal.consumer",
            "$BASE.batch.statistics.job.sub",
            "$BASE.api.support",
            "$BASE.core.enums",
        ).forEach { assertThat(domainNextSegmentOf(BASE, it)).describedAs(it).isNull() }
        listOf(
            "$BASE.api.brawlstars",
            "$BASE.api.statistics.service",
            "$BASE.batch.statistics.application",
            "$BASE.api.operation.consumer",
            "$BASE.worker.renewal.job",
        ).forEach { assertThat(domainNextSegmentOf(BASE, it)).describedAs(it).isEqualTo(it) }
    }

    @Test
    fun `도메인이 아닌 인프라 패키지는 데이터의 주인 검사 밖이다`() {
        assertThat(
            importRulesOf(
                basePackage = BASE,
                sourcePackage = "$BASE.api.operation.implement",
                rawImportName = "$BASE.infrastructure.db.core.config.ExDbConfig",
            ),
        ).isEmpty()
    }

    @Test
    fun `와일드카드 import 는 패키지 이름으로 판정한다`() {
        val domain = "$BASE.api.statistics.domain"
        assertThat(
            importRulesOf(basePackage = BASE, sourcePackage = domain, rawImportName = "$BASE.api.brawlstars.domain", isWildcard = true),
        ).isEmpty()
        assertThat(
            importRulesOf(basePackage = BASE, sourcePackage = domain, rawImportName = "kotlin.collections", isWildcard = true),
        ).isEmpty()
        assertThat(
            importRulesOf(
                basePackage = BASE,
                sourcePackage = domain,
                rawImportName = "$BASE.infrastructure.db.core.brawlstars",
                isWildcard = true,
            ),
        ).containsExactly(SourceRule.DOMAIN_PURITY, SourceRule.JPA_LAYER)
        assertThat(
            importRulesOf(
                basePackage = BASE,
                sourcePackage = "$BASE.api.operation.implement",
                rawImportName = "$BASE.infrastructure.db.core.statistics",
                isWildcard = true,
            ),
        ).containsExactly(SourceRule.DATA_OWNER)
        assertThat(
            importRulesOf(basePackage = BASE, sourcePackage = "$BASE.api.support", rawImportName = "$BASE.api.config", isWildcard = true),
        ).containsExactly(SourceRule.TO_CONFIG)
    }

    @Test
    fun `slf4j 는 로거만 막는다`() {
        listOf("org.slf4j.Logger" to false, "org.slf4j.LoggerFactory" to false, "org.slf4j" to true).forEach { (name, isWildcard) ->
            assertThat(
                importRulesOf(
                    basePackage = BASE,
                    sourcePackage = "$BASE.batch.support.alert",
                    rawImportName = name,
                    isWildcard = isWildcard,
                ),
            ).describedAs(name).containsExactly(SourceRule.SLF4J_LOGGER)
        }
        assertThat(
            importRulesOf(basePackage = BASE, sourcePackage = "$BASE.batch.support.alert", rawImportName = "org.slf4j.MDC"),
        ).isEmpty()
    }

    @Test
    fun `계층 방향은 같은 도메인만 본다`() {
        assertThat(
            importRulesOf(
                basePackage = BASE,
                sourcePackage = "$BASE.api.renewal.controller",
                rawImportName = "$BASE.api.brawlstars.implement.ExBrawlerRepository",
            ),
        ).isEmpty()
        assertThat(
            importRulesOf(
                basePackage = BASE,
                sourcePackage = "$BASE.batch.statistics.job",
                rawImportName = "$BASE.batch.statistics.implement.ExStatsTask",
            ),
        ).isEmpty()
    }

    companion object {
        private const val BASE = EXAMPLE_BASE_PACKAGE

        private val violations by lazy {
            sourceRuleViolations(BASE, listOf("/architecture-test/src/main/kotlin/"))
        }
    }
}
