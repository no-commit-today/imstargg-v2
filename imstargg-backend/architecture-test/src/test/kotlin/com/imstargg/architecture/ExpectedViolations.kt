package com.imstargg.architecture

const val EXAMPLE_BASE_PACKAGE = "com.imstargg.archexample"

private fun violation(
    rule: String,
    file: String,
    target: String,
) = Violation(rule = rule, source = "com/imstargg/archexample/$file", target = "$EXAMPLE_BASE_PACKAGE.$target")

val EXPECTED_EXAMPLE_VIOLATIONS: List<Violation> =
    listOf(
        violation(rule = "DIRECTION", file = "api/brawlstars/implement/ExBackward.kt", target = "api.statistics.domain.ExTier"),
        violation(
            rule = "NON_PUBLIC",
            file = "api/operation/implement/ExOperationPeek.kt",
            target = "api.brawlstars.implement.ExBrawlerRepository",
        ),
        violation(
            rule = "NON_PUBLIC",
            file = "api/operation/implement/ExOperationPeek.kt",
            target = "api.brawlstars.implement.ExBrawlerCache",
        ),
        violation(
            rule = "NON_PUBLIC",
            file = "api/operation/controller/ExOperationController.kt",
            target = "api.brawlstars.controller.v1.request.ExBrawlerRequest",
        ),
        violation(
            rule = "SERVICE_SYNC_CALL",
            file = "api/operation/implement/ExOperationReader.kt",
            target = "api.brawlstars.application.ExBrawlerService",
        ),
        violation(
            rule = "SERVICE_CALLER",
            file = "api/renewal/controller/ExRenewalController.kt",
            target = "api.brawlstars.application.ExBrawlerService",
        ),
        violation(
            rule = "RESPONSE_USER",
            file = "api/renewal/application/ExRenewalService.kt",
            target = "api.statistics.controller.response.ExStatisticsResponse",
        ),
        violation(
            rule = "NON_PUBLIC",
            file = "api/operation/application/ExOperationService.kt",
            target = "api.brawlstars.implement.ExBrawlerCache",
        ),
        violation(
            rule = "DIRECTION",
            file = "api/brawlstars/implement/ExBackwardCaller.kt",
            target = "api.statistics.application.ExStatisticsService",
        ),
        violation(
            rule = "SERVICE_SYNC_CALL",
            file = "api/operation/controller/ExOperationController.kt",
            target = "api.brawlstars.application.ExBrawlerService",
        ),
        violation(
            rule = "NON_PUBLIC",
            file = "api/operation/implement/ExOperationRootUser.kt",
            target = "api.brawlstars.ExBrawlerRoot",
        ),
        violation(
            rule = "NON_PUBLIC",
            file = "api/operation/implement/ExOperationNestedUser.kt",
            target = "api.brawlstars.implement.ExBrawlerHolder.Inner",
        ),
    )

val EXPECTED_SOURCE_RULE_VIOLATIONS: List<Violation> =
    listOf(
        violation(rule = "APP_NEXT_SEGMENT", file = "batch/misc/ExBatchMisc.kt", target = "batch.misc"),
        violation(rule = "APP_NEXT_SEGMENT", file = "batch/ExBatchRoot.kt", target = "batch"),
        violation(rule = "DOMAIN_NEXT_SEGMENT", file = "api/brawlstars/ExBrawlerRoot.kt", target = "api.brawlstars"),
        violation(rule = "SUPPORT_TO_DOMAIN", file = "api/support/ExSupportPeek.kt", target = "api.brawlstars.domain.ExBrawler"),
        violation(rule = "TO_CONFIG", file = "api/support/ExSupportPeek.kt", target = "api.config.ExConfig"),
        violation(rule = "TO_CONFIG", file = "api/brawlstars/implement/ExConfigUser.kt", target = "api.config.ExConfig"),
        violation(
            rule = "DOMAIN_PURITY",
            file = "api/statistics/domain/ExImpureTier.kt",
            target = "infrastructure.db.core.brawlstars.ExBrawlerEntity",
        ),
        violation(rule = "DOMAIN_PURITY", file = "api/statistics/domain/ExImpureTier.kt", target = "api.support.ExPage"),
        violation(
            rule = "JPA_LAYER",
            file = "api/brawlstars/application/ExBrawlerEntityPeekService.kt",
            target = "infrastructure.db.core.brawlstars.ExBrawlerEntity",
        ),
        Violation(
            rule = "JPA_LAYER",
            source = "com/imstargg/archexample/api/config/ExJpaConfig.kt",
            target = "jakarta.persistence.EntityManager",
        ),
        violation(
            rule = "JPA_LAYER",
            file = "worker/brawlstars/application/ExWorkerCacheService.kt",
            target = "infrastructure.redis.core.brawlstars.ExBrawlerCacheRepository",
        ),
        violation(rule = "OFFICIAL_API", file = "api/operation/implement/ExGameReader.kt", target = "client.brawlstars.ExBrawlStarsClient"),
        violation(
            rule = "OFFICIAL_API",
            file = "worker/brawlstars/application/ExWorkerRefreshService.kt",
            target = "client.brawlstars.ExBrawlStarsClient",
        ),
        violation(
            rule = "OFFICIAL_API",
            file = "batch/operation/implement/ExDetectTask.kt",
            target = "client.brawlstars.ExBrawlStarsClient",
        ),
        violation(
            rule = "DATA_OWNER",
            file = "api/operation/implement/ExStatsPeek.kt",
            target = "infrastructure.db.core.statistics.ExStatsEntity",
        ),
        violation(
            rule = "DATA_OWNER",
            file = "api/renewal/implement/ExRenewalStatsPeek.kt",
            target = "infrastructure.db.core.statistics.ExStatsEntity",
        ),
        violation(
            rule = "IMPLEMENT_TO_OWN_SERVICE",
            file = "api/statistics/implement/ExStatsServiceUser.kt",
            target = "api.statistics.application.ExStatisticsService",
        ),
        violation(
            rule = "ENTRY_TO_IMPLEMENT",
            file = "api/statistics/controller/ExStatsAdminController.kt",
            target = "api.statistics.implement.ExStatsQuery",
        ),
        violation(
            rule = "ENTRY_TO_IMPLEMENT",
            file = "worker/brawlstars/schedule/ExReloadScheduler.kt",
            target = "worker.brawlstars.implement.ExWorkerApiCaller",
        ),
        violation(
            rule = "TO_ENTRY_LAYER",
            file = "batch/statistics/implement/ExStatsWriter.kt",
            target = "batch.statistics.job.ExStatsJobConfig",
        ),
        violation(
            rule = "TO_ENTRY_LAYER",
            file = "api/brawlstars/application/ExBrawlerResponseService.kt",
            target = "api.brawlstars.controller.v1.response.ExBrawlerResponse",
        ),
        violation(
            rule = "SERVICE_TO_SERVICE",
            file = "api/statistics/application/ExStatsSummaryService.kt",
            target = "api.statistics.application.ExStatisticsService",
        ),
        violation(
            rule = "APPLICATION_NOT_SERVICE",
            file = "api/brawlstars/application/ExBrawlerSummary.kt",
            target = "api.brawlstars.application.ExBrawlerSummary",
        ),
        Violation(
            rule = "SLF4J_LOGGER",
            source = "com/imstargg/archexample/batch/operation/implement/ExDetectLogger.kt",
            target = "org.slf4j.LoggerFactory",
        ),
    )
