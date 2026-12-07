package com.imstargg.architecture

import com.tngtech.archunit.core.domain.JavaClass
import com.tngtech.archunit.core.domain.JavaMethodCall
import com.tngtech.archunit.core.importer.ClassFileImporter

/**
 * 다른 도메인의 저장소·캐시 저장소·엔티티에 쓰는 호출(스펙 §8.4).
 *
 * - 엔티티: 반환 타입이 `void`(Kotlin `Unit`)인 메서드가 쓰기, 값을 돌려주면 읽기. 이름 목록은 쓰지 않는다
 * - 캐시 저장소: `redis.core` 아래 모든 타입(이름과 무관). 이름이 `find`·`exists`·`count`·`get` 으로 시작하면 읽기, 그 밖은 쓰기
 * - 저장소: `db.core` 아래 이름이 `Repository` 로 끝나는 타입. `find`·`exists`·`count`·`get`·`aggregate` 로 시작하면 읽기, 그 밖은 쓰기
 */
enum class WriteOwnerRule {
    /** `infrastructure.db.core.{다른 도메인}` 의 저장소에 쓴다 */
    WRITE_REPOSITORY,

    /** `infrastructure.redis.core.{다른 도메인}` 의 캐시 저장소에 쓴다 */
    WRITE_CACHE,

    /** `infrastructure.db.core.{다른 도메인}` 의 엔티티에 쓴다 */
    WRITE_ENTITY,
}

private val ENTITY_ANNOTATIONS =
    setOf(
        "jakarta.persistence.Entity",
        "jakarta.persistence.MappedSuperclass",
        "jakarta.persistence.Embeddable",
    )
private val CACHE_READ_PREFIXES = listOf("find", "exists", "count", "get")
private val REPOSITORY_READ_PREFIXES = CACHE_READ_PREFIXES + "aggregate"

/**
 * `"$basePackage.{앱}.{도메인}"` 의 코드가 `"$basePackage.infrastructure.db.core.{다른 도메인}"` 과
 * `"$basePackage.infrastructure.redis.core.{다른 도메인}"` 의 타입에 하는 호출 가운데 쓰기.
 *
 * 호출의 대상 타입은 호출부에 적힌 타입이다. `repo.save(x)` 의 `repo` 가 `ExBrawlerJpaRepository` 면
 * `save` 가 상위 인터페이스에 선언돼 있어도 `ExBrawlerJpaRepository#save` 다.
 * 인프라 타입의 도메인은 `core.` 바로 뒤 패키지 마디다. 출발 코드의 도메인과 다르면 '다른 도메인'이다.
 */
fun writeOwnerViolations(basePackage: String): Set<Violation> {
    val classes = ClassFileImporter().importPackages(basePackage)
    val dbCore = "$basePackage.infrastructure.db.core."
    val redisCore = "$basePackage.infrastructure.redis.core."

    val sources = classes.filter { sourceDomainOf(basePackage, it) != null }
    check(sources.isNotEmpty()) { "$basePackage 아래 앱·도메인 패키지에서 읽은 클래스가 없다" }

    return sources
        .flatMap { source ->
            val sourceDomain = sourceDomainOf(basePackage, source)
            source.methodCallsFromSelf.mapNotNull { call ->
                val owner = call.target.owner
                val rule =
                    when {
                        owner.name.startsWith(dbCore) && owner.name.removePrefix(dbCore).domainSegment() != sourceDomain ->
                            if (owner.isEntity()) WriteOwnerRule.WRITE_ENTITY else WriteOwnerRule.WRITE_REPOSITORY
                        owner.name.startsWith(redisCore) && owner.name.removePrefix(redisCore).domainSegment() != sourceDomain ->
                            WriteOwnerRule.WRITE_CACHE
                        else -> null
                    }
                if (rule == null || !isWrite(rule, owner, call)) return@mapNotNull null
                Violation(rule.name, sourceFileOf(source), "${typeNameOf(owner)}#${call.target.name}")
            }
        }.toSet()
}

private fun isWrite(
    rule: WriteOwnerRule,
    owner: JavaClass,
    call: JavaMethodCall,
): Boolean =
    when (rule) {
        WriteOwnerRule.WRITE_ENTITY -> call.target.rawReturnType.name == "void"
        WriteOwnerRule.WRITE_CACHE -> !isCacheRead(call.target.name)
        WriteOwnerRule.WRITE_REPOSITORY -> owner.simpleName.endsWith("Repository") && !isRepositoryRead(call.target.name)
    }

internal fun isCacheRead(method: String): Boolean = CACHE_READ_PREFIXES.any { method.startsWith(it) }

internal fun isRepositoryRead(method: String): Boolean = REPOSITORY_READ_PREFIXES.any { method.startsWith(it) }

private fun JavaClass.isEntity(): Boolean = annotations.any { it.rawType.name in ENTITY_ANNOTATIONS }

private fun String.domainSegment(): String = substringBefore('.')

/** `"$basePackage.{앱}.{도메인}…"` 의 도메인. 앱 아래 도메인 패키지가 아니면 null */
private fun sourceDomainOf(
    basePackage: String,
    type: JavaClass,
): String? {
    if (!type.packageName.startsWith("$basePackage.")) return null
    val segments = type.packageName.removePrefix("$basePackage.").split('.')
    if (segments.size < 2) return null
    val (app, domain) = segments
    return if (app in APPS && domain !in NON_DOMAIN_PACKAGES) domain else null
}
