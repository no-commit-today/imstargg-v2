# Release Notes

각 릴리즈마다 `docs/release/{YYYY.MM.N}.md` 파일을 생성한다.

## 작성 절차

1. `_template.md` 를 새 파일명으로 복사.
2. 각 앱의 source-of-truth 위치(아래)에서 현재 버전을 확인해 채운다.
3. 변경 사항·Breaking Changes·마이그레이션 필요 사항·롤백 주의 사항을 채운다.
4. PR 로 머지한다 — 릴리즈 노트 자체가 변경 이력이 된다.

## 앱별 버전 source-of-truth

| 앱 | 위치 |
|---|---|
| core-api | `imstargg-backend/gradle.properties` `coreApiVersion` |
| core-batch | `imstargg-backend/gradle.properties` `coreBatchVersion` |
| core-worker | `imstargg-backend/gradle.properties` `coreWorkerVersion` |
| frontend | `imstargg-frontend/package.json` `version` |

## 인덱스

- [2026.12.11](2026.12.11.md) — 2026-12-14. core-api **1.9.0**, core-batch **1.7.0**, frontend **1.10.1**(core-worker 는 그대로). 경쟁전 밴률 통계: core-api 가 체크포인트를 필수 다섯 유형만 읽고(#191), 새 테이블 · 집계 잡 · 1인 통계 응답의 `banRate`(#193). 화면은 없다. **DB**: `V261214`(새 테이블만)를 core-api 배포 전에 적용한다. **배포 값**: 밴 CronJob 은 core-batch 새 이미지 반영 뒤 `main` 에 따로 커밋한다(12-24 까지). 롤백은 밴 잡이 돈 뒤면 밴 줄을 먼저 지운다
- [2026.12.10](2026.12.10.md) — 2026-12-14. core-api **1.8.1**(그 밖은 그대로). 상위 N% 조회가 새 세대를 요청 밖에서 읽고, 파드가 트래픽을 받기 전에 한 번 읽는다(#189). 마이그레이션 없음
- [2026.12.9](2026.12.9.md) — 2026-12-13. core-api **1.8.0**, frontend **1.10.0**(core-batch · core-worker 는 그대로). 플레이어 백분위 2단계: 상위 N% 조회 API 와 플레이어 쪽의 표시(#187), 시안 · 디자인 시스템 원본(#186), 낡은 E2E 기대 수정(#185), map-render 스킬의 2대2 녹아웃 · 핫존(#184, 앱 변경 없음). 마이그레이션 없음
- [2026.12.8](2026.12.8.md) — 2026-12-13. core-api **1.7.1**, core-batch **1.6.0**, core-worker **1.4.0**(프런트는 그대로). 플레이어 백분위 1단계: worker 가 수집 대상 플레이어의 스냅샷을 무작위로 받아 두고(#179), batch 의 `playerPercentileJob` 이 한 시간마다 분포를 다시 세어 낸다(#181). 화면은 없다(2단계는 따로). core-api 는 코드 변경 없음. **DB**: `V261211` → `V261211a` → `V261212`(새 테이블만)를 배포 전에 적용한다. **배포 값**: 백분위 CronJob 은 core-batch 새 이미지 반영 뒤 `main` 에 따로 커밋한다. 재집계 · 캐시 없음.
- [2026.12.7](2026.12.7.md) — 2026-12-11. frontend **1.9.0**(백엔드 셋은 그대로). 사이트맵을 한 시간마다 다시 만들고, 검색용 제목 · 설명과 JSON-LD, 통계 없는 닫힌 이벤트 noindex, 네이버 소유 확인 태그(#177). DDL · 배포 값 · 재집계 없음. 배포 뒤 네이버 · 구글에 사이트맵 제출.
- [2026.12.6](2026.12.6.md) — 2026-12-10. frontend **1.8.0**(백엔드 셋은 그대로). 이벤트 상세 머리에 '현재 진행 중' · '경쟁전 맵' 상태 칩, 티어 구간 셀렉트에 트로피 · 랭크 그림(#174), 모드 색을 core-api 의 `colorKey` 로(#172). DDL · 배포 값 · 재집계 없음. core-api 를 1.6.1 로 되돌리면 프런트도 1.7.0 으로 함께 되돌린다.
- [2026.12.5](2026.12.5.md) — 2026-12-09. core-api **1.7.0**, core-batch **1.5.1**, core-worker **1.3.4**, frontend **1.7.0**. 리팩터링 검토 55항목과 이름 결정 D1~D14(#169·#170), 공식 블로그 코드를 operation 으로(#167), 수집 하한을 수집 쪽 값으로(#168), 누른 뒤 대기 표시와 다시 받는 동안의 화면 상태(#166). 이벤트 모드 응답에 `colorKey`, 갱신 응답 `completedAt`·결과 통계 항목 `totalBattleCount` 삭제(프런트는 읽지 않음), 범위 밖 시즌 번호 400. worker 는 갱신이 EXECUTING 에 남던 결함을 고치고 로그 문구 `[플레이어 비활성화]` → `[플레이어 삭제]`. **DB**: `V261209a`(스타파워·하이퍼차지 저장 값 이름)를 core-api 의 모든 파드가 새 이미지가 된 직후에 적용한다. 통계 Redis 캐시가 한 번 빈다. core-admin 은 새 코드로 띄운다. core-api 를 되돌릴 때는 역 UPDATE 를 먼저.
- [2026.12.4](2026.12.4.md) — 2026-12-09. core-api **1.6.1**, core-batch **1.5.0**, core-worker **1.3.3**, frontend **1.6.1**. 도메인 중심 구조의 해소 단계를 마침(#162, 고정 목록이 비고 앱마다 Modulith `verify()`). core-batch 가 공식 API 의 브롤러·모드 목록을 받아 두고(새 잡·CronJob `brawlstars-api-list-sync` 07:30 KST, 표 셋 DDL 은 미리 적용) 감지는 그 표를 읽는다. worker 갱신은 통계 캐시 삭제가 실패해도 완료로 남는다. 옛 주소 넷을 308 로. 병합 즉시 core-batch 를 올린다. core-batch 를 되돌릴 때는 CronJob 항목도 뺀다.
- [2026.12.3](2026.12.3.md) — 2026-12-08. core-api **1.6.0**, core-batch **1.4.2**, core-worker **1.3.2**, frontend **1.6.0**. 프런트 전 화면 개편(#159, 옛 주소 넷은 307), 브롤러 응답의 핀 그림 주소(#158), 네 앱의 패키지를 도메인 중심 구조로 옮기고 구조 검사를 켬(#155·#156, 동작 그대로), 태그 찾는 법 안내(#153), 프런트 의존성 보안(#154·#160). DDL·배포 값·재집계 없음. 통계 Redis 캐시가 한 번 빈다. core-api 를 프런트보다 먼저(또는 병합 즉시) 올린다. worker 설정 키가 `collection-*` 로 바뀌지만 배포 값에 옛 키가 없다.
- [2026.12.2](2026.12.2.md) — 2026-12-01. core-api **1.5.1**, core-batch **1.4.1**, core-worker **1.3.1**, frontend **1.5.1**. 백엔드 JDK 베이스 이미지 Temurin 25.0.5.1(#139, api·worker 는 이것만), 재집계가 쌓는 동안 DB 연결을 쥐지 않음(#143), 랭킹에서 통계 선수를 넣던 잡과 CronJob 삭제(#148), 프런트 의존성 보안 갱신(#144·#146)과 소개 페이지 문단 축소(#147). DDL·재집계 없음. CronJob `stats-player-sync-from-ranking` 은 병합 때 ArgoCD 가 지운다. 쇼다운 규칙 때문에 12-10 0시 뒤에는 core-batch·core-worker 를 1.4.0·1.3.0 보다 앞으로 되돌리지 않는다.
- [2026.12.1](2026.12.1.md) — 2026-12-01. core-batch **1.4.0**, core-worker **1.3.0**, frontend **1.5.0**, core-api 1.5.0 그대로. 통계 구간 선택에 트로피 1,500+·2,500+(#130), 쇼다운 전 슬롯 집계(#141): 12-10 부터 봇이 없는 쇼다운 로비의 모든 슬롯을 순위 통계에 세고 순위형 원본을 로비 키로 저장한다. DB·배포 값 변경과 재집계 없음. **12-10 0시 전에 core-batch·core-worker 가 모두 새 이미지여야 하고**, 12-11 에 같은 로비가 두 줄 없는지 본다.
- [2026.11.6](2026.11.6.md) — 2026-11-30. core-api **1.5.0**, core-batch **1.3.0**, frontend **1.4.0**, core-worker **1.2.3**. 통계에 트로피 1500+·2500+ 구간(화면은 재집계 뒤 #130)과 등급 하한 200, 패치 통계 재집계 잡(수동), 범위 맞추기 흘려 쓰기와 3인 잡 힙 60%, 브롤러 정보 창과 `/v1/brawlers/{id}/info`, 버피 상태 이미지, 이벤트 맵 이미지 주소, 감지 알림 잡 둘과 게임 버전 알림 잡, worker 파드 2개·파드당 초당 30회, Next 15.5.29 보안 패치와 OG 이미지 수정. **DB**: `V261129` 는 배포 전에 적용했다. 병합은 매시 10분 직후에 하고 core-batch 를 바로 올린다. 새 이미지의 평소 통계 잡 다섯을 본 뒤 패치 11-11 재집계를 사람이 실행하고, 끝날 때까지 패치를 등록·수정하지 않는다.
- [2026.11.5](2026.11.5.md) — 2026-11-23. core-api **1.4.0**, frontend **1.3.0**, core-batch·core-worker **1.2.2**. 프로필 맨 위 카드에 경쟁전(역대 최고·이번 시즌과 시즌 최고)과 명성(등급 그림·한국어 등급 이름·점수)을 보이고, core-api 플레이어 응답에 명성·경쟁전 필드 12개를 더한다. 브롤러 카드의 프레스티지 배지가 트로피 대신 프레스티지 레벨을 보인다(4 이상도 실제 숫자). core-batch·core-worker 는 공용 모듈 변경만이다. DB 변경 없음, 배포 순서 무관.
- [2026.11.4](2026.11.4.md) — 2026-11-21. core-api **1.3.0**, core-batch·core-worker·frontend **1.2.1**. 응답에 없는 전투 stats·modeStat·밴을 기본값 대신 묶음째 NULL 로 저장하고 기존 기본값을 NULL 로 바꾼다, 이름 없이 등록된 맵을 게임 API 이름으로 보인다, 빈 다국어 메시지를 엔티티에서 막는다. **DB**: `V261121a` 를 core-api·core-batch 배포 전에, `V261121b` 를 core-worker 배포 뒤에 수동 적용. core-api·core-batch 를 core-worker 보다 먼저 올리고, worker 를 올린 뒤 batch·api 를 되돌릴 때는 NULL 을 기본값으로 되돌린다.
- [2026.11.3](2026.11.3.md) — 2026-11-20. core-api·core-batch·core-worker·frontend **1.2.0**. 경쟁전 이름을 공식 용어로(시즌을 공식 id 로, 맵 풀을 시즌 id 로), 프로필 필드(명성·경쟁전·연승·스킨·가족 친화) 저장, 전적의 팀원 stats·밴된 브롤러 저장과 통계 전투 팀을 팀원 테이블로, 플레이어 아이콘·클럽 배지 저장과 표시, 운영 폴더와 에셋 수집 스킬, 빌드 의존성 업그레이드(Gradle 9.9.1·Spring Framework 7 `@Retryable`). **Breaking**: 경쟁전 시즌·맵 풀 경로와 `seasonId`, 구간·등급 값 이름, `rankedRank`. **DB**: `V261119a`·`d`·`e`·`f` 를 병합 전에, `b` 를 패치 통계 간격 안에, `c` 를 확인 뒤에 수동 적용. core-batch 를 core-worker 보다 먼저 올리고, core-batch 를 되돌리기 전에는 통계 전투의 `teams` 를 되살린다. 배포 뒤 아이콘·배지 올리기.
- [2026.11.2](2026.11.2.md) — 2026-11-17. core-api·core-batch·core-worker·frontend **1.1.0**. 패치 기준 통계 전환(통계 조회를 기간 대신 패치로, 2인·3인 조합을 브롤러 기준 줄로 저장, 전체 조합 순위·조합 등급·일별 추이 제거, 옛 일별·주별 통계 잡 다섯 개 제거), 패치 변경 중 앞 통계 흐림, 프론트 통계 이름 정리, eslint 10. **Breaking**: 통계 API 다섯 개가 `dateRange` 대신 `patchDate`(필수), 조합 순위·일별 경로 삭제, 프론트 다음 core-api 순서. **DB**: `V261117a` 를 릴리스 PR 병합 전에, `V261117b`·`V261104b` 를 화면 확인 뒤에 수동 적용(되돌릴 수 없다). 릴리스 전에 세 유형 패치 통계 CronJob 을 따로 넣는다.
- [2026.11.1](2026.11.1.md) — 2026-11-14. core-api·core-batch·core-worker·frontend **1.0.0**. brawlstars-client RestClient 전환(Java 25·Spring Boot 4.1.1), 통계 수집 모드 허용 목록과 DB 관리, 조합 통계 재구성(3인 조합·전체 조합 정렬), 봇 전투 제외, 1인 티어 점수 재설계, 운영 통계 배치 실패 수정과 잡 실패 알림, 공식 뉴스 수집·패치일 등록, 패치 기준 통계 1단계(옛 통계 테이블을 `_backup` 으로 옮기고 패치별 누적 테이블과 집계 잡 추가. 화면은 그대로). **Breaking**: 조합 API 재편, 이벤트 모드 응답 변경, `tier` nullable. **DB**: 마이그레이션 9건 수동 적용 — 순서가 있고 `V261104a` → `V261114a` → 앱 배포는 이어서 한다. core-batch 는 0.4.5 미만으로 되돌리지 않는다(원본 보관 45일).
- [2026.11.0](2026.11.0.md) — 2026-11-10. **Hotfix**. core-batch 0.4.5 — 통계 원본 파티션(`stats_result_battle`, `stats_rank_battle`) 보관 `RETENTION_DAYS` 10 → 45일(패치 기준 통계 재설계 가동 전까지의 임시값). 현재 패치 첫 원본(11-04)이 2026-11-15 02:00 KST 실행에서 지워지는 것을 막는다. DDL 변경 없음, 디스크 순증 약 105GB. 운영 0.4.3 기준이라 0.4.4(동작 무변경)도 함께 나간다.
- [2026.10.1](2026.10.1.md) — 2026-10-30. core-worker 0.3.0 — 통계 전투 수집 초당 약 0.83 → 8.3회(10배): 플레이어별 독립 무작위 추출(연속 ID 묶음의 battle_key 중복 해소), 틱 내 병렬 호출, fixed-rate 600ms·5명, 동시 503 시 점검 등록 1회. core-api 0.5.2 / core-batch 0.4.4 — 공통 모듈(`db-core`) 리포지토리 변경 동기화(동작 무변경). frontend 변경 없음. 마이그레이션 없음. 배포 후 429·적재량·커넥션 확인 필요.
- [2026.10.0](2026.10.0.md) — 2026-10-29. 브롤스타즈 자원 soft-delete 도입(`BaseSoftDeleteEntity`, 명시적 `...DeletedAtIsNull` 필터). core-batch 0.4.3 — `brawlerSyncJob` 이 게임에서 제거된 기어를 매번 "추가"로 알리던 문제 해결. core-api 0.5.1 — 브롤러 하위 항목 카탈로그에서 삭제분 제외(브롤러·이벤트는 유지, 응답 스펙 무변경). core-worker 0.2.5 — 공통 모듈 변경 동기화(동작 무변경). frontend 변경 없음. **DB**: `V261020` 수동 선적용 필요(7개 테이블 nullable `deleted_at` 추가 + 제거된 기어 8건 삭제 상태 복원, 재작성 없음).
- [2026.08.2](2026.08.2.md) — 2026-08-10. core-api 0.5.0 — 경쟁전 이벤트 조회에 옵션 `seasonKey` 추가(생략 시 현재 시즌, 응답 스펙 무변경). 시즌 해석을 `ofKey` → 범위가 닫힌 `all(clock)` 매칭으로 바꿔 과대 시즌 번호의 무한 루프를 400 즉시 거부로 전환. core-batch 0.4.2 — `BattleEventSyncItemWriter` 테스트 10케이스 추가(프로덕션 코드 무변경). frontend 0.7.2 — 이벤트 카드 통계 요약 줄 제거, RSC 의 통계 API N+1 제거(`2+N` → 2건). core-worker 0.2.4 변경 없음. 마이그레이션 없음.
- [2026.08.1](2026.08.1.md) — 2026-08-05. core-worker 0.2.4 — 갱신 쓰기 경로 8개 테이블 IDENTITY→SEQUENCE 전환으로 신규 플레이어 갱신 6~9.5초 → 1초 안팎(로컬 709ms→68ms), 모드 ID `Long` 통일. core-batch 0.4.1 / core-api 0.4.5 — 소유율 카운트 `OwnershipCountEmbedded` 추출(DDL 무변경, 응답 스펙 무변경). frontend 0.7.1 — 짧은 페이지 푸터 하단 고정, 갱신 실패 피드백 수정. **DB**: 마이그레이션 2건 수동 선적용 필요 — `V260804b`(battle int→bigint)는 전체 테이블 재작성 + ACCESS EXCLUSIVE 락이라 점검 시간대 필수.
- [2026.08.0](2026.08.0.md) — 2026-08-03. core-api 0.4.4 — 갱신이 PENDING 에 영구히 갇히던 레이스 수정(SQS 발행 전에 PENDING 커밋). frontend 0.7.0 — 홈을 로고+검색 진입점으로 단순화(이벤트·랭킹·메타·소개 섹션 제거 → 정적 페이지), 멈춘 갱신을 사용자가 재시도로 복구할 수 있도록 버튼 조건 수정. 마이그레이션 없음.
- [2026.07.1](2026.07.1.md) — 2026-07-11. **Hotfix**. core-api 0.4.3 — Redis `statistics` 캐시에서 빈 리스트(`kotlin.collections.EmptyList`) 역직렬화가 `PolymorphicTypeValidator` 에 거부되던 버그 수정(Jackson 3 마이그레이션 후행). 폴백으로 500 은 없었으나 캐시 무력화·DB 폴백 누적. 코드만 변경(마이그레이션 없음).
- [2026.07.0](2026.07.0.md) — 2026-07-11. core-api gzip 압축·페이지네이션 검증·갱신 흐름 리치 도메인화(409 경합), core-batch 랭킹 사전 갱신 배치잡·키셋 페이징·API 스펙 정규화 추적, core-worker INSERT 경합 재시도·배틀 누락 보강, frontend 홈 데이터 섹션·상세 ISR 복구·폰트 셀프호스팅·AdSense 수동 광고 전환. **DB**: 통계 집계 SEQUENCE 전환·trio 테이블 제거.
- [2026.06.3](2026.06.3.md) — 2026-06-19. frontend 신뢰 페이지 추가(`/about`·`/privacy`·`/terms` + 푸터 법적 링크·sitemap, 애드센스 정책 대응), 헤더 검색창 제거·검색 입력 variant 통합(리팩터).
- [2026.06.2](2026.06.2.md) — 2026-06-07. core-batch tasklet 트랜잭션 제거로 `idle in transaction` 해소(버그 수정), 통계 잡 기능별 하위 패키지 재구성(리팩터).
- [2026.06.1](2026.06.1.md) — 2026-06-06. 결과형 통계 item 전투수 버그 수정(`battleCount` rename + 캐시 v2), core-batch 잡 재설계(brawler sync 통합·rankingCollectJob 통합·API 스펙 추적 추가), OffsetDateTime→Instant 전환.
- [2026.06.0](2026.06.0.md) — 2026-06-05. 게임 모드 색상 백엔드 DB 관리(`battle_event_mode.color` 추가 + API 응답 + 프론트 연동), 이벤트 카드 모바일 최적화·배틀 실제시간 툴팁 등 프론트 개선.
- [2026.05.3](2026.05.3.md) — 2026-05-31. 플레이어 브롤러 통계 on-the-fly 전환 (사전집계 테이블 제거 + Redis 캐시), core-worker 캐시 eviction, GA4 연동, graceful shutdown, 도커 멀티플랫폼 in-image 빌드 CI.
- [2026.05.2](2026.05.2.md) — 2026-05-24. Feedback 도메인 rating 재설계 (API/DB/UI), 통계 Repository → Statistics 객체화, 통계 잡 평탄화, 데이터 테이블 + 게임 액센트 디자인 시스템.
- [2026.05.1](2026.05.1.md) — 2026-05-05. 시즌 목록 API, Brawler 카탈로그 분리, 플레이어/클럽/이벤트 UI 다수 개선, `stats_rank_battle` 컬럼 정리.
- [2026.05.0](2026.05.0.md) — 2026-05-02. 애플리케이션별 버전 관리 도입.
