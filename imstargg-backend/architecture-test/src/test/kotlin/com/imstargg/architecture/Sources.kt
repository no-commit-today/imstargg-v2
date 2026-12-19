package com.imstargg.architecture

import com.lemonappdev.konsist.api.Konsist
import com.lemonappdev.konsist.api.declaration.KoFileDeclaration
import com.tngtech.archunit.core.domain.JavaClass

// 규칙 파일이 함께 쓰는 소스 읽기와 이름 도출. (출발 파일, 대상)으로 묶으려면 두 도구의 출발 파일이 글자까지 같아야 한다.

/**
 * 출발 파일 경로: `패키지 경로/파일 이름`. 패키지가 없으면(기본 패키지) 파일 이름만이다.
 * 클래스 파일([sourceFileOf] 의 JavaClass)과 소스 파일([sourceFileOf] 의 KoFileDeclaration)이 같은 식을 쓴다.
 */
internal fun sourcePathOf(
    packageName: String?,
    fileName: String,
): String = if (packageName.isNullOrEmpty()) fileName else "${packageName.replace('.', '/')}/$fileName"

/**
 * 클래스 파일의 SourceFile 속성(파일 이름)과 클래스의 패키지로 출발 파일을 얻는다.
 * 중첩·companion·람다 클래스와 최상위 함수의 `…Kt` 클래스도 SourceFile 속성이 바깥 파일을 가리킨다.
 */
internal fun sourceFileOf(type: JavaClass): String {
    val fileName =
        type.source
            .flatMap { it.fileName }
            .orElseThrow { IllegalStateException("${type.name} 의 클래스 파일에 소스 파일 이름이 없다") }
    return sourcePathOf(type.packageName, fileName)
}

/** Konsist 가 읽은 파일의 출발 파일. 패키지 선언이 없는 파일도 실패하지 않는다. */
internal fun sourceFileOf(file: KoFileDeclaration): String = sourcePathOf(file.packagee?.name, file.nameWithExtension)

/** 중첩 타입은 import 에 적는 이름(`Outer.Inner`)으로 맞춘다. ArchUnit 의 이름은 `Outer$Inner` 다. */
internal fun typeNameOf(type: JavaClass): String = type.name.replace('$', '.')

internal fun readSourceFiles(sourceRoots: List<String>): List<KoFileDeclaration> {
    require(sourceRoots.isNotEmpty()) { "sourceRoots 가 비어 있다" }
    val projectFiles = Konsist.scopeFromProject().files
    val filesByRoot = sourceRoots.associateWith { root -> projectFiles.filter { it.path.contains(root) } }
    val emptyRoots = filesByRoot.filterValues { it.isEmpty() }.keys
    check(emptyRoots.isEmpty()) { "Konsist 가 이 경로 조각에서 파일을 읽지 못했다: $emptyRoots" }
    return filesByRoot.values.flatten().distinct()
}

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
    return Place(app = app, domain = domain, layers = segments.drop(2))
}
