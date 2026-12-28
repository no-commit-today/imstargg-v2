package com.imstargg.architecture

import com.tngtech.archunit.core.domain.JavaClass
import com.tngtech.archunit.core.importer.ClassFileImporter
import com.tngtech.archunit.library.dependencies.SlicesRuleDefinition.slices

/**
 * [basePackage] 아래 패키지끼리 돌아가며 의존하면 실패한다. 실패 메시지에 순환의 경로와 의존마다의 파일·줄이 나온다.
 *
 * 하위 도메인 사이의 방향은 앱마다 달라(전적과 수집이 api 와 워커에서 서로 반대다) 표로 정하지 않고, 순환이 없는 것만 지킨다.
 * 클래스 파일을 읽으므로 컴파일할 때 값으로 바뀌는 `const val` 만 쓰는 의존은 세지 않는다.
 *
 * @param excludedPackage 이 패키지와 하위는 읽지 않는다
 */
internal fun assertNoPackageCycles(
    basePackage: String,
    excludedPackage: String? = null,
) {
    val imported = ClassFileImporter().importPackages(basePackage)
    val classes =
        if (excludedPackage == null) imported else imported.that(JavaClass.Predicates.resideOutsideOfPackage("$excludedPackage.."))
    check(classes.isNotEmpty()) { "$basePackage 아래에서 읽은 클래스가 없다" }

    slices()
        .matching("$basePackage.(**)")
        .should()
        .beFreeOfCycles()
        .because("두 패키지가 함께 쓰는 타입을 한쪽으로 옮겨 의존을 한 방향으로 만든다")
        .check(classes)
}
