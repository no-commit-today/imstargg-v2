package com.imstargg.architecture

/** 도메인 사이의 위반(스펙 §7). 줄마다 이유를 주석으로 단다. */
val PINNED_CROSS_DOMAIN: Set<Violation> =
    setOf(
    )

/** 소스 규칙 위반(스펙 §7). */
val PINNED_SOURCE_RULES: Set<Violation> =
    setOf(
        // §7-8: 워커의 brawlstars Service 가 공식 API 클라이언트를 부른다
        Violation(
            "OFFICIAL_API",
            "com/imstargg/worker/brawlstars/application/collection/CollectionBattleAccumulationService.kt",
            "com.imstargg.client.brawlstars.BrawlStarsClient",
        ),
        // §7-8: 워커의 brawlstars Service 가 공식 API 클라이언트를 부른다
        Violation(
            "OFFICIAL_API",
            "com/imstargg/worker/brawlstars/application/collection/CollectionBattleAccumulationService.kt",
            "com.imstargg.client.brawlstars.response.BattleResponse",
        ),
        // §7-8: 워커의 brawlstars Service 가 공식 API 클라이언트를 부른다
        Violation(
            "OFFICIAL_API",
            "com/imstargg/worker/brawlstars/application/collection/CollectionBattleAccumulationService.kt",
            "com.imstargg.client.brawlstars.response.ListResponse",
        ),
        // §7-8: 워커의 brawlstars Service 가 공식 API 클라이언트를 부른다
        Violation(
            "OFFICIAL_API",
            "com/imstargg/worker/brawlstars/application/player/PlayerRefreshService.kt",
            "com.imstargg.client.brawlstars.BrawlStarsClient",
        ),
    )

/** 쓰기 위반(스펙 §7). */
val PINNED_WRITE_OWNER: Set<Violation> = emptySet()

/** 문자열 SQL 로 쓰는 파일(스펙 §8.4). */
val PINNED_SQL_WRITE_FILES: Set<Violation> =
    setOf(
        // §8.4: 문자열 SQL 을 쓰는 파일
        Violation("STRING_SQL", "com/imstargg/batch/brawlstars/job/collection/PartitionManageJobConfig.kt", ""),
        // §8.4: 문자열 SQL 을 쓰는 파일
        Violation("STRING_SQL", "com/imstargg/batch/statistics/implement/patch/PatchStatsWriter.kt", ""),
        // §8.4: 문자열 SQL 을 쓰는 파일
        Violation(
            "STRING_SQL",
            "com/imstargg/infrastructure/db/core/brawlstars/collection/repository/CollectionBattleTeamPlayerJdbcRepository.kt",
            "",
        ),
        // §8.4: 문자열 SQL 을 쓰는 파일
        Violation("STRING_SQL", "com/imstargg/infrastructure/db/core/lock/PostgresAdvisoryLockTemplate.kt", ""),
    )
