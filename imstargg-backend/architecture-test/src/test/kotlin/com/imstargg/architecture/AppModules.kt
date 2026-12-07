package com.imstargg.architecture

import org.springframework.modulith.core.ApplicationModuleDetectionStrategy
import org.springframework.modulith.core.ApplicationModuleInformation
import org.springframework.modulith.core.ApplicationModules
import org.springframework.modulith.core.JavaPackage
import org.springframework.modulith.core.NamedInterface
import org.springframework.modulith.core.NamedInterfaces
import java.util.stream.Stream

val APPS = listOf("api", "admin", "worker", "batch")

/** 앱 바로 아래 패키지 가운데 도메인이 아닌 것 */
val NON_DOMAIN_PACKAGES = setOf("support", "config")

/** `"$basePackage.$app"` 바로 아래 패키지(`support`·`config` 제외)를 모듈로 읽는다. */
fun appModules(
    basePackage: String,
    app: String,
): ApplicationModules = ApplicationModules.of("$basePackage.$app")

/**
 * 테스트 전용 모듈 정의. `src/test/resources/application.yml` 의 `spring.modulith.detection-strategy` 로 등록한다.
 *
 * 공개 범위는 `domain`·`application` 과 그 하위, 그리고 `controller` 아래 마지막 마디가 `response` 인 패키지
 * (`controller.response`, `controller.v1.response`)다. `request` 패키지는 공개가 아니다.
 */
class DomainModuleDetectionStrategy : ApplicationModuleDetectionStrategy {
    override fun getModuleBasePackages(rootPackage: JavaPackage): Stream<JavaPackage> =
        rootPackage.directSubPackages.stream().filter { it.name.substringAfterLast('.') !in NON_DOMAIN_PACKAGES }

    override fun detectNamedInterfaces(
        basePackage: JavaPackage,
        information: ApplicationModuleInformation,
    ): NamedInterfaces {
        // NamedInterface.unnamed 는 그 패키지에 직접 있는 타입만 담는다. 공개 패키지마다 만들어 합친다.
        val published =
            basePackage
                .getSubPackagesMatching { candidate, _ -> isPublished(basePackage.name, candidate.name) }
                .map { NamedInterface.unnamed(it) }
                .toList()

        return NamedInterfaces
            .builder(basePackage)
            .including { false }
            .build()
            .and(published)
    }

    companion object {
        internal fun isPublished(
            modulePackage: String,
            packageName: String,
        ): Boolean {
            val segments = packageName.removePrefix("$modulePackage.").split(".")
            return when (segments.first()) {
                "domain", "application" -> true
                "controller" -> segments.last() == "response" && (segments.size == 2 || (segments.size == 3 && segments[1] == "v1"))
                else -> false
            }
        }
    }
}
