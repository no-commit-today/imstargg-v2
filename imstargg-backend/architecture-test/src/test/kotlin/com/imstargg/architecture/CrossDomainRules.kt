package com.imstargg.architecture

import com.lemonappdev.konsist.api.Konsist
import com.lemonappdev.konsist.api.declaration.KoFileDeclaration
import com.tngtech.archunit.core.domain.JavaClass

/**
 * 도메인 사이의 규칙. 선언 차례가 기록 차례다. 한 (출발 파일, 대상 타입)에 여럿이 걸리면 앞선 하나만 적는다.
 *
 * - [DIRECTION]·[NON_PUBLIC]: Modulith 가 꺼낸 의존(출발 타입 → 대상 타입)으로 본다
 * - [SERVICE_SYNC_CALL]·[SERVICE_CALLER]·[RESPONSE_USER]: Konsist 가 읽은 파일의 패키지와 import 로 본다.
 *   관계 표에 방향이 있을 때만 본다([importRules])
 */
enum class CrossDomainRule {
    /** 관계 표에 없는 방향으로 다른 도메인의 타입을 쓴다 */
    DIRECTION,

    /** 다른 도메인의 공개 범위 밖 타입(implement, 진입 계층, 요청 타입)을 쓴다 */
    NON_PUBLIC,

    /** '동기 호출'이 없는 방향으로 다른 도메인의 `application` 을 쓴다 */
    SERVICE_SYNC_CALL,

    /** implement 와 `controller.query`(하위 포함) 밖에서 다른 도메인의 `application` 을 쓴다 */
    SERVICE_CALLER,

    /** `controller`(하위 포함) 밖에서 다른 도메인의 응답 타입을 쓴다 */
    RESPONSE_USER,
}

/**
 * `"$basePackage.{앱}.{도메인}"` 의 코드가 같은 앱의 다른 도메인을 쓰는 곳 가운데 [CrossDomainRule] 에 걸리는 것.
 *
 * 규칙마다 걸리는 것을 모두 모은 뒤 (출발 파일, 대상 타입)마다 [CrossDomainRule] 의 차례가 가장 앞선 하나만 남긴다.
 *
 * @param sourceRoots Konsist 가 읽을 파일을 고르는 경로 조각(예: `/architecture-test/src/main/kotlin/`)
 */
fun crossDomainViolations(
    basePackage: String,
    sourceRoots: List<String>,
): Set<Violation> {
    val apps = readApps(basePackage)
    val files = readSourceFiles(sourceRoots)

    val modulithDomains =
        apps.modules
            .flatMap { (app, modules) -> modules.stream().map { app to it.identifier.toString() }.toList() }
            .toSet()
    check(modulithDomains.isNotEmpty()) {
        "Modulith 가 $basePackage 아래에서 읽은 도메인 모듈이 없다. 읽은 앱: ${apps.modules.keys}, 클래스가 없어 건너뛴 앱: ${apps.skipped}"
    }
    val konsistDomains = files.mapNotNull { placeOfFile(basePackage, it) }.map { it.app to it.domain }.toSet()
    check(konsistDomains == modulithDomains) {
        "Konsist 가 읽은 (앱, 도메인) $konsistDomains 와 Modulith 가 읽은 모듈 $modulithDomains 이 다르다. " +
            "sourceRoots=$sourceRoots, 클래스가 없어 건너뛴 앱: ${apps.skipped}"
    }

    return (modulithHits(apps) + konsistHits(basePackage, files))
        .groupBy { it.source to it.target }
        .values
        .map { sameUse -> sameUse.minBy { CrossDomainRule.valueOf(it.rule).ordinal } }
        .toSet()
}

// --- Modulith: 방향과 공개 범위 ---

private fun modulithHits(apps: ReadApps): List<Violation> =
    apps.modules.values.flatMap { modules ->
        modules.stream().toList().flatMap { module ->
            val sourceDomain = module.identifier.toString()
            module.getDirectDependencies(modules).stream().toList().flatMap { dependency ->
                val targetModule = dependency.targetModule
                val source = sourceFileOf(dependency.sourceType)
                val target = typeNameOf(dependency.targetType)
                buildList {
                    if (allowedAccess(sourceDomain, targetModule.identifier.toString()) == null) {
                        add(Violation(CrossDomainRule.DIRECTION.name, source, target))
                    }
                    if (!targetModule.isExposed(dependency.targetType)) {
                        add(Violation(CrossDomainRule.NON_PUBLIC.name, source, target))
                    }
                }
            }
        }
    }

/**
 * 클래스 파일의 SourceFile 속성(파일 이름)과 클래스의 패키지로 출발 파일을 얻는다.
 * 중첩·companion·람다 클래스와 최상위 함수의 `…Kt` 클래스도 SourceFile 속성이 바깥 파일을 가리킨다.
 */
internal fun sourceFileOf(type: JavaClass): String {
    val fileName =
        type.source
            .flatMap { it.fileName }
            .orElseThrow { IllegalStateException("${type.name} 의 클래스 파일에 소스 파일 이름이 없다") }
    return "${type.packageName.replace('.', '/')}/$fileName"
}

/** 중첩 타입은 import 에 적는 이름(`Outer.Inner`)으로 맞춘다. ArchUnit 의 이름은 `Outer$Inner` 다. */
internal fun typeNameOf(type: JavaClass): String = type.name.replace('$', '.')

// --- Konsist: 자리 ---

internal fun readSourceFiles(sourceRoots: List<String>): List<KoFileDeclaration> {
    require(sourceRoots.isNotEmpty()) { "sourceRoots 가 비어 있다" }
    val projectFiles = Konsist.scopeFromProject().files
    val filesByRoot = sourceRoots.associateWith { root -> projectFiles.filter { it.path.contains(root) } }
    val emptyRoots = filesByRoot.filterValues { it.isEmpty() }.keys
    check(emptyRoots.isEmpty()) { "Konsist 가 이 경로 조각에서 파일을 읽지 못했다: $emptyRoots" }
    return filesByRoot.values.flatten().distinct()
}

private fun konsistHits(
    basePackage: String,
    files: List<KoFileDeclaration>,
): List<Violation> =
    files.flatMap { file ->
        if (placeOfFile(basePackage, file) == null) return@flatMap emptyList()
        val sourcePackage = file.packagee!!.name
        val source = "${sourcePackage.replace('.', '/')}/${file.nameWithExtension}"
        file.imports.flatMap { import ->
            importRules(basePackage, sourcePackage, import.name, import.isWildcard)
                .map { Violation(it.name, source, import.name) }
        }
    }

/**
 * 패키지 [sourcePackage] 의 파일이 import 하나([importName])로 걸리는 Konsist 규칙. 차례를 정리하기 전이라 여럿일 수 있다.
 *
 * 같은 앱의 다른 도메인을 가리키는 import 만 본다. 관계 표에 그 방향이 없으면 아무것도 내지 않는다.
 * 방향이 없으면 `DIRECTION` 하나이고 그것은 Modulith 가 짚는다. 방향이 있을 때만 나머지를 본다.
 */
internal fun importRules(
    basePackage: String,
    sourcePackage: String,
    importName: String,
    isWildcard: Boolean = false,
): List<CrossDomainRule> {
    val source = placeOf(basePackage, sourcePackage) ?: return emptyList()
    val target = placeOf(basePackage, if (isWildcard) importName else packageOfImport(importName)) ?: return emptyList()
    if (target.app != source.app || target.domain == source.domain) return emptyList()
    check(!isWildcard) { "$sourcePackage 의 와일드카드 import $importName.* 로는 대상 타입을 알 수 없다" }
    val access = allowedAccess(source.domain, target.domain) ?: return emptyList()

    return buildList {
        val isService = target.layers.firstOrNull() == "application"
        if (isService && Access.SYNC_CALL !in access) {
            add(CrossDomainRule.SERVICE_SYNC_CALL)
        }
        if (isService && !source.mayUseOtherService()) {
            add(CrossDomainRule.SERVICE_CALLER)
        }
        if (isResponsePackage(target.layers) && source.layers.firstOrNull() != "controller") {
            add(CrossDomainRule.RESPONSE_USER)
        }
    }
}

/**
 * import 이름에서 패키지를 떼어 낸다. 패키지 마디는 소문자로 시작한다는 Kotlin 관례에 기댄다.
 * 대문자로 시작하는 마디(타입) 앞까지가 패키지이고, 그런 마디가 없으면 마지막 마디(최상위 함수·속성)를 뺀다.
 */
private fun packageOfImport(importName: String): String {
    val segments = importName.split('.')
    val packageSegments = segments.takeWhile { it.firstOrNull()?.isUpperCase() != true }
    return (if (packageSegments.size == segments.size) segments.dropLast(1) else packageSegments).joinToString(".")
}

// --- 자리 ---

/** `"$basePackage.{앱}.{도메인}.{layers}"` 의 자리. [layers] 는 도메인 아래 패키지 마디다. */
internal data class Place(
    val app: String,
    val domain: String,
    val layers: List<String>,
) {
    /** 다른 도메인의 `application` 을 쓸 수 있는 자리: implement 와 `controller.query`(하위 포함) */
    fun mayUseOtherService(): Boolean =
        layers.firstOrNull() == "implement" || (layers.getOrNull(0) == "controller" && layers.getOrNull(1) == "query")
}

internal fun placeOf(
    basePackage: String,
    packageName: String,
): Place? {
    if (!packageName.startsWith("$basePackage.")) return null
    val segments = packageName.removePrefix("$basePackage.").split('.')
    if (segments.size < 2) return null
    val (app, domain) = segments
    if (app !in APPS || domain in NON_DOMAIN_PACKAGES) return null
    return Place(app, domain, segments.drop(2))
}

private fun placeOfFile(
    basePackage: String,
    file: KoFileDeclaration,
): Place? = file.packagee?.name?.let { placeOf(basePackage, it) }
