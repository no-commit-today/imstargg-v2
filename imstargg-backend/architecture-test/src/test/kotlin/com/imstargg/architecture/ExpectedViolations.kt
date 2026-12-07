package com.imstargg.architecture

const val EXAMPLE_BASE_PACKAGE = "com.imstargg.archexample"

private fun violation(
    rule: String,
    file: String,
    target: String,
) = Violation(rule, "com/imstargg/archexample/$file", "$EXAMPLE_BASE_PACKAGE.$target")

/** 예제 코드가 일으키는 위반 열두 건. 앞의 열 건은 계획의 표 순서다. */
val EXPECTED_EXAMPLE_VIOLATIONS: List<Violation> =
    listOf(
        violation("DIRECTION", "api/brawlstars/implement/ExBackward.kt", "api.statistics.domain.ExTier"),
        violation(
            "NON_PUBLIC",
            "api/operation/implement/ExOperationPeek.kt",
            "api.brawlstars.implement.ExBrawlerRepository",
        ),
        violation(
            "NON_PUBLIC",
            "api/operation/implement/ExOperationPeek.kt",
            "api.brawlstars.implement.ExBrawlerCache",
        ),
        violation(
            "NON_PUBLIC",
            "api/operation/controller/ExOperationController.kt",
            "api.brawlstars.controller.v1.request.ExBrawlerRequest",
        ),
        violation(
            "SERVICE_SYNC_CALL",
            "api/operation/implement/ExOperationReader.kt",
            "api.brawlstars.application.ExBrawlerService",
        ),
        violation(
            "SERVICE_CALLER",
            "api/renewal/controller/ExRenewalController.kt",
            "api.brawlstars.application.ExBrawlerService",
        ),
        violation(
            "RESPONSE_USER",
            "api/renewal/application/ExRenewalService.kt",
            "api.statistics.controller.response.ExStatisticsResponse",
        ),
        violation(
            "NON_PUBLIC",
            "api/operation/application/ExOperationService.kt",
            "api.brawlstars.implement.ExBrawlerCache",
        ),
        violation(
            "DIRECTION",
            "api/brawlstars/implement/ExBackwardCaller.kt",
            "api.statistics.application.ExStatisticsService",
        ),
        violation(
            "SERVICE_SYNC_CALL",
            "api/operation/controller/ExOperationController.kt",
            "api.brawlstars.application.ExBrawlerService",
        ),
        violation(
            "NON_PUBLIC",
            "api/operation/implement/ExOperationRootUser.kt",
            "api.brawlstars.ExBrawlerRoot",
        ),
        violation(
            "NON_PUBLIC",
            "api/operation/implement/ExOperationNestedUser.kt",
            "api.brawlstars.implement.ExBrawlerHolder.Inner",
        ),
    )

/** 예제 코드가 import 자리 검사에 일으키는 위반 스물두 건. 표 순서(규칙의 선언 차례)다. */
val EXPECTED_SOURCE_RULE_VIOLATIONS: List<Violation> =
    listOf(
        violation("APP_NEXT_SEGMENT", "batch/misc/ExBatchMisc.kt", "batch.misc"),
        violation("APP_NEXT_SEGMENT", "batch/ExBatchRoot.kt", "batch"),
        violation("DOMAIN_NEXT_SEGMENT", "api/brawlstars/ExBrawlerRoot.kt", "api.brawlstars"),
        violation("SUPPORT_TO_DOMAIN", "api/support/ExSupportPeek.kt", "api.brawlstars.domain.ExBrawler"),
        violation("TO_CONFIG", "api/support/ExSupportPeek.kt", "api.config.ExConfig"),
        violation("TO_CONFIG", "api/brawlstars/implement/ExConfigUser.kt", "api.config.ExConfig"),
        violation("DOMAIN_PURITY", "api/statistics/domain/ExImpureTier.kt", "infrastructure.db.core.brawlstars.ExBrawlerEntity"),
        violation("DOMAIN_PURITY", "api/statistics/domain/ExImpureTier.kt", "api.support.ExPage"),
        violation("JPA_LAYER", "api/brawlstars/application/ExBrawlerEntityPeek.kt", "infrastructure.db.core.brawlstars.ExBrawlerEntity"),
        Violation("JPA_LAYER", "com/imstargg/archexample/api/config/ExJpaConfig.kt", "jakarta.persistence.EntityManager"),
        violation(
            "JPA_LAYER",
            "worker/brawlstars/application/ExWorkerCacheUser.kt",
            "infrastructure.redis.core.brawlstars.ExBrawlerCacheRepository",
        ),
        violation("OFFICIAL_API", "api/operation/implement/ExGameReader.kt", "client.brawlstars.ExBrawlStarsClient"),
        violation("OFFICIAL_API", "worker/brawlstars/application/ExWorkerRefreshService.kt", "client.brawlstars.ExBrawlStarsClient"),
        violation("OFFICIAL_API", "batch/operation/implement/ExDetectTask.kt", "client.brawlstars.ExBrawlStarsClient"),
        violation("DATA_OWNER", "api/operation/implement/ExStatsPeek.kt", "infrastructure.db.core.statistics.ExStatsEntity"),
        violation("DATA_OWNER", "api/renewal/implement/ExRenewalStatsPeek.kt", "infrastructure.db.core.statistics.ExStatsEntity"),
        violation(
            "IMPLEMENT_TO_OWN_SERVICE",
            "api/statistics/implement/ExStatsServiceUser.kt",
            "api.statistics.application.ExStatisticsService",
        ),
        violation("ENTRY_TO_IMPLEMENT", "api/statistics/controller/ExStatsAdminController.kt", "api.statistics.implement.ExStatsQuery"),
        violation("ENTRY_TO_IMPLEMENT", "worker/brawlstars/schedule/ExReloadScheduler.kt", "worker.brawlstars.implement.ExWorkerApiCaller"),
        violation("TO_ENTRY_LAYER", "batch/statistics/implement/ExStatsWriter.kt", "batch.statistics.job.ExStatsJobConfig"),
        violation(
            "TO_ENTRY_LAYER",
            "api/brawlstars/application/ExBrawlerResponseMaker.kt",
            "api.brawlstars.controller.v1.response.ExBrawlerResponse",
        ),
        violation(
            "SERVICE_TO_SERVICE",
            "api/statistics/application/ExStatsSummaryService.kt",
            "api.statistics.application.ExStatisticsService",
        ),
    )
