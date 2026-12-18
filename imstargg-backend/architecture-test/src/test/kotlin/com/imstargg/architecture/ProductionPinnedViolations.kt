package com.imstargg.architecture

/** 도메인 사이의 위반(`docs/superpowers/specs/2026-11-13-domain-centric-structure-design.md` §7). 줄마다 이유를 주석으로 단다. */
val PINNED_CROSS_DOMAIN: Set<Violation> = emptySet()

/** 소스 규칙 위반(스펙 §7). */
val PINNED_SOURCE_RULES: Set<Violation> = emptySet()

/** 쓰기 위반(스펙 §7). */
val PINNED_WRITE_OWNER: Set<Violation> = emptySet()

/** 문자열 SQL 로 쓰는 파일(스펙 §8.4). */
val PINNED_SQL_WRITE_FILES: Set<Violation> =
    setOf(
        // §8.4: 문자열 SQL 을 쓰는 파일
        Violation(rule = "STRING_SQL", source = "com/imstargg/batch/brawlstars/job/collection/PartitionManageJobConfig.kt", target = ""),
        // §8.4: 문자열 SQL 을 쓰는 파일
        Violation(rule = "STRING_SQL", source = "com/imstargg/batch/statistics/implement/patch/PatchStatsWriter.kt", target = ""),
        // §8.4: 문자열 SQL 을 쓰는 파일
        Violation(
            rule = "STRING_SQL",
            source = "com/imstargg/infrastructure/db/core/brawlstars/collection/repository/CollectionBattleTeamPlayerJdbcRepository.kt",
            target = "",
        ),
        // §8.4: 문자열 SQL 을 쓰는 파일
        Violation(rule = "STRING_SQL", source = "com/imstargg/infrastructure/db/core/lock/PostgresAdvisoryLockTemplate.kt", target = ""),
    )
