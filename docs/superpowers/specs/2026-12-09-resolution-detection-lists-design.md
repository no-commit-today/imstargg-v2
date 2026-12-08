# 해소 5번: 배치 감지 묶음 (2026-12-09)

도메인 중심 구조 설계([2026-11-13-domain-centric-structure-design.md](2026-11-13-domain-centric-structure-design.md)) §9.2 의 다섯째 항목이다. brawlstars 가 공식 API 의 브롤러·모드 목록을 받아 저장하고, operation 의 감지는 그것을 읽는다. 사용자는 2026-12-09 에 해소 전체와 필요한 마이그레이션(live-admin)까지 마무리하라고 했고, 아래 판정은 조정자가 내렸다.

## 범위

- 고정 목록에서 지운다: §7-4(소스 규칙 OFFICIAL_API 4줄: 감지 태스크 둘이 공식 API 클라이언트·응답 타입을 import), §7-10(도메인 사이 NON_PUBLIC 2줄: 감지 잡 구성 둘이 brawlstars `job` 의 `BrawlStarsApiTasklet` 을 쓴다).
- 하지 않는 것: 감지 규칙(무엇을 신규·삭제·변경으로 보는지)과 알림 제목, 기존 잡 이름(`brawlerSyncJob`, `battleEventModeSyncJob`)과 그 CronJob 은 그대로다.

## 설계

### 저장 (db-core, brawlstars 의 것)
- 표 셋. 공식 API 가 준 마지막 목록을 그대로 둔다(덮어쓰기). 이름은 기존 `brawlstars_api_spec` 과 같은 머리(용어 사전의 '게임'은 한 판을 뜻해 쓰지 않는다).
  - `brawlstars_api_brawler`: `brawlstars_api_brawler_id`(identity PK), `brawlstars_id`(유니크), `name`, `collected_at`, `created_at`, `updated_at`.
  - `brawlstars_api_brawler_item`: `brawlstars_api_brawler_item_id`(PK), `brawler_brawlstars_id`, `type`(STAR_POWER·GADGET·HYPER_CHARGE·GEAR), `brawlstars_id`, `name`, `collected_at`, `created_at`, `updated_at`. 유니크 `(brawler_brawlstars_id, type, brawlstars_id)`(기어 id 는 여러 브롤러가 함께 쓴다).
  - `brawlstars_api_event_mode`: `brawlstars_api_event_mode_id`(PK), `brawlstars_id`(유니크), `name`(null 가능), `collected_at`, `created_at`, `updated_at`.
- 엔티티는 `BaseTimeEntity`, PK 는 IDENTITY, 관례대로(엔티티 패키지는 브롤러 쪽 `brawlstars.brawler`, 모드 쪽 `brawlstars.event`). 아이템 유형 enum 은 db-core 에 둔다.
- 마이그레이션 `db-core/src/main/resources/db/migration/V261209__create_brawlstars_api_lists.sql`(머리 주석: 적용 시점·영향·롤백·멱등, `create table if not exists`, 인덱스·유니크 이름 관례). `schema.sql` 스냅샷에도 더한다. 운영 적용은 조정자가 live-admin 으로 배포 전에 한다(새 표라 옛 코드에 영향 없음).

### 수집 (core-batch brawlstars)
- 잡 `brawlStarsApiListSyncJob`(brawlstars `job`): 스텝 둘(브롤러 목록, 모드 목록), 각각 `BrawlStarsApiTasklet` 으로 감싸 점검(503)이면 그 스텝을 넘긴다.
- 태스크(brawlstars `implement/task`): 공식 API 를 트랜잭션 밖에서 부르고, 받은 목록이 비어 있지 않을 때만 짧은 트랜잭션 하나로 그 표를 통째로 바꾼다(지우고 넣기, `JpaBatchTransactionRunner`, 로테이션 동기화와 같은 이유). 빈 목록이면 바꾸지 않고 경고 로그를 남긴다.
- CronJob `brawlstars-api-list-sync`: `30 22 * * *` UTC(07:30 KST). 감지(모드 08:00, 브롤러 09:30 KST)보다 앞이다. `imstargg-deploy/apps/prod/core-batch/values.yaml` 의 기존 항목 모양을 따른다.

### 감지 (core-batch operation)
- `BrawlerSyncTask`·`BattleEventModeSyncTask` 는 클라이언트 대신 저장된 목록을 db-core Repository 로 읽는다(operation → brawlstars '데이터 읽기'). 감지 규칙과 알림 제목은 그대로다.
- 저장된 목록이 비어 있으면(첫 수집 전) 감지하지 않고 경고 로그만 남긴다. 그래야 등록된 브롤러가 모두 '삭제'로 알려지지 않는다(스펙 §9.2 의 첫 수집 조건).
- 감지 잡 구성 둘은 `BrawlStarsApiTasklet` 대신 그냥 태스크릿을 쓴다(공식 API 를 부르지 않으니 점검 처리가 없다). 잡 이름·스텝 이름은 그대로다.

## 판정

1. **덮어쓰는 표로 둔다(스냅샷을 쌓지 않는다).** 감지가 쓰는 것은 마지막 목록뿐이고, 받은 응답 하나를 한 트랜잭션으로 통째로 바꾸므로 덜 모인 목록이 생기지 않는다. 비용: 지난 목록의 이력이 남지 않는다.
2. **빈 응답은 저장하지 않고, 빈 저장 목록이면 감지하지 않는다.** 첫 수집 전이나 API 가 빈 목록을 준 날에 '모두 삭제' 알림이 나가지 않는다. 대신 저장된 목록이 비어 감지를 건너뛸 때는 운영자에게 경고 알림을 하나 보낸다(수집 잡을 확인하라는 내용). 비용: 첫 수집 전에는 감지가 쉰다(배포 다음 날 07:30 수집부터 돈다).
3. **오래된 목록을 따로 막지 않는다.** 저장된 목록이 오래돼도 덜 모인 것은 아니라 그날의 신규를 늦게 알 뿐이다. 다만 수집이 멈춘 동안 다른 경로로 등록된 것이 저장된 목록에 나타나기 전이면 삭제로 알릴 수 있다. 비용: 수집 잡이 며칠 실패하면 신규 감지가 그만큼 늦다(잡 실패 알림이 따로 있다).
4. **'새로운 브롤러 발견' 알림 본문**은 지금 공식 API 응답의 JSON 이다. 저장된 값(id, name, 아이템 유형별 id·name 목록)으로 같은 모양의 JSON 을 만든다. 모드 알림 본문도 `id`·`name` 줄로 유지한다. 비용: 본문의 필드 순서나 기어 `level` 처럼 감지가 쓰지 않던 값이 빠진다.
5. **버전**: core-batch 는 새 잡·표가 생기므로 minor 로 올린다(1.4.3-SNAPSHOT → 1.5.0-SNAPSHOT).

## 고려한 길

| 길 | 판단 |
|---|---|
| 감지가 brawlstars 의 Service 를 불러 공식 API 목록을 받는다 | 버림. 배치에 없는 Service 계층이 생기고 관계 표에 동기 호출이 는다(스펙 §13) |
| 수집마다 스냅샷을 쌓는다(로테이션처럼) | 버림. 감지에는 마지막 목록만 필요하고 줄 수만 는다 |
| 하나의 JSON 칸에 목록을 통째로 둔다 | 버림. 다른 표들과 모양이 달라지고 읽는 쪽이 매번 풀어야 한다 |

## 배포 순서
1. 마이그레이션을 live-admin 으로 적용한다(배포 전, 새 표만 만든다).
2. core-batch 와 배포 값(CronJob)을 함께 낸다. 감지는 첫 수집 전까지 쉰다.
3. 다음 07:30 KST 수집 뒤 08:00·09:30 감지가 저장된 목록으로 도는지 VictoriaLogs 로 본다.

## 확인
- 고정 목록: 도메인 사이 −2, 소스 규칙 −4.
- 테스트: 수집 태스크(통째로 바꿈, 빈 응답은 그대로 둠), 감지 태스크(저장된 목록으로 기존 다섯 경우 + 빈 목록이면 알림 없음), 모드 감지(신규 알림, 빈 목록이면 알림 없음), 감지 잡 구성이 태스크릿을 바꾼 뒤에도 잡이 끝나는지.
