package com.imstargg.architecture

/** 도메인 사이의 위반(스펙 §7). 줄마다 이유를 주석으로 단다. */
val PINNED_CROSS_DOMAIN: Set<Violation> =
    setOf(
        // §7-2: 워커의 갱신 실행 Service 가 brawlstars 의 점검 확인·점검 등록·반영·삭제 표시 컴포넌트를 부른다
        Violation(
            "NON_PUBLIC",
            "com/imstargg/worker/renewal/application/club/ClubRenewalService.kt",
            "com.imstargg.worker.brawlstars.implement.club.ClubDeactivator",
        ),
        // §7-2: 워커의 갱신 실행 Service 가 brawlstars 의 점검 확인·점검 등록·반영·삭제 표시 컴포넌트를 부른다
        Violation(
            "NON_PUBLIC",
            "com/imstargg/worker/renewal/application/club/ClubRenewalService.kt",
            "com.imstargg.worker.brawlstars.implement.club.ClubUpdater",
        ),
        // §7-2: 워커의 갱신 실행 Service 가 brawlstars 의 점검 확인·점검 등록·반영·삭제 표시 컴포넌트를 부른다
        Violation(
            "NON_PUBLIC",
            "com/imstargg/worker/renewal/application/club/ClubRenewalService.kt",
            "com.imstargg.worker.brawlstars.implement.maintenance.BrawlStarsApiMaintenanceAutoRegistrar",
        ),
        // §7-2: 워커의 갱신 실행 Service 가 brawlstars 의 점검 확인·점검 등록·반영·삭제 표시 컴포넌트를 부른다
        Violation(
            "NON_PUBLIC",
            "com/imstargg/worker/renewal/application/club/ClubRenewalService.kt",
            "com.imstargg.worker.brawlstars.implement.maintenance.BrawlStarsApiMaintenanceChecker",
        ),
        // §7-7: 워커의 플레이어 갱신 실행 Service 가 brawlstars 의 전투 생성 코드를 만든다
        Violation(
            "NON_PUBLIC",
            "com/imstargg/worker/renewal/application/player/PlayerRenewalService.kt",
            "com.imstargg.worker.brawlstars.implement.BattleBuilder",
        ),
        // §7-5: 워커의 플레이어 갱신 실행 Service 가 brawlstars 의 수집 컴포넌트를 부른다
        Violation(
            "NON_PUBLIC",
            "com/imstargg/worker/renewal/application/player/PlayerRenewalService.kt",
            "com.imstargg.worker.brawlstars.implement.collection.CollectionBattleAggregator",
        ),
        // §7-2: 워커의 갱신 실행 Service 가 brawlstars 의 점검 확인·점검 등록·반영·삭제 표시 컴포넌트를 부른다
        Violation(
            "NON_PUBLIC",
            "com/imstargg/worker/renewal/application/player/PlayerRenewalService.kt",
            "com.imstargg.worker.brawlstars.implement.maintenance.BrawlStarsApiMaintenanceAutoRegistrar",
        ),
        // §7-2: 워커의 갱신 실행 Service 가 brawlstars 의 점검 확인·점검 등록·반영·삭제 표시 컴포넌트를 부른다
        Violation(
            "NON_PUBLIC",
            "com/imstargg/worker/renewal/application/player/PlayerRenewalService.kt",
            "com.imstargg.worker.brawlstars.implement.maintenance.BrawlStarsApiMaintenanceChecker",
        ),
        // §7-2: 워커의 갱신 실행 Service 가 brawlstars 의 점검 확인·점검 등록·반영·삭제 표시 컴포넌트를 부른다
        Violation(
            "NON_PUBLIC",
            "com/imstargg/worker/renewal/application/player/PlayerRenewalService.kt",
            "com.imstargg.worker.brawlstars.implement.player.PlayerDeactivator",
        ),
        // §7-2: 워커의 갱신 실행 Service 가 brawlstars 의 점검 확인·점검 등록·반영·삭제 표시 컴포넌트를 부른다
        Violation(
            "NON_PUBLIC",
            "com/imstargg/worker/renewal/application/player/PlayerRenewalService.kt",
            "com.imstargg.worker.brawlstars.implement.player.PlayerUpdater",
        ),
        // §7-15: 배치의 수집 대상 플레이어 잡(brawlstars)이 statistics 의 전투 조립기와 전투 모델을 쓴다
        Violation(
            "DIRECTION",
            "com/imstargg/batch/brawlstars/implement/collection/CollectionPlayerSyncJobItemWriter.kt",
            "com.imstargg.batch.statistics.domain.StatsBattle",
        ),
        // §7-15: 배치의 수집 대상 플레이어 잡(brawlstars)이 statistics 의 전투 조립기와 전투 모델을 쓴다
        Violation(
            "DIRECTION",
            "com/imstargg/batch/brawlstars/implement/collection/CollectionPlayerSyncJobItemWriter.kt",
            "com.imstargg.batch.statistics.domain.StatsBattleTeamPlayer",
        ),
        // §7-15: 배치의 수집 대상 플레이어 잡(brawlstars)이 statistics 의 전투 조립기와 전투 모델을 쓴다
        Violation(
            "DIRECTION",
            "com/imstargg/batch/brawlstars/job/collection/CollectionPlayerSyncJobConfig.kt",
            "com.imstargg.batch.statistics.domain.StatsRankBattle",
        ),
        // §7-15: 배치의 수집 대상 플레이어 잡(brawlstars)이 statistics 의 전투 조립기와 전투 모델을 쓴다
        Violation(
            "DIRECTION",
            "com/imstargg/batch/brawlstars/job/collection/CollectionPlayerSyncJobConfig.kt",
            "com.imstargg.batch.statistics.domain.StatsResultBattle",
        ),
        // §7-15: 배치의 수집 대상 플레이어 잡(brawlstars)이 statistics 의 전투 조립기와 전투 모델을 쓴다
        Violation(
            "DIRECTION",
            "com/imstargg/batch/brawlstars/job/collection/CollectionPlayerSyncJobConfig.kt",
            "com.imstargg.batch.statistics.implement.StatsBattleAssembler",
        ),
        // §7-10: 배치의 operation 잡 구성 2개가 brawlstars 의 `job` 에 있는 공식 API 태스크릿을 만든다
        Violation(
            "NON_PUBLIC",
            "com/imstargg/batch/operation/job/BattleEventModeSyncJobConfig.kt",
            "com.imstargg.batch.brawlstars.job.BrawlStarsApiTasklet",
        ),
        // §7-10: 배치의 operation 잡 구성 2개가 brawlstars 의 `job` 에 있는 공식 API 태스크릿을 만든다
        Violation(
            "NON_PUBLIC",
            "com/imstargg/batch/operation/job/BrawlerSyncJobConfig.kt",
            "com.imstargg.batch.brawlstars.job.BrawlStarsApiTasklet",
        ),
        // §7-1: core-api 의 갱신 Service 가 brawlstars 의 Repository 3개를 주입받는다
        Violation(
            "NON_PUBLIC",
            "com/imstargg/api/renewal/application/RenewalService.kt",
            "com.imstargg.api.brawlstars.implement.BrawlStarsApiMaintenanceRepository",
        ),
        // §7-1: core-api 의 갱신 Service 가 brawlstars 의 Repository 3개를 주입받는다
        Violation(
            "NON_PUBLIC",
            "com/imstargg/api/renewal/application/RenewalService.kt",
            "com.imstargg.api.brawlstars.implement.ClubRepository",
        ),
        // §7-1: core-api 의 갱신 Service 가 brawlstars 의 Repository 3개를 주입받는다
        Violation(
            "NON_PUBLIC",
            "com/imstargg/api/renewal/application/RenewalService.kt",
            "com.imstargg.api.brawlstars.implement.PlayerRepository",
        ),
    )

/** 소스 규칙 위반(스펙 §7). */
val PINNED_SOURCE_RULES: Set<Violation> =
    setOf(
        // §7-6: 워커의 플레이어 반영 컴포넌트가 statistics 의 캐시를 지운다
        Violation(
            "DATA_OWNER",
            "com/imstargg/worker/brawlstars/implement/player/PlayerUpdater.kt",
            "com.imstargg.infrastructure.redis.core.statistics.player.PlayerBrawlerStatsCacheStore",
        ),
        // §7-9: 워커의 스케줄러(수집 유형 다시 읽기)가 implement 를 부른다
        Violation(
            "ENTRY_TO_IMPLEMENT",
            "com/imstargg/worker/brawlstars/schedule/collection/CollectionEventModeReloadScheduler.kt",
            "com.imstargg.worker.brawlstars.implement.collection.CollectionEventModeSnapshot",
        ),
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
        // §7-3: 워커의 갱신 실행 Service 가 공식 API 를 직접 부른다
        Violation(
            "OFFICIAL_API",
            "com/imstargg/worker/renewal/application/club/ClubRenewalService.kt",
            "com.imstargg.client.brawlstars.BrawlStarsClient",
        ),
        // §7-3: 워커의 갱신 실행 Service 가 공식 API 를 직접 부른다
        Violation(
            "OFFICIAL_API",
            "com/imstargg/worker/renewal/application/player/PlayerRenewalService.kt",
            "com.imstargg.client.brawlstars.BrawlStarsClient",
        ),
        // §7-3: 워커의 갱신 실행 Service 가 공식 API 를 직접 부른다
        Violation(
            "OFFICIAL_API",
            "com/imstargg/worker/renewal/application/player/PlayerRenewalService.kt",
            "com.imstargg.client.brawlstars.response.BattleResponse",
        ),
        // §7-12: 관리자의 이미지 컨트롤러가 이미지 대상을 읽는 컴포넌트의 상수를 읽는다
        Violation(
            "ENTRY_TO_IMPLEMENT",
            "com/imstargg/admin/brawlstars/controller/ImageController.kt",
            "com.imstargg.admin.brawlstars.implement.ImageTargetReader",
        ),
        // §7-13: 관리자의 Service 가 응답·요청 타입을 import 한다
        Violation(
            "TO_ENTRY_LAYER",
            "com/imstargg/admin/brawlstars/application/AdminBrawlStarsApiSpecService.kt",
            "com.imstargg.admin.brawlstars.controller.response.BrawlStarsApiSpecDetailResponse",
        ),
        // §7-13: 관리자의 Service 가 응답·요청 타입을 import 한다
        Violation(
            "TO_ENTRY_LAYER",
            "com/imstargg/admin/brawlstars/application/AdminBrawlStarsApiSpecService.kt",
            "com.imstargg.admin.brawlstars.controller.response.BrawlStarsApiSpecListItemResponse",
        ),
        // §7-13: 관리자의 Service 가 응답·요청 타입을 import 한다
        Violation(
            "TO_ENTRY_LAYER",
            "com/imstargg/admin/brawlstars/application/AdminBrawlStarsNewsArticleService.kt",
            "com.imstargg.admin.brawlstars.controller.response.BrawlStarsNewsArticleDetailResponse",
        ),
        // §7-13: 관리자의 Service 가 응답·요청 타입을 import 한다
        Violation(
            "TO_ENTRY_LAYER",
            "com/imstargg/admin/brawlstars/application/AdminBrawlStarsNewsArticleService.kt",
            "com.imstargg.admin.brawlstars.controller.response.BrawlStarsNewsArticleListItemResponse",
        ),
        // §7-13: 관리자의 Service 가 응답·요청 타입을 import 한다
        Violation(
            "TO_ENTRY_LAYER",
            "com/imstargg/admin/brawlstars/application/AdminBrawlStarsNewsArticleService.kt",
            "com.imstargg.admin.brawlstars.controller.response.BrawlStarsNewsArticleVersionResponse",
        ),
        // §7-13: 관리자의 Service 가 응답·요청 타입을 import 한다
        Violation(
            "TO_ENTRY_LAYER",
            "com/imstargg/admin/brawlstars/application/AdminBrawlStarsPatchService.kt",
            "com.imstargg.admin.brawlstars.controller.response.BrawlStarsPatchListResponse",
        ),
        // §7-13: 관리자의 Service 가 응답·요청 타입을 import 한다
        Violation(
            "TO_ENTRY_LAYER",
            "com/imstargg/admin/brawlstars/application/AdminBrawlStarsPatchService.kt",
            "com.imstargg.admin.brawlstars.controller.response.BrawlStarsPatchResponse",
        ),
        // §7-13: 관리자의 Service 가 응답·요청 타입을 import 한다
        Violation(
            "TO_ENTRY_LAYER",
            "com/imstargg/admin/brawlstars/application/BattleEventService.kt",
            "com.imstargg.admin.brawlstars.controller.request.BattleEventCreateRequest",
        ),
        // §7-13: 관리자의 Service 가 응답·요청 타입을 import 한다
        Violation(
            "TO_ENTRY_LAYER",
            "com/imstargg/admin/brawlstars/application/BattleEventService.kt",
            "com.imstargg.admin.brawlstars.controller.request.BattleEventModeCreateRequest",
        ),
        // §7-13: 관리자의 Service 가 응답·요청 타입을 import 한다
        Violation(
            "TO_ENTRY_LAYER",
            "com/imstargg/admin/brawlstars/application/BattleEventService.kt",
            "com.imstargg.admin.brawlstars.controller.response.BattleEventModeResponse",
        ),
        // §7-13: 관리자의 Service 가 응답·요청 타입을 import 한다
        Violation(
            "TO_ENTRY_LAYER",
            "com/imstargg/admin/brawlstars/application/BattleEventService.kt",
            "com.imstargg.admin.brawlstars.controller.response.BattleEventResponse",
        ),
        // §7-13: 관리자의 Service 가 응답·요청 타입을 import 한다
        Violation(
            "TO_ENTRY_LAYER",
            "com/imstargg/admin/brawlstars/application/BrawlStarsApiMaintenanceService.kt",
            "com.imstargg.admin.brawlstars.controller.request.MaintenanceRegisterRequest",
        ),
        // §7-13: 관리자의 Service 가 응답·요청 타입을 import 한다
        Violation(
            "TO_ENTRY_LAYER",
            "com/imstargg/admin/brawlstars/application/BrawlStarsApiMaintenanceService.kt",
            "com.imstargg.admin.brawlstars.controller.response.MaintenanceResponse",
        ),
        // §7-13: 관리자의 Service 가 응답·요청 타입을 import 한다
        Violation(
            "TO_ENTRY_LAYER",
            "com/imstargg/admin/brawlstars/application/BrawlerInfoService.kt",
            "com.imstargg.admin.brawlstars.controller.response.BrawlerInfoSummaryResponse",
        ),
        // §7-13: 관리자의 Service 가 응답·요청 타입을 import 한다
        Violation(
            "TO_ENTRY_LAYER",
            "com/imstargg/admin/brawlstars/application/BrawlerService.kt",
            "com.imstargg.admin.brawlstars.controller.request.BrawlerCreateRequest",
        ),
        // §7-13: 관리자의 Service 가 응답·요청 타입을 import 한다
        Violation(
            "TO_ENTRY_LAYER",
            "com/imstargg/admin/brawlstars/application/BrawlerService.kt",
            "com.imstargg.admin.brawlstars.controller.request.BrawlerSubItemCreateRequest",
        ),
        // §7-13: 관리자의 Service 가 응답·요청 타입을 import 한다
        Violation(
            "TO_ENTRY_LAYER",
            "com/imstargg/admin/brawlstars/application/BrawlerService.kt",
            "com.imstargg.admin.brawlstars.controller.request.BuffyCreateRequest",
        ),
        // §7-13: 관리자의 Service 가 응답·요청 타입을 import 한다
        Violation(
            "TO_ENTRY_LAYER",
            "com/imstargg/admin/brawlstars/application/BrawlerService.kt",
            "com.imstargg.admin.brawlstars.controller.response.BrawlerDetailResponse",
        ),
        // §7-13: 관리자의 Service 가 응답·요청 타입을 import 한다
        Violation(
            "TO_ENTRY_LAYER",
            "com/imstargg/admin/brawlstars/application/BrawlerService.kt",
            "com.imstargg.admin.brawlstars.controller.response.BrawlerResponse",
        ),
        // §7-13: 관리자의 Service 가 응답·요청 타입을 import 한다
        Violation(
            "TO_ENTRY_LAYER",
            "com/imstargg/admin/brawlstars/application/BrawlerService.kt",
            "com.imstargg.admin.brawlstars.controller.response.BuffyResponse",
        ),
        // §7-13: 관리자의 Service 가 응답·요청 타입을 import 한다
        Violation(
            "TO_ENTRY_LAYER",
            "com/imstargg/admin/brawlstars/application/BrawlerService.kt",
            "com.imstargg.admin.brawlstars.controller.response.GadgetResponse",
        ),
        // §7-13: 관리자의 Service 가 응답·요청 타입을 import 한다
        Violation(
            "TO_ENTRY_LAYER",
            "com/imstargg/admin/brawlstars/application/BrawlerService.kt",
            "com.imstargg.admin.brawlstars.controller.response.GearResponse",
        ),
        // §7-13: 관리자의 Service 가 응답·요청 타입을 import 한다
        Violation(
            "TO_ENTRY_LAYER",
            "com/imstargg/admin/brawlstars/application/BrawlerService.kt",
            "com.imstargg.admin.brawlstars.controller.response.HyperChargeResponse",
        ),
        // §7-13: 관리자의 Service 가 응답·요청 타입을 import 한다
        Violation(
            "TO_ENTRY_LAYER",
            "com/imstargg/admin/brawlstars/application/BrawlerService.kt",
            "com.imstargg.admin.brawlstars.controller.response.StarPowerResponse",
        ),
        // §7-13: 관리자의 Service 가 응답·요청 타입을 import 한다
        Violation(
            "TO_ENTRY_LAYER",
            "com/imstargg/admin/brawlstars/application/DashboardService.kt",
            "com.imstargg.admin.brawlstars.controller.response.DashboardSummaryResponse",
        ),
        // §7-13: 관리자의 Service 가 응답·요청 타입을 import 한다
        Violation(
            "TO_ENTRY_LAYER",
            "com/imstargg/admin/brawlstars/application/GearService.kt",
            "com.imstargg.admin.brawlstars.controller.request.GearCreateRequest",
        ),
        // §7-13: 관리자의 Service 가 응답·요청 타입을 import 한다
        Violation(
            "TO_ENTRY_LAYER",
            "com/imstargg/admin/brawlstars/application/GearService.kt",
            "com.imstargg.admin.brawlstars.controller.response.GearResponse",
        ),
        // §7-13: 관리자의 Service 가 응답·요청 타입을 import 한다
        Violation(
            "TO_ENTRY_LAYER",
            "com/imstargg/admin/brawlstars/application/ImageService.kt",
            "com.imstargg.admin.brawlstars.controller.response.ImageResponse",
        ),
        // §7-13: 관리자의 Service 가 응답·요청 타입을 import 한다
        Violation(
            "TO_ENTRY_LAYER",
            "com/imstargg/admin/brawlstars/application/ImageService.kt",
            "com.imstargg.admin.brawlstars.controller.response.UnregisteredImagesResponse",
        ),
        // §7-4: 배치의 브롤러·모드 감지 태스크 2개(operation)가 공식 API 를 부른다
        Violation(
            "OFFICIAL_API",
            "com/imstargg/batch/operation/implement/task/BattleEventModeSyncTask.kt",
            "com.imstargg.client.brawlstars.BrawlStarsClient",
        ),
        // §7-4: 배치의 브롤러·모드 감지 태스크 2개(operation)가 공식 API 를 부른다
        Violation(
            "OFFICIAL_API",
            "com/imstargg/batch/operation/implement/task/BattleEventModeSyncTask.kt",
            "com.imstargg.client.brawlstars.response.EventTypeResponse",
        ),
        // §7-4: 배치의 브롤러·모드 감지 태스크 2개(operation)가 공식 API 를 부른다
        Violation(
            "OFFICIAL_API",
            "com/imstargg/batch/operation/implement/task/BrawlerSyncTask.kt",
            "com.imstargg.client.brawlstars.BrawlStarsClient",
        ),
        // §7-4: 배치의 브롤러·모드 감지 태스크 2개(operation)가 공식 API 를 부른다
        Violation(
            "OFFICIAL_API",
            "com/imstargg/batch/operation/implement/task/BrawlerSyncTask.kt",
            "com.imstargg.client.brawlstars.response.BrawlerResponse",
        ),
        // §7-11: 배치의 operation 태스크 3개와 Writer 1개가 잡 구성의 상수를 쓴다
        Violation(
            "TO_ENTRY_LAYER",
            "com/imstargg/batch/operation/implement/BattleEventRegistrationAlertItemWriter.kt",
            "com.imstargg.batch.operation.job.BattleEventRegistrationAlertJobConfig",
        ),
        // §7-11: 배치의 operation 태스크 3개와 Writer 1개가 잡 구성의 상수를 쓴다
        Violation(
            "TO_ENTRY_LAYER",
            "com/imstargg/batch/operation/implement/task/BattleEventRotationAlertTask.kt",
            "com.imstargg.batch.operation.job.BattleEventRotationAlertJobConfig",
        ),
        // §7-11: 배치의 operation 태스크 3개와 Writer 1개가 잡 구성의 상수를 쓴다
        Violation(
            "TO_ENTRY_LAYER",
            "com/imstargg/batch/operation/implement/task/GameVersionAlertTask.kt",
            "com.imstargg.batch.operation.job.GameVersionAlertJobConfig",
        ),
        // §7-11: 배치의 operation 태스크 3개와 Writer 1개가 잡 구성의 상수를 쓴다
        Violation(
            "TO_ENTRY_LAYER",
            "com/imstargg/batch/operation/implement/task/UnregisteredRotationEventAlertTask.kt",
            "com.imstargg.batch.operation.job.BattleEventRegistrationAlertJobConfig",
        ),
    )

/** 쓰기 위반(스펙 §7). */
val PINNED_WRITE_OWNER: Set<Violation> =
    setOf(
        // §7-6: 워커의 플레이어 반영 컴포넌트가 statistics 의 캐시를 지운다
        Violation(
            "WRITE_CACHE",
            "com/imstargg/worker/brawlstars/implement/player/PlayerUpdater.kt",
            "com.imstargg.infrastructure.redis.core.statistics.player.PlayerBrawlerStatsCacheStore#evict",
        ),
    )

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
