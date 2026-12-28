package com.imstargg.architecture

import com.lemonappdev.konsist.api.declaration.KoFileDeclaration
import com.tngtech.archunit.core.domain.JavaClass
import com.tngtech.archunit.core.importer.ClassFileImporter

/**
 * import 와 패키지 자리의 규칙(`docs/superpowers/specs/2026-11-13-domain-centric-structure-design.md` §8.2). 선언 차례가 기록 차례다. 한 (출발 파일, 대상)에 여럿이 걸리면 앞선 하나만 적는다.
 *
 * 모두 Konsist 가 읽은 파일의 package 와 import 로 본다. import 이름은 그대로 접두어로 판정한다(와일드카드도 같다).
 * 다만 [SERVICE_TO_SERVICE] 는 import 가 아니라 ArchUnit 이 읽은 클래스 파일의 생성자 인자로 본다(같은 패키지의 Service 는 import 없이 쓰기 때문이다). [APPLICATION_NOT_SERVICE] 는 파일의 최상위 타입 이름으로 본다.
 */
enum class SourceRule {
    /** 앱 이름 다음 자리에 도메인, `support`, `config` 가 아닌 패키지가 온다. 대상은 어긋난 패키지다 */
    APP_NEXT_SEGMENT,

    /** 도메인 바로 아래 파일이거나, 도메인 다음 마디가 그 앱의 계층이 아니다. 대상은 그 파일의 패키지다 */
    DOMAIN_NEXT_SEGMENT,

    /** `support` 가 도메인을 import 한다 */
    SUPPORT_TO_DOMAIN,

    /** 도메인과 `support` 가 `config` 를 import 한다 */
    TO_CONFIG,

    /** `domain` 패키지가 Kotlin·JDK 표준 라이브러리, core-enum, `support:datetime`, 같은 앱의 `domain` 밖을 import 한다 */
    DOMAIN_PURITY,

    /** `api` 에서 JPA·db-core·redis-core 를, 워커에서 redis-core 를 implement 밖에서 import 한다 */
    JPA_LAYER,

    /** 공식 API 클라이언트를 brawlstars 밖에서(워커와 배치는 brawlstars 의 implement 밖에서) import 한다 */
    OFFICIAL_API,

    /** `{d}` 의 코드가 관계 표에 '데이터 읽기'가 없는 다른 도메인의 db-core·redis-core 패키지를 import 한다 */
    DATA_OWNER,

    /** `implement` 가 같은 도메인의 `application` 을 import 한다 */
    IMPLEMENT_TO_OWN_SERVICE,

    /** `controller`·`consumer`·`schedule` 이 같은 도메인의 `implement` 를 import 한다(`job` 은 뺀다) */
    ENTRY_TO_IMPLEMENT,

    /** `application`·`implement` 가 같은 도메인의 `controller`·`consumer`·`schedule`·`job` 을 import 한다 */
    TO_ENTRY_LAYER,

    /** Service(`application` 패키지의 클래스)의 생성자가 같은 앱의 다른 Service 를 인자로 받는다. 대상은 인자 타입의 전체 이름이다 */
    SERVICE_TO_SERVICE,

    /** `application` 과 하위 패키지에 이름이 `Service` 로 끝나지 않는 최상위 타입을 둔다. 대상은 그 타입의 전체 이름이다 */
    APPLICATION_NOT_SERVICE,

    /** slf4j 의 `Logger`·`LoggerFactory` 를 import 한다 */
    SLF4J_LOGGER,
}

private val APP_NEXT_SEGMENTS = DOMAINS + NON_DOMAIN_PACKAGES

/** `"$basePackage.{앱}.{next}.{layers}"` 의 자리. 앱 바로 아래 파일이면 [next] 가 `null` 이다. */
private data class AppPlace(
    val app: String,
    val next: String?,
    val layers: List<String>,
)

private fun appPlaceOf(
    basePackage: String,
    packageName: String,
): AppPlace? {
    if (!packageName.startsWith("$basePackage.")) return null
    val segments = packageName.removePrefix("$basePackage.").split('.')
    val app = segments.first()
    if (app !in APPS) return null
    return AppPlace(app = app, next = segments.getOrNull(1), layers = segments.drop(2))
}

internal fun appNextSegmentOf(
    basePackage: String,
    packageName: String,
): String? {
    val place = appPlaceOf(basePackage, packageName) ?: return null
    return when (place.next) {
        null -> "$basePackage.${place.app}"
        !in APP_NEXT_SEGMENTS -> "$basePackage.${place.app}.${place.next}"
        else -> null
    }
}

/** 앱마다 도메인 아래에 올 수 있는 계층(스펙 §3). 계층 다음의 하위 마디는 무엇이든 된다 */
internal val APP_LAYERS: Map<String, Set<String>> =
    mapOf(
        "api" to setOf("controller", "application", "implement", "domain"),
        "admin" to setOf("controller", "application", "implement", "domain"),
        "worker" to setOf("consumer", "schedule", "application", "implement", "domain"),
        "batch" to setOf("job", "implement", "domain"),
    )

/**
 * `"$basePackage.{앱}.{도메인}"` 아래 파일의 패키지 [packageName] 에서 도메인 다음 마디가 없거나 그 앱의 계층이 아니면 [packageName], 아니면 `null`.
 * 도메인 밖(`support`·`config`·앱 바로 아래 등)은 [appNextSegmentOf] 가 본다.
 */
internal fun domainNextSegmentOf(
    basePackage: String,
    packageName: String,
): String? {
    val place = appPlaceOf(basePackage, packageName) ?: return null
    if (place.next !in DOMAINS) return null
    return packageName.takeIf { place.layers.firstOrNull() !in APP_LAYERS.getValue(place.app) }
}

/**
 * `"$basePackage.{앱}"` 아래 파일 가운데 [SourceRule] 에 걸리는 것.
 *
 * 규칙마다 걸리는 것을 모두 모은 뒤 (출발 파일, 대상)마다 [SourceRule] 의 차례가 가장 앞선 하나만 남긴다.
 *
 * @param sourceRoots Konsist 가 읽을 파일을 고르는 경로 조각(예: `/architecture-test/src/main/kotlin/`)
 */
fun sourceRuleViolations(
    basePackage: String,
    sourceRoots: List<String>,
): Set<Violation> {
    val appFiles =
        readSourceFiles(sourceRoots).filter { file ->
            file.packagee?.name?.let { appPlaceOf(basePackage, it) } != null
        }
    check(appFiles.isNotEmpty()) { "$basePackage 아래 앱($APPS)의 파일을 읽지 못했다. sourceRoots=$sourceRoots" }

    return (appFiles.flatMap { fileHits(basePackage, it) } + serviceToServiceHits(basePackage))
        .groupBy { it.source to it.target }
        .values
        .map { sameUse -> sameUse.minBy { SourceRule.valueOf(it.rule).ordinal } }
        .toSet()
}

private fun serviceToServiceHits(basePackage: String): List<Violation> {
    val classes = ClassFileImporter().importPackages(basePackage)
    val services = classes.filter { serviceAppOf(basePackage, it) != null }
    check(services.isNotEmpty()) { "$basePackage 아래 앱의 application 패키지에서 읽은 클래스가 없다" }

    return services.flatMap { service ->
        val app = serviceAppOf(basePackage, service)
        service.constructors
            .flatMap { it.rawParameterTypes }
            .filter { param -> serviceAppOf(basePackage, param) == app && param.outermostName() != service.outermostName() }
            .map { Violation(rule = SourceRule.SERVICE_TO_SERVICE.name, source = sourceFileOf(service), target = typeNameOf(it)) }
    }
}

/** Service(`{앱}.{도메인}.application` 과 하위 패키지의 클래스)의 앱. Service 가 아니면 `null` */
private fun serviceAppOf(
    basePackage: String,
    type: JavaClass,
): String? = placeOf(basePackage, type.packageName)?.takeIf { it.layers.firstOrNull() == "application" }?.app

/** 중첩·람다 클래스를 바깥 클래스로 모은 이름. 자기 자신을 받는 인자(캡처 등)를 다른 Service 로 보지 않으려는 것이다. */
private fun JavaClass.outermostName(): String = name.substringBefore('$')

private fun fileHits(
    basePackage: String,
    file: KoFileDeclaration,
): List<Violation> {
    val sourcePackage = file.packagee!!.name
    val source = sourceFileOf(file)
    val packageHit =
        appNextSegmentOf(basePackage, sourcePackage)?.let {
            Violation(rule = SourceRule.APP_NEXT_SEGMENT.name, source = source, target = it)
        }
    val domainHit =
        domainNextSegmentOf(basePackage, sourcePackage)?.let {
            Violation(rule = SourceRule.DOMAIN_NEXT_SEGMENT.name, source = source, target = it)
        }
    val importHits =
        file.imports.flatMap { import ->
            importRulesOf(
                basePackage = basePackage,
                sourcePackage = sourcePackage,
                rawImportName = import.name,
                isWildcard = import.isWildcard,
            ).map {
                Violation(rule = it.name, source = source, target = import.name)
            }
        }
    return listOfNotNull(packageHit, domainHit) + importHits + applicationTypeHits(basePackage, file)
}

/** `application` 에는 Service 만 둔다. 돌려주려고 만드는 타입은 `domain` 에, 조회·저장·외부 호출은 `implement` 에 둔다. */
private fun applicationTypeHits(
    basePackage: String,
    file: KoFileDeclaration,
): List<Violation> {
    val packageName = file.packagee!!.name
    if (placeOf(basePackage, packageName)?.layers?.firstOrNull() != "application") return emptyList()
    return file
        .classesAndInterfacesAndObjects(includeNested = false, includeLocal = false)
        .filterNot { it.name.endsWith("Service") }
        .map {
            Violation(
                rule = SourceRule.APPLICATION_NOT_SERVICE.name,
                source = sourceFileOf(file),
                target = "$packageName.${it.name}",
            )
        }
}

/** 마지막은 `import org.slf4j.*` 다([importRulesOf] 가 `.` 를 붙인다) */
private val SLF4J_LOGGER_IMPORTS = setOf("org.slf4j.Logger", "org.slf4j.LoggerFactory", "org.slf4j.")

private val DOMAIN_PURITY_PREFIXES = listOf("kotlin.", "java.")

/**
 * 패키지 [sourcePackage] 의 파일이 import 하나([importName])로 걸리는 import 규칙. 차례를 정리하기 전이라 여럿일 수 있다.
 * [SourceRule.APP_NEXT_SEGMENT] 는 import 가 아니라 패키지로 보므로 여기에 없다([appNextSegmentOf]).
 *
 * 와일드카드 import([isWildcard])의 이름은 `.*` 없이 패키지 이름뿐이다. 접두어 판정은 `.` 로 끝나는 접두어를 쓰므로 `.` 를 붙여 본다.
 */
internal fun importRulesOf(
    basePackage: String,
    sourcePackage: String,
    rawImportName: String,
    isWildcard: Boolean = false,
): List<SourceRule> {
    val importName = if (isWildcard) "$rawImportName." else rawImportName
    val place = appPlaceOf(basePackage, sourcePackage) ?: return emptyList()
    val app = place.app
    val sourceDomain = place.next?.takeIf { it in DOMAINS }
    val inSupport = place.next == "support"
    val firstLayer = place.layers.firstOrNull()
    val inImplement = sourceDomain != null && firstLayer == "implement"
    val ownDomainPrefix = "$basePackage.$app.$sourceDomain."

    return buildList {
        if (inSupport && DOMAINS.any { importName.startsWith("$basePackage.$app.$it.") }) {
            add(SourceRule.SUPPORT_TO_DOMAIN)
        }
        if ((sourceDomain != null || inSupport) && importName.startsWith("$basePackage.$app.config.")) {
            add(SourceRule.TO_CONFIG)
        }
        if (sourceDomain != null &&
            place.layers.firstOrNull() == "domain" &&
            !isPureImport(basePackage = basePackage, app = app, importName = importName)
        ) {
            add(SourceRule.DOMAIN_PURITY)
        }
        if (!inImplement && isJpaLayerImport(basePackage = basePackage, app = app, importName = importName)) {
            add(SourceRule.JPA_LAYER)
        }
        if (importName.startsWith("$basePackage.client.brawlstars.") && !mayUseOfficialApi(place)) {
            add(SourceRule.OFFICIAL_API)
        }
        if (sourceDomain != null && isOtherDomainData(basePackage = basePackage, sourceDomain = sourceDomain, importName = importName)) {
            add(SourceRule.DATA_OWNER)
        }
        if (inImplement && importName.startsWith("${ownDomainPrefix}application.")) {
            add(SourceRule.IMPLEMENT_TO_OWN_SERVICE)
        }
        if (sourceDomain != null && firstLayer in ENTRY_LAYERS && importName.startsWith("${ownDomainPrefix}implement.")) {
            add(SourceRule.ENTRY_TO_IMPLEMENT)
        }
        if (sourceDomain != null &&
            (firstLayer == "application" || inImplement) &&
            ENTRY_LAYERS_WITH_JOB.any { importName.startsWith("$ownDomainPrefix$it.") }
        ) {
            add(SourceRule.TO_ENTRY_LAYER)
        }
        if (importName in SLF4J_LOGGER_IMPORTS) {
            add(SourceRule.SLF4J_LOGGER)
        }
    }
}

/** 외부에서 들어오는 진입 계층. 배치의 `job` 은 implement 를 쓸 수 있으므로 뺀다 */
private val ENTRY_LAYERS = setOf("controller", "consumer", "schedule")
private val ENTRY_LAYERS_WITH_JOB = ENTRY_LAYERS + "job"

private fun isPureImport(
    basePackage: String,
    app: String,
    importName: String,
): Boolean =
    DOMAIN_PURITY_PREFIXES.any { importName.startsWith(it) } ||
        importName.startsWith("$basePackage.core.enums.") ||
        importName.startsWith("$basePackage.support.datetime.") ||
        DOMAINS.any { importName.startsWith("$basePackage.$app.$it.domain.") }

private fun isJpaLayerImport(
    basePackage: String,
    app: String,
    importName: String,
): Boolean {
    val redis = importName.startsWith("$basePackage.infrastructure.redis.core.")
    return when (app) {
        "api" ->
            redis ||
                importName.startsWith("jakarta.persistence.") ||
                importName.startsWith("org.springframework.data.jpa.") ||
                importName.startsWith("$basePackage.infrastructure.db.core.")
        "worker" -> redis
        else -> false
    }
}

/** 공식 API 클라이언트를 쓸 수 있는 자리: brawlstars 와 하위. 워커와 배치는 brawlstars 의 implement 와 하위 */
private fun mayUseOfficialApi(place: AppPlace): Boolean =
    place.next == "brawlstars" && (place.app !in setOf("worker", "batch") || place.layers.firstOrNull() == "implement")

private val DATA_PACKAGES = listOf("infrastructure.db.core", "infrastructure.redis.core")

private fun isOtherDomainData(
    basePackage: String,
    sourceDomain: String,
    importName: String,
): Boolean =
    DATA_PACKAGES.any { dataPackage ->
        val prefix = "$basePackage.$dataPackage."
        if (!importName.startsWith(prefix)) return@any false
        val owner = importName.removePrefix(prefix).substringBefore('.')
        owner in DOMAINS && owner != sourceDomain && Access.DATA_READ !in allowedAccess(sourceDomain, owner).orEmpty()
    }
