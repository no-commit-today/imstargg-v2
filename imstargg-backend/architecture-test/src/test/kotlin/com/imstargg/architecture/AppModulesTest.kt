package com.imstargg.architecture

import org.junit.jupiter.api.Test
import org.springframework.modulith.core.ApplicationModules
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class AppModulesTest {
    private val basePackage = "com.imstargg.archexample"

    private fun ApplicationModules.names(): Set<String> = stream().map { it.identifier.toString() }.toList().toSet()

    @Test
    fun `api 의 모듈은 도메인 넷이다`() {
        val names = appModules(basePackage, "api").names()

        assertEquals(setOf("brawlstars", "statistics", "renewal", "operation"), names)
    }

    @Test
    fun `worker 의 모듈은 도메인 둘이다`() {
        val names = appModules(basePackage, "worker").names()

        assertEquals(setOf("brawlstars", "renewal"), names)
    }

    @Test
    fun `support 와 config 는 모듈이 아니다`() {
        // 예제에는 api 와 worker 만 있다(없는 패키지는 Modulith 가 읽지 못한다)
        val names = listOf("api", "worker").flatMap { appModules(basePackage, it).names() }

        assertTrue(names.isNotEmpty(), "읽은 모듈이 비어 있다")
        assertTrue(names.none { it in NON_DOMAIN_PACKAGES }, "모듈에 $NON_DOMAIN_PACKAGES 가 있다: $names")
    }

    @Test
    fun `worker 의 타입은 api 의 모듈에 없다`() {
        val workerBrawler = "$basePackage.worker.brawlstars.domain.ExBrawler"
        val api =
            appModules(basePackage, "api")
                .stream()
                .filter { it.identifier.toString() == "brawlstars" }
                .findFirst()
                .orElseThrow()
        val worker =
            appModules(
                basePackage,
                "worker",
            ).stream().filter { it.identifier.toString() == "brawlstars" }.findFirst().orElseThrow()

        assertTrue(worker.contains(workerBrawler), "worker 의 brawlstars 모듈이 $workerBrawler 를 담지 않는다")
        assertTrue(!api.contains(workerBrawler), "api 의 brawlstars 모듈이 $workerBrawler 를 담는다")
    }

    @Test
    fun `공개 패키지 규칙`() {
        val module = "$basePackage.api.brawlstars"
        val published =
            listOf(
                "domain",
                "domain.sub",
                "application",
                "application.sub",
                "controller.response",
                "controller.v1.response",
                "controller.v2.response",
            )
        val notPublished =
            listOf(
                "implement",
                "controller",
                "controller.query",
                "controller.request",
                "controller.v1.request",
                "controller.v1",
            )

        published.forEach {
            assertTrue(DomainModuleDetectionStrategy.isPublished(module, "$module.$it"), "$it 는 공개여야 한다")
        }
        notPublished.forEach {
            assertTrue(!DomainModuleDetectionStrategy.isPublished(module, "$module.$it"), "$it 는 공개가 아니어야 한다")
        }
    }

    @Test
    fun `Modulith 의 공개 타입은 규칙대로다`() {
        val api = appModules(basePackage, "api")
        val exposed =
            api
                .stream()
                .flatMap { module ->
                    module.namedInterfaces
                        .stream()
                        .flatMap { it.asJavaClasses() }
                        .filter { isPublicType(module, it) }
                }.map { it.name }
                .toList()
                .toSet()
        val prefix = "$basePackage.api"

        val expectedPublished =
            listOf(
                "brawlstars.application.ExBrawlerService",
                "brawlstars.controller.v1.response.ExBrawlerResponse",
                "brawlstars.domain.ExBrawler",
                "statistics.controller.response.ExStatisticsResponse",
                "statistics.domain.ExTier",
            )
        val expectedHidden =
            listOf(
                "brawlstars.implement.ExBrawlerRepository",
                "brawlstars.implement.ExBrawlerCache",
                "brawlstars.controller.v1.request.ExBrawlerRequest",
                "brawlstars.ExBrawlerRoot",
                "statistics.controller.query.ExStatisticsComposer",
                "statistics.controller.ExStatisticsController",
            )

        assertTrue(exposed.isNotEmpty(), "공개 타입이 비어 있다")
        expectedPublished.forEach { assertTrue("$prefix.$it" in exposed, "$it 가 공개가 아니다") }
        expectedHidden.forEach { assertTrue("$prefix.$it" !in exposed, "$it 가 공개다") }
    }

    @Test
    fun `도메인 루트의 타입은 Modulith 가 노출로 보지만 공개가 아니다`() {
        val root = "$basePackage.api.brawlstars.ExBrawlerRoot"
        val module =
            appModules(basePackage, "api")
                .stream()
                .filter { it.identifier.toString() == "brawlstars" }
                .findFirst()
                .orElseThrow()
        val type = module.getType(root).orElseThrow()

        assertTrue(module.isExposed(type), "Modulith 가 $root 를 노출로 보지 않는다. 덮는 규칙이 더는 필요 없는지 확인한다")
        assertTrue(!isPublicType(module, type), "$root 가 공개다")
    }

    @Test
    fun `Modulith 의 verify 는 다른 도메인의 비공개 타입을 쓰면 실패한다`() {
        // 예제 api 의 operation 이 brawlstars 의 implement 타입을 쓴다(EXPECTED_EXAMPLE_VIOLATIONS 의 NON_PUBLIC)
        val failure = runCatching { appModules(basePackage, "api").verify() }.exceptionOrNull()

        assertTrue(failure != null, "verify() 가 예제 api 에서 통과했다")
        assertTrue(
            failure.message.orEmpty().contains("ExBrawlerRepository"),
            "verify() 의 실패가 비공개 타입 접근을 짚지 않는다: ${failure.message}",
        )
    }
}
