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
