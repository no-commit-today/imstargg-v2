package com.imstargg.architecture

enum class Access { SYNC_CALL, DATA_READ }

/**
 * 도메인 사이의 허용 관계(DOMAIN.md 관계 표). 출발 도메인 → 대상 도메인 → 방식. 네 앱에 같이 쓴다.
 *
 * 여기에 없는 방향은 허용되지 않는다.
 */
val ALLOWED_RELATIONS: Map<String, Map<String, Set<Access>>> =
    mapOf(
        "brawlstars" to emptyMap(),
        "renewal" to
            mapOf(
                "brawlstars" to setOf(Access.SYNC_CALL, Access.DATA_READ),
                "statistics" to setOf(Access.SYNC_CALL),
            ),
        "statistics" to mapOf("brawlstars" to setOf(Access.SYNC_CALL, Access.DATA_READ)),
        "operation" to mapOf("brawlstars" to setOf(Access.DATA_READ)),
        "user" to emptyMap(),
    )

/**
 * 코드에 있는 (앱, 도메인 모듈) 가운데 [ALLOWED_RELATIONS] 의 키에 없는 것(`docs/superpowers/specs/2026-11-13-domain-centric-structure-design.md` §8.1). 도메인마다 허용 관계가 선언돼 있어야 한다.
 * 모듈은 [readApps] 가 읽은 앱 바로 아래 패키지(`support`·`config` 제외)다.
 */
fun undeclaredDomains(basePackage: String): Set<Pair<String, String>> =
    readApps(basePackage)
        .modules
        .flatMap { (app, modules) -> modules.stream().map { app to it.identifier.toString() }.toList() }
        .filter { (_, domain) -> domain !in ALLOWED_RELATIONS.keys }
        .toSet()

/** 관계 표에 있는 방향이면 그 방식, 없는 방향이면 `null` */
fun allowedAccess(
    sourceDomain: String,
    targetDomain: String,
): Set<Access>? = ALLOWED_RELATIONS[sourceDomain]?.get(targetDomain)
