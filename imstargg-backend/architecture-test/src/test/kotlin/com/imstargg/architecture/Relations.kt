package com.imstargg.architecture

enum class Access { SYNC_CALL, DATA_READ }

/**
 * 도메인 사이의 허용 관계(DOMAIN.md 관계 표). 출발 도메인 → 대상 도메인 → 방식. 네 앱에 같이 쓴다.
 *
 * 여기에 없는 방향은 허용되지 않는다.
 */
val ALLOWED_RELATIONS: Map<String, Map<String, Set<Access>>> =
    mapOf(
        "renewal" to
            mapOf(
                "brawlstars" to setOf(Access.SYNC_CALL, Access.DATA_READ),
                "statistics" to setOf(Access.SYNC_CALL),
            ),
        "statistics" to mapOf("brawlstars" to setOf(Access.SYNC_CALL, Access.DATA_READ)),
        "operation" to mapOf("brawlstars" to setOf(Access.DATA_READ)),
    )

/** 관계 표에 있는 방향이면 그 방식, 없는 방향이면 `null` */
fun allowedAccess(
    sourceDomain: String,
    targetDomain: String,
): Set<Access>? = ALLOWED_RELATIONS[sourceDomain]?.get(targetDomain)
