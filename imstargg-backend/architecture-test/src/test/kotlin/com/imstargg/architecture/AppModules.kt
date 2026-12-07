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

/**
 * `"$basePackage.$app"` 바로 아래 패키지(`support`·`config` 제외)를 모듈로 읽는다.
 *
 * 그 패키지에 클래스가 없으면 Modulith 가 `IllegalArgumentException` 을 던진다. 앱 넷을 함께 읽을 때는 [readApps] 를 쓴다.
 */
fun appModules(
    basePackage: String,
    app: String,
): ApplicationModules = ApplicationModules.of("$basePackage.$app")

/** [readApps] 의 결과. [skipped] 는 패키지에 클래스가 없어 건너뛴 앱이다. */
class ReadApps(
    val modules: Map<String, ApplicationModules>,
    val skipped: List<String>,
)

/**
 * [APPS] 를 앱마다 [appModules] 로 읽는다. 패키지에 클래스가 없는 앱만 건너뛰고, 읽은 앱이 없으면 실패한다.
 *
 * 예제에는 `api`·`worker` 만 있다. 건너뛴 앱은 [ReadApps.skipped] 와 실패 메시지에 남는다.
 */
fun readApps(basePackage: String): ReadApps {
    val modules = linkedMapOf<String, ApplicationModules>()
    val skipped = mutableListOf<String>()
    APPS.forEach { app ->
        val read = appModulesOrNull(basePackage, app)
        if (read == null) skipped += app else modules[app] = read
    }
    check(modules.isNotEmpty()) { "$basePackage 아래에서 읽은 앱이 없다. 클래스가 없어 건너뛴 앱: $skipped" }
    return ReadApps(modules, skipped)
}

private fun appModulesOrNull(
    basePackage: String,
    app: String,
): ApplicationModules? =
    try {
        appModules(basePackage, app)
    } catch (e: IllegalArgumentException) {
        // Modulith 2.1.1 ApplicationModules: Assert.notEmpty(allClasses, "No classes found in packages %s!")
        if (e.message.orEmpty().startsWith("No classes found in packages")) null else throw e
    }

/** 도메인 아래 패키지 마디가 응답 타입의 패키지인가: `controller` 아래에서 마지막 마디가 `response` */
fun isResponsePackage(layers: List<String>): Boolean = layers.size >= 2 && layers.first() == "controller" && layers.last() == "response"

/**
 * 테스트 전용 모듈 정의. `src/test/resources/application.yml` 의 `spring.modulith.detection-strategy` 로 등록한다.
 *
 * 공개 범위는 `domain`·`application` 과 그 하위, 그리고 `controller` 아래 마지막 마디가 `response` 인 패키지
 * (`controller.response`, `controller.v1.response`, `controller.v2.response` 등)다. `request` 패키지는 공개가 아니다.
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
                "controller" -> isResponsePackage(segments)
                else -> false
            }
        }
    }
}
