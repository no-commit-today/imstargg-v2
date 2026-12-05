# 도메인 중심 구조 설계 (목표 구조)

- 작성일: 2026-11-13. 2026-12-03 에 이 설계가 지금 필요한지를 다시 검토했고, 그날 정한 것에 맞춰 본문을 다시 썼다. 그 전의 판은 git 이력에 있다(마지막 커밋 `b1fcc91b`)
- 대상: `imstargg-backend` 의 패키지·계층 구조와 그것을 지키는 규칙
- 상태: 목표 구조다. 구현 전이고 설계 검토 중이다. 지금 따를 규칙은 `imstargg-backend/AGENTS.md` 에 있고, 이 문서의 규칙은 단계가 병합될 때 그 문서로 들어간다(§10). 확인받은 것과 아직 확인받지 않은 것은 §14 에 있다
- 기준 커밋: develop `54831a97`(2026-12-03). 날짜를 붙여 적은 숫자는 그때의 develop `0a665686` 에서 센 것이고, 이동 단계 문서에서 다시 센다
- 본보기: noguesstoday 의 `noguesstoday-backend/docs/architecture.md`. 다른 점은 §11 에 모았다
- 관련: `docs/superdomain/DOMAIN.md`, `imstargg-backend/AGENTS.md`. [core-domain 모듈 문서](2026-11-13-core-domain-module-design.md)는 하지 않기로 한 옛 1단계다

## 1. 배경

지금 백엔드의 패키지는 계층이 먼저다. `com.imstargg.core.{api,application,domain,…}` 아래에 도메인이 온다. 그래서 한 도메인의 코드가 계층마다 흩어져 있다.

- 도메인 사이의 방향(DOMAIN.md 관계 표)을 검사할 수단이 없다. 모듈이 앱 기준이라 Gradle 의존으로는 도메인 경계가 잡히지 않는다.
- core-api 의 `application` 패키지에는 Service 15개와, DB·캐시·큐에 닿는 클래스 26개가 함께 있다.
- 여러 도메인의 결과를 합쳐 응답을 만드는 코드가 `QueryComposer` 2개, 컨트롤러 2개, 관리자 컨트롤러 1개에 나뉘어 있다.
- 워커와 배치의 `domain` 패키지에는 순수한 코드와 엔티티에 묶인 코드가 섞여 있다.

대화에서 정한 것은 여섯 가지다.

1. 패키지를 `com.imstargg.{앱}.{도메인}.{계층}` 으로 바꾼다. Gradle 모듈은 나누지 않는다.
2. noguesstoday 처럼 `implement` 계층을 패키지로 둔다.
3. 순수 도메인 객체는 그것을 쓰는 앱의 `domain` 패키지에 둔다. 앱 사이에 함께 쓰는 것은 core-enum 뿐이다.
4. 도메인이 아닌 코드는 앱마다 `support` 와 `config` 에 둔다.
5. 경계는 테스트로 지킨다. 검사는 패키지를 옮기는 단계에서 켠다.
6. 여러 도메인을 합치는 자리인 `front` 는 지금 두지 않는다. 앱 화면을 설계할 때 정한다.

이 문서는 여섯 가지가 모두 들어간 끝 모습과 거기까지 가는 단계를 적는다. 단계마다 설계 문서를 따로 쓰고, 그 문서들은 이 문서를 따른다.

## 2. 패키지

### 2.1 규약

```text
com.imstargg.{앱}.{도메인}.{계층}[.{하위}]
```

- **앱**: 코드가 들어 있는 앱 모듈을 가리킨다.

  | 앱 | 모듈 |
  |---|---|
  | `api` | core-api |
  | `admin` | core-admin |
  | `worker` | core-worker |
  | `batch` | core-batch |

- **도메인**: `brawlstars`, `renewal`, `statistics`, `operation`. DOMAIN.md 의 도메인 이름과 같다. 앱마다 필요한 도메인만 둔다.
- **계층**: 앱마다 정해져 있다(§3).
- **하위**: 지금 있는 하위 패키지를 그대로 붙인다(예: `api.brawlstars.domain.battle`). 없어도 된다.

앱 이름 다음 자리에는 도메인 이름, `support`, `config` 만 온다(§2.3).

Gradle 모듈은 지금 그대로다. 모듈 이름도 그대로라서 모듈 `core-api` 의 패키지가 `com.imstargg.api` 다. `core` 는 앱 패키지에서만 뺀다(§13). 네 앱 모듈은 서로 의존하지 않는다. 모듈이 도메인 경계를 지켜 주지 않으므로 경계는 테스트로 지킨다(§8).

### 2.2 최상위 패키지

| 최상위 패키지 | 내용 |
|---|---|
| `api` `admin` `worker` `batch` | 앱. 모듈과 하나씩 맞는다 |
| `core.enums` | core-enum. 앱 사이에 함께 쓰는 enum 과 규칙. 지금 그대로 둔다 |
| `infrastructure` `client` `support` | 지금 그대로. `support` 는 지금의 support 모듈이고, 한국 날짜 파일을 담는 `support:datetime` 모듈이 더해진다(§4.3) |

```text
com.imstargg
├── api                                                   core-api
│   ├── brawlstars.{controller, application, implement, domain}
│   ├── renewal · statistics · operation                  같은 모양. 필요한 계층만 둔다
│   ├── support
│   └── config
├── admin                                                 core-admin
│   ├── brawlstars.{controller, application}
│   ├── …
│   ├── support
│   └── config
├── worker                                                core-worker
│   ├── brawlstars.{consumer, schedule, application, implement, domain}
│   ├── …
│   └── config
├── batch                                                 core-batch
│   ├── statistics.{job, implement, domain}
│   ├── …
│   ├── support
│   └── config
├── core.enums                                            core-enum
└── infrastructure · client · support                     지금 그대로
```

- 네 앱의 Application 클래스와 테스트 베이스 클래스는 지금처럼 루트 패키지 `com.imstargg` 에 둔다. 공용 모듈의 설정 클래스가 `com.imstargg.infrastructure`·`client`·`support` 에 있고 컴포넌트 스캔으로 읽힌다. 자동 구성으로 등록한 것이 없어서, Application 클래스를 `com.imstargg.{앱}` 으로 내리면 이 설정들이 스캔에서 빠진다.
- 네 앱 모듈은 서로 의존하지 않아, 한 앱의 클래스패스에는 다른 앱의 패키지가 없다.

### 2.3 도메인에 속하지 않는 코드: `support` 와 `config`

어느 도메인에도 속하지 않는 코드는 앱마다 두 패키지에 둔다.

| 패키지 | 내용 | 지금 있는 것 |
|---|---|---|
| `{앱}.support` | 그 앱의 여러 도메인이 함께 쓰는 코드 | api: 목록·페이지 응답 봉투, 오류 어휘(`CoreException` 등), 페이지 값 타입 3개(`OffsetLimit`, `Page`, `Slice`)와 그 변환, 캐시 이름. batch: 알림 발송, 잡 파라미터, QueryDSL·트랜잭션 보조. admin: 이미지 저장, 멀티파트 변환 |
| `{앱}.config` | 앱을 구성하는 코드 | 설정 클래스, 예외 처리기, 헬스 체크 |

- `support` 는 도메인을 import 하지 않는다.
- 도메인과 `support` 는 `config` 를 import 하지 않는다. `config` 는 무엇이든 import 할 수 있다.
- 지금은 도메인 코드가 `config` 의 파일을 가져다 쓴다. core-api 11개 파일(캐시 이름 8, CloudFront 설정 3), 관리자 4개 파일(CloudFront 설정), worker 2개 파일(스케줄 설정 2개)이다(2026-12-03, `0a665686`). 이 파일들은 이동 단계에서 `support` 나 주인 도메인으로 간다. 네 앱의 `config` 가 도메인 코드를 import 하는 곳은 지금 없다.
- 지금 core-batch 의 `support` 패키지에는 도메인 코드도 섞여 있다(공식 블로그 읽기와 사전 갱신의 core-api 호출은 brawlstars, 게임 데이터 공개 리포 읽기는 operation). 이런 파일은 주인 도메인으로 간다.
- 페이지 값 타입 3개는 core-api 만 쓴다. `EnumCodeType` 은 여러 앱과 db-core 가 써서 core-enum 에 그대로 둔다. 한국 날짜 파일은 새 모듈 `support:datetime` 으로 간다(§4.3).

### 2.4 지금 패키지가 가는 곳

파일별 대응표는 이동 단계 문서에서 만든다. 여기에는 묶음만 적는다. 파일 수는 develop `54831a97` 의 운영 코드다.

| 지금 | 파일 수 | 목표 |
|---|---|---|
| core-enum `core.enums` | 30 | 그대로 |
| core-api `core.domain.{d}` | 61 | `api.{d}.domain` |
| core-api `core.domain` 루트 | 3 | `api.support` |
| core-api `core.application.{d}` 의 Service | 15 | `api.{d}.application` |
| core-api `core.application.{d}` 의 Repository·캐시 래퍼·메시지 발행 | 26 | `api.{d}.implement` |
| core-api `core.infrastructure` | 5 | 도메인 것 2개는 `api.{d}.implement`, 페이지 변환 3개는 `api.support` |
| core-api `core.api.controller.v1` 의 컨트롤러·요청·응답 | 52 | `api.{d}.controller` |
| core-api `core.api.query` | 2 | `api.statistics.controller` 의 하위 패키지(§5.4) |
| core-api 의 공용 요청·응답 타입, `core.error`, `core.api.error`, `core.config`, 헬스 체크 | 21 | 앱 구성만 하는 것은 `api.config`, 도메인 코드가 import 하는 것(캐시 이름, 오류 어휘, 응답 봉투 등)은 `api.support` |
| core-worker `consumer`·`schedule`·`application` | 24 | `worker.{d}.{consumer,schedule,application,implement}` |
| core-worker `domain` | 4 | 순수한 1개는 `worker.{d}.domain`, 3개는 `worker.{d}.implement`(§4.2) |
| core-batch `job`·`support` | 80 | `batch.{d}.{job,implement}`, `batch.support` |
| core-batch `domain` | 43 | 순수한 것은 `batch.{d}.domain`, 나머지는 `batch.{d}.implement`(§4.2) |
| core-admin `controller`·`request`·`response`·`application` | 73 | `admin.{d}.{controller,application}`, `admin.support` |
| core-worker·core-batch·core-admin 의 `config` | 12 | `{앱}.config`. 도메인 코드가 import 하는 설정 값은 주인 도메인이나 `{앱}.support` |

지금 패키지만으로 도메인을 알 수 없는 파일이 83개 있다(관리자 50, worker 23, 배치 10. 2026-12-03, `0a665686`). 컨트롤러·응답·관리자 루트·배치 `support`·worker 의 하위 패키지처럼 파일마다 도메인을 정해야 하는 것이다. 이동 단계 문서의 대응표에서 정한다.

core-enum 은 옮기지 않는다. 그래서 enum 을 import 하는 줄은 바뀌지 않고, redis-core 에는 바뀌는 줄이 없다. db-core 에서는 한국 날짜 파일이 나가고, 그것을 import 하는 3개 파일과 빌드 파일이 바뀐다(§4.3).

## 3. 앱별 계층

| 앱 | 진입 | application | implement | domain |
|---|---|---|---|---|
| `api` | `controller` | Service | Repository, 캐시 래퍼, 엔티티 변환, 메시지 발행, 다른 도메인의 Service 호출 | 조회 모델, 통계 계산 |
| `worker` | `consumer`, `schedule` | Service | 반영·실행 컴포넌트, 엔티티 위에 만든 작업 모델, 외부 API 호출 | 순수한 작업 모델 |
| `batch` | `job` | 지금은 없다 | 엔티티를 만드는 집계 보조, 알림 메시지, 외부 라이브러리로 읽는 코드 | 집계·판정 로직 |
| `admin` | `controller` | Service | 두지 않는다 | 지금은 없다 |

- **application**: Service 가 있는 자리다. 유스케이스의 흐름을 적는다.
- **implement**: 외부 요소와 닿는 컴포넌트의 자리다. DB, 캐시, 큐, 외부 API, 다른 도메인이 외부 요소다.
- **domain**: 순수 도메인 객체의 자리다(§4).
- **참조 방향**: 진입 → Service → implement → 외부 요소. 한 방향이다. 어느 계층이든 `domain` 을 쓸 수 있다.
  - Service 는 다른 Service 를 부르지 않는다.
  - implement 는 같은 도메인의 Service 를 부르지 않는다. implement 끼리는 부를 수 있다.
  - 진입 계층은 implement 를 부르지 않는다.
- **JPA 와 db-core**: `api` 에서는 implement 만 import 한다. `admin`·`worker`·`batch` 는 `domain` 을 뺀 어디서나 쓸 수 있다. 지금 코드가 그렇고, superdomain 컨벤션도 관리자·워커·배치를 예외로 둔다.
- **요청·응답 타입**: `controller` 의 하위 패키지에 둔다. application 과 implement 는 응답 타입을 모른다.
- 도메인과 계층은 필요한 것만 만든다. 인터페이스로 나누지 않고 구체 클래스를 쓴다.

core-api 는 지금 코드가 이미 이 모양이다. Service 15개 가운데 db-core 나 JPA 를 import 하는 것이 없고, Service 가 다른 Service 를 부르는 곳도 없다.

## 4. 도메인 객체의 자리

### 4.1 규칙

1. **순수 도메인 객체는 그것을 쓰는 앱의 `{앱}.{d}.domain` 에 둔다.** 값 타입, 모델, 정책·계산이 해당한다.
2. **`domain` 패키지는 순수 Kotlin 이다.** 표준 라이브러리, core-enum, `support:datetime`(§4.3), 같은 앱의 `domain` 패키지만 import 한다. 다른 도메인의 `domain` 은 관계 표의 방향 안에서만 쓴다(§5.2).
3. **엔티티나 외부 API 응답을 직접 다루는 코드는 그 앱의 `implement` 에 둔다.**
4. **앱 사이에 함께 쓰는 것은 core-enum 뿐이다.** 같은 개념이 두 앱에 필요하면 앱마다 따로 둔다. core-api 의 `Player` 는 조회 모델이고 core-worker 의 `Player` 는 동기화 모델이다. 이름이 같고 패키지로 가른다.
5. **어느 도메인에도 속하지 않는 순수 타입은 그 앱의 `support` 에 둔다.**

앱마다 두는 이유는 api·worker·batch 의 로직이 서로 달라 함께 쓸 것이 적기 때문이다. core-api 의 도메인 객체 64개를 다른 앱이 쓰는 곳은 없다(2026-12-03).

### 4.2 지금 있는 파일이 가는 곳

파일은 하나의 기준으로 갈린다. **db-core, 외부 클라이언트, 외부 라이브러리에 직접 또는 다른 파일을 거쳐 기대면 `implement` 로 가고, 기대지 않으면 `domain` 으로 간다.** 파일 단위로 가르는 것은 2026-11-23 에 확인받았다.

| | 전체 | `domain` | `implement` |
|---|---|---|---|
| core-api `core.domain` | 64 | 61 (나머지 3개는 `api.support`) | 0 |
| core-batch `domain` | 43 | 30 | 13 |
| core-worker `domain` | 4 | 1 | 3 |

배치의 30과 13은 2026-11-30 에 센 것이다. 한국 날짜 파일이 `domain` 에서 import 할 수 없는 자리에 있으면 29와 14가 된다(§4.3).

배치에서 `implement` 로 가는 13개는 다음과 같다.

- 직접 기대는 것 6개: db-core 를 쓰는 4개(결과 수 누적기, 보유 통계 누적기와 그 결과, 뉴스 알림 메시지), 배치의 알림 발송 코드를 쓰는 1개(게임 버전 알림 메시지), JSON 라이브러리를 쓰는 1개(뉴스 본문 추출).
- 거쳐서 기대는 것 4개: 결과형 집계기 4개가 결과 수 누적기를 쓴다.
- 모듈 밖에 열지 않은(`internal`) 키 3개: 보유 통계 누적기만 쓴다.

파일 단위로 가르면 하위 패키지 다섯이 `domain` 과 `implement` 로 나뉜다.

| 하위 패키지 | `domain` | `implement` |
|---|---|---|
| `battle`(경쟁전 시즌 캐시) | 1 | 0 |
| `operation`(브롤러 변경 감지, 게임 버전 감지, 피드백 요약) | 11 | 1 |
| `statistics` 루트(통계 전투, 봇 판정·감시, 키) | 10 | 1 |
| `statistics.patch`(패치 통계 집계) | 5 | 4 |
| `statistics.ownership`(보유 통계) | 1 | 5 |
| `news`(공식 뉴스) | 2 | 2 |

`statistics.patch` 는 집계기 인터페이스와 순위형 집계기가 `domain` 에, 결과형 집계기 4개가 `implement` 에 놓인다. 같은 일을 하는 다섯이 두 패키지에 갈리는 모양이다. 결과 수 누적기가 엔티티의 임베디드 타입 대신 순수 타입을 내게 하면 다섯이 모두 `domain` 에 모인다. 누적기는 import 한 줄과 메서드 두 개의 시그니처로만 엔티티에 묶여 있다. 갈리는 곳이 같은 모듈의 두 패키지라서 이 변경은 이동 단계 앞에 하지 않고 해소 단계의 항목으로 둔다(§9.2).

워커의 4개 가운데 3개는 엔티티와 외부 응답을 직접 다뤄 `implement` 로 간다. 전투 모델 파일 1개는 외부 의존이 없어 `domain` 으로 간다.

테스트는 운영 코드를 따라 같은 모듈 안에서 움직인다.

### 4.3 한국 날짜 파일

한국 시간대 상수와 날짜 변환 함수를 담은 파일이 db-core 에 있다. 표준 라이브러리만 쓰는 파일이고, 운영 코드 16개 파일이 쓴다(관리자 1, api 3, 배치 7, worker 2, db-core 3. `54831a97`). #89 에서 시간대 정의를 한 곳으로 모은 것이다.

이 파일은 `support` 아래 새 모듈로 옮긴다(2026-12-05). 쓰는 곳이 네 앱의 시계 설정 4, statistics 8, brawlstars 2, operation 2 라서 어느 한 도메인의 것이 아니고, 도메인에 속하지 않는 코드의 자리는 `support` 다(§2.3). db-core 도 이 파일을 쓰므로 앱의 `support` 패키지가 아니라 db-core 가 기댈 수 있는 모듈이어야 한다. db-core 는 이미 `support:logging` 에 기댄다. 모듈은 `support:datetime`, 패키지는 `com.imstargg.support.datetime` 이다. 용어 사전에 있는 낱말(일시)이고 옮겨 갈 파일의 이름과 같다.

| | db-core 에 그대로 둔다 | core-enum 으로 옮긴다 | `support` 아래 새 모듈로 옮긴다 |
|---|---|---|---|
| 옮기는 파일 | 없다 | 1개. import 줄이 16개 파일에서 바뀌고 그중 3개가 db-core 다 | 왼쪽과 같고 모듈이 하나 는다(settings, Dockerfile, 빌드 파일 5개) |
| 배치의 경쟁전 시즌 캐시 | db-core 에 기대므로 `implement` 로 간다(29와 14) | `domain` 에 남는다(30과 13) | `domain` 이 이 모듈을 import 할 수 있게 두어 `domain` 에 남는다(30과 13) |
| api 의 `config` | 시계 설정이 db-core 를 import 한다. "api 에서 db-core 는 implement 만 import 한다"(§3)에 예외가 하나 생긴다 | 예외가 없다 | 예외가 없다 |
| core-enum | 그대로 | enum 도 도메인의 값도 아닌 파일이 하나 들어간다 | 그대로 |

- `domain` 패키지가 import 할 수 있는 것에 이 모듈이 더해진다(§4.1, §8.2).
- 지금 `support` 의 세 모듈은 기술 설정이다. 순수 Kotlin 규칙 파일을 담는 모듈은 이것이 처음이다.
- 도메인 × 역할로 모듈을 나누는 것(§13)과는 다른 일이다. 네 앱 모듈은 그대로다.

## 5. 도메인 사이

도메인 사이의 규칙은 한 앱 안에서 본다. 네 앱 모듈은 서로 의존하지 않아, 한 앱의 코드가 다른 앱의 코드를 부를 수 없다.

### 5.1 방향

DOMAIN.md 관계 표를 따른다. 넷이다. `renewal → brawlstars`, `statistics → brawlstars`, `operation → brawlstars`, `operation → statistics`. brawlstars 는 외부(공식 API)와 맞닿은 도메인이고, 나머지 세 도메인이 기대는 도메인이다. 공식 API 는 brawlstars 가 맡는다. 갱신은 renewal 이 접수하고 실행한다. 실행할 때 플레이어·클럽·전적의 반영을 brawlstars 에 맡기고, 삭제 여부와 API 점검을 brawlstars 에 묻는다. operation 은 다른 도메인을 읽기만 하고, 다른 도메인은 operation 에 의존하지 않는다.

2026-12-01 에는 renewal 을 player 도메인으로 넓히고 방향을 `brawlstars → player` 로 두었다. 2026-12-03 에 되돌렸다(§13). 그때 확인받은 "외부와 밀접한 도메인은 최대한 바깥에 둔다"는 문장은 지금 관계 표에서 적용되는 줄이 없고, 어떻게 둘지는 정하지 않았다(§14.3).

### 5.2 접근하는 방법

| 다른 도메인의 무엇을 | 어디서 | 조건 |
|---|---|---|
| `domain` 의 타입 | 어디서나 | 관계 표의 방향 안에서. 다른 도메인의 객체는 ID 로 가리킨다 |
| Service(`application`) | 자기 implement 에서 | 관계 표의 방향 안에서 |
| Service(`application`), 응답 타입 | 여러 도메인을 합치는 진입 계층에서 | 관계 표의 방향 안에서(§5.4) |
| db-core·redis-core 에 있는 그 도메인의 패키지 | 자기 implement 에서(관리자·워커·배치는 §3 의 예외 범위에서) | 관계 표에 '데이터 읽기'가 있는 방향만. 읽기만 한다 |
| implement, 진입 계층 | 쓸 수 없다 | |

지금 규칙은 "다른 도메인의 데이터가 필요하면 그 도메인의 Repository 를 직접 주입한다"이다. 이 규칙을 위 표로 바꾼다. Repository 는 도메인의 내부 구현이고, 다른 도메인에 여는 창구는 Service 하나로 둔다.

### 5.3 공개 패키지

다른 도메인이 볼 수 있는 패키지는 둘이다.

- `{앱}.{d}.domain` 과 그 하위 패키지
- `{앱}.{d}.application` 과 그 하위 패키지

그 밖의 패키지(`implement`, `controller`, `consumer`, `schedule`, `job`)는 다른 도메인이 볼 수 없다. 예외는 응답 타입 하나다. `controller` 아래의 응답 타입은 여러 도메인을 합치는 진입 계층에 열린다(§5.4).

### 5.4 여러 도메인을 합치는 진입 계층

여러 도메인의 결과를 합쳐 응답을 만드는 코드는 진입 계층에 둔다. 컨트롤러와, 컨트롤러가 쓰는 조합기(지금의 `QueryComposer`)다. 조합기는 `controller` 의 하위 패키지에 둔다. 이 코드는 자기 도메인의 Service 와 다른 도메인의 Service 를 함께 부른다. Service 는 다른 Service 를 부르지 않으므로(§3) 합치는 일을 Service 에 둘 수 없다. noguesstoday 도 이 코드를 컨트롤러 계층의 하위 패키지에 둔다.

합친 응답은 다른 도메인의 응답 타입을 안에 담는다. 그래서 이 계층의 컨트롤러·조합기·응답 타입은 다른 도메인의 응답 타입을 쓸 수 있다. 지금 통계 응답 6개와 조합기 2개가 브롤러 응답을 쓴다(`54831a97`). 지금은 응답 타입이 한 패키지에 모여 있어 이 의존이 import 줄에 보이지 않고, 옮기면 import 줄이 생긴다.

지금 해당하는 것은 다음과 같다(`54831a97`).

| 앱 | 대상 | 자기 도메인 | 부르는 다른 도메인 | 관계 표 |
|---|---|---|---|---|
| api | 통계 컨트롤러 2개와 조합기 2개 | statistics | brawlstars 의 브롤러 Service | 있다(`statistics → brawlstars`) |
| api | 전적 컨트롤러, 이벤트 컨트롤러 | brawlstars | statistics 의 통계 수집 유형 Service | 반대 방향 |
| admin | 이벤트 모드 컨트롤러 | brawlstars | statistics 의 통계 수집 유형 Service | 반대 방향 |

**이 코드도 관계 표의 방향을 따른다**(2026-12-03 확인). 진입 계층도 관계 표의 방향 안에서만 다른 도메인의 Service 와 응답 타입을 쓴다. 도메인 사이의 참조가 모두 관계 표 하나로 판정된다.

- 위 표의 아래 두 줄(컨트롤러 3개)은 어긋남으로 고정한다(§7). front 를 둘 때 옮기거나, 웹이 통계 수집 유형을 따로 받게 해서 풀 수 있다.
- DOMAIN.md 는 지금 core-api 의 `query` 와 core-admin 의 컨트롤러를 의존으로 세지 않는다. core-api 의 전적·이벤트 컨트롤러는 그 목록에도 '알려진 어긋남'에도 없다. 이동 단계가 병합될 때 '의존으로 세지 않는 코드'에서 그 둘을 빼고 컨트롤러 3개를 '알려진 어긋남'에 더한다(§10).

### 5.5 배치 잡

배치 잡은 결과를 쓰는 도메인의 `batch.{d}.job` 에 둔다. 다른 도메인의 데이터를 읽는 것은 §5.2 를 따른다. 랭킹 플레이어의 사전 갱신 잡은 renewal 의 잡이다. brawlstars 의 랭킹을 읽어 갱신을 요청한다. 지금 패키지도 `job.renewal` 이다.

지금 DOMAIN.md 는 "core-batch 의 Job 구성"을 의존으로 세지 않는다. 이 예외를 없앤다. 잡이 다른 도메인을 읽는 방향을 세어 보면 statistics → brawlstars, renewal → brawlstars, operation → brawlstars·statistics 로 관계 표와 같다. 반대 방향은 brawlstars 의 이벤트 동기화 파일 2개뿐이고, 이미 DOMAIN.md '알려진 어긋남'에 있다.

## 6. front

front 는 지금 두지 않는다. 앱 화면을 설계할 때 정한다(2026-12-03). 앱 개발이 계획돼 있고 그 화면은 아직 없다. 그때까지 여러 도메인을 합치는 코드는 §5.4 를 따른다.

아래는 2026-12-01 과 2026-12-02 에 확인받은 것이고, front 를 둘 때의 정의로 남긴다.

- **front 는 프론트 서버다.** 화면에 딱 맞게 여러 도메인의 정보를 만들어 내준다. 도메인이 아니다. 고유한 개념과 규칙이 없기 때문이다. 그래서 도메인 사이의 접근 규칙(§5.2)을 따르지 않고 다른 도메인의 Repository 를 직접 참조할 수 있다.
- **front 에는 두 도메인 이상을 합쳐 응답하는 엔드포인트만 둔다.** 한 도메인만 쓰는 엔드포인트는 그 도메인의 `controller` 에 둔다. 지금 해당하는 것은 §5.4 의 표다.
- **front 의 Service 가 다른 도메인의 Repository 를 바로 쓴다.** 넘겨주기만 하는 front 의 implement 는 두지 않는다.

그때 함께 정할 것은 §14.4 에 있다. 2026-12-02 에 적었던 front 의 계층과 규칙, front 를 만드는 단계는 git 이력의 옛 판(§6.3, §9.2)에 있다.

## 7. 지금 코드에서 규칙과 어긋나는 곳

이동 단계는 코드를 고치지 않고 옮기기만 한다. 그래서 아래 항목은 이동 단계에서 '알려진 위반'으로 고정하고(§8.3) 해소 단계에서 푼다. 목록은 이동 단계 문서에서 테스트를 실제로 돌려 다시 뽑는다.

| 어긋나는 곳 | 어긋나는 규칙 |
|---|---|
| core-api 의 갱신 Service(renewal)가 brawlstars 의 Repository 3개를 직접 주입받는다(삭제 여부·점검 확인) | 다른 도메인은 Service 로, implement 에서만. 방향은 관계 표와 같다 |
| 워커의 갱신 실행 Service 2개(renewal)가 brawlstars 의 점검 확인·반영 컴포넌트를 직접 부른다 | 다른 도메인은 Service 로, implement 에서만. 방향은 관계 표와 같다 |
| 워커의 갱신 실행 Service 2개(renewal)가 공식 API 를 직접 부르고 그 응답으로 갱신 상태를 정한다 | 공식 API 는 brawlstars 가 맡는다. brawlstars 에 반영을 맡기고 결과만 받게 한다 |
| 워커의 플레이어 갱신 실행 Service(renewal)가 statistics 의 통계 수집을 부른다 | 방향. renewal → statistics 는 관계 표에 없다(DOMAIN.md 어긋남 1) |
| 워커의 플레이어 반영 컴포넌트가 statistics 의 캐시를 지운다 | 방향. DOMAIN.md 어긋남 1 |
| 워커의 통계 수집 Service 가 brawlstars 의 점검 확인 컴포넌트를 직접 부른다 | 다른 도메인은 Service 로, implement 에서만 |
| 워커의 전투 생성 코드가 statistics 쪽에 있는 전투 키를 쓴다 | 방향. DOMAIN.md 어긋남 2 |
| 배치에서 brawlstars 의 이벤트 동기화 파일 2개가 statistics 의 엔티티를 읽는다 | 방향. DOMAIN.md 어긋남 3 |
| core-api 의 전적·이벤트 컨트롤러와 관리자의 이벤트 모드 컨트롤러가 statistics 의 Service 를 부른다 | 방향. brawlstars → statistics 는 관계 표와 반대다(§5.4). DOMAIN.md '알려진 어긋남'에 아직 없다 |

## 8. 경계를 지키는 테스트

테스트 전용 모듈 `architecture-test` 에 둔다. 이동 단계에서 만든다. 네 앱 모듈을 테스트 클래스패스에 싣는다. 앱 이름이 패키지 맨 앞에 있어서 네 앱을 함께 실어도 전체 이름이 같은 클래스가 없다. 도메인 사이는 Spring Modulith 가, 도메인 안과 소스 수준은 Konsist 가 맡는다. 같은 규칙을 두 도구에 두지 않는다. 지금 백엔드에는 구조를 검사하는 도구가 없다.

### 8.1 도메인 사이: Spring Modulith

- **모듈**: 앱마다 `com.imstargg.{앱}` 바로 아래 패키지 가운데 `support` 와 `config` 를 뺀 것이다. 네 앱을 각각 본다.
- **공개 패키지**: §5.3.
- **검사**
  - 코드의 도메인 사이 의존이 허용 관계 안에 있다. 허용 관계는 DOMAIN.md 관계 표를 테스트에 한 번 옮겨 적고 네 앱에 같이 쓴다.
  - 코드의 도메인마다 허용 관계가 선언돼 있다.
  - 다른 도메인은 공개 패키지로만 접근한다.
- Modulith 의 `verify()`(순환과 비공개 패키지 접근을 한 번에 본다)는 해소 단계의 끝에 켠다. `verify()` 는 위반을 항목별로 고정할 수 없어서, 알려진 위반(§7)이 남아 있는 동안은 위 검사를 목록과 대조하는 방식으로 돌린다(§8.3).
- Modulith 는 `infrastructure` 를 보지 않는다. db-core·redis-core 를 거치는 의존은 Konsist 가 본다.

### 8.2 도메인 안과 소스 수준: Konsist

| 검사 | 내용 |
|---|---|
| 앱 이름 다음 자리 | 도메인 이름, `support`, `config` 만 온다 |
| `domain` 의 순수성 | `domain` 패키지는 표준 라이브러리, core-enum, `support:datetime`, 같은 앱의 `domain` 패키지만 import 한다 |
| JPA 의 자리 | `api` 에서 JPA 와 db-core 는 implement 만 import 한다 |
| 계층 방향 | Service 는 다른 Service 를, implement 는 같은 도메인의 Service 를, 진입 계층은 implement 를 import 하지 않는다 |
| 다른 도메인의 Service | 다른 도메인의 `application` 은 implement 와 여러 도메인을 합치는 진입 계층에서만 import 한다 |
| 데이터의 주인 | `{d}` 의 코드는 db-core·redis-core 의 `{d}` 패키지와, 관계 표에 '데이터 읽기'가 있는 도메인의 패키지만 import 한다 |
| 응답 타입 | application 과 implement 는 `controller` 를 import 하지 않는다. 다른 도메인의 `controller` 는 여러 도메인을 합치는 진입 계층만, 응답 타입에 한해 import 한다 |
| support | `support` 는 도메인을 import 하지 않는다 |
| config | 도메인과 `support` 는 `config` 를 import 하지 않는다 |

모두 이동 단계에서 들어온다.

### 8.3 알려진 위반을 고정하는 방법

- 위반마다 (출발 파일 → 대상 패키지)를 테스트 안의 목록에 적고, 이유를 주석으로 단다.
- 목록에 없는 위반이 생기면 실패한다.
- 목록에 있는데 코드에서 사라진 항목이 있어도 실패한다. 목록이 줄어들기만 하게 하려는 것이다.
- Konsist 에는 위반을 고정하는 기능이 없어 테스트가 목록과 직접 대조한다. Modulith 쪽에서 의존을 파일 단위로 꺼내는 방법과 도구의 버전은 이동 단계 문서에서 noguesstoday 의 `architecture-test` 소스와 Modulith 문서로 확인한다.

## 9. 단계

| 단계 | 내용 | 운영 코드가 바뀌는가 | 문서 |
|---|---|---|---|
| 이동 | 패키지를 §2 의 모양으로 옮기고 계층을 §3 의 모양으로 나눈다. 경계 검사를 켜고 그때의 어긋남을 고정한다 | package·import 줄과 캐시 키 버전만 | 따로 쓴다 |
| 해소 | 알려진 위반을 풀고 흩어진 규칙을 모은다. 항목마다 따로 한다 | 바뀐다 | 항목마다 쓴다 |

front 는 단계가 아니다. 앱 화면을 설계할 때 정한다(§6). 응답을 감싸는 변경은 이 문서의 단계가 아니고 따로 간다(§14.5).

### 9.1 이동 단계의 성격

- **옮기기만 한다.** 고치는 줄은 `package` 줄과 `import` 줄이다. 같은 패키지에 있던 파일이 다른 패키지로 갈라지면 import 줄이 새로 생긴다. `support:datetime` 모듈을 만드는 것은 여기에 들지 않는다. settings, Dockerfile, 빌드 파일 5개가 바뀐다(§4.3). 이동 단계에 싣는지 그 앞의 준비 변경으로 하는지는 정하지 않았다(§14.3).
- **모듈을 넘는 파일은 하나다.** 한국 날짜 파일이 db-core 에서 `support:datetime` 으로 간다(§4.3).
- **앱 모듈마다 따로 할 수 있다.** 네 앱은 서로 의존하지 않고, core-enum·redis-core 는 바뀌지 않는다. db-core 에서는 한국 날짜 파일과 그것을 import 하는 3개 파일, 빌드 파일만 바뀐다. 한 번에 할지 앱별로 나눌지는 이동 단계 문서에서 정한다.
- **규칙 위반은 고치지 않고 고정한다**(§7, §8.3).
- **예외가 하나 있다.** Redis 통계 캐시는 값과 함께 클래스 이름을 저장한다. 패키지가 바뀌면 저장된 이름이 맞지 않으므로 Redis 에 저장하는 통계 조회 6개의 캐시 키 버전을 올린다.
- 대상은 네 앱의 Kotlin 파일 609개다(운영 425, 테스트 184. `54831a97`). 루트 패키지의 Application·테스트 베이스 클래스만 빠진다.
- 옮긴 뒤에 전체 이름이 겹치는 클래스가 없다.
- 바뀌는 패키지 이름을 `package`·`import` 줄 밖에서 쓰는 곳은 넷이다(`54831a97`). 관리자의 이미지 정리 로거 이름 하나는 그대로 둔다. 주석이 전체 이름으로 가리키는 세 줄은 함께 고친다. 설정 파일에는 없다.

이동 단계 문서에서 정할 것은 다음과 같다.

- 파일별 대응표. 컨트롤러·응답·관리자 루트·배치 `support`·worker 의 하위 패키지처럼 파일마다 도메인을 정해야 하는 것과, `config` 에서 `support` 나 주인 도메인으로 갈 파일이 들어간다.
- `architecture-test` 가 네 앱 모듈을 읽는 방법.
- 로거 이름이 바뀌어 영향을 받는 로그 알림과 대시보드.
- 진행 중인 브랜치와의 충돌. 한 번에 할지 앱별로 나눌지도 여기서 정한다.

### 9.2 해소 단계의 항목

- §7 의 알려진 위반.
- 결과 수 누적기가 순수 타입을 내게 한다(§4.2).
- 보유 통계 누적기와 뉴스 쪽에 남은 파일을 순수한 부분과 엔티티를 만드는 부분으로 나눌지 정한다.
- 갱신 상태 전이를 순수 모델 하나로 모은다. 지금은 core-api 의 모델, db-core 의 엔티티, enum 세 곳에 있다.
- 통계 수집 필터를 워커의 저장 컴포넌트에서 떼어 순수 정책으로 만든다.
- 갱신을 '대상 없음'으로 바꾸는 일과 brawlstars 의 삭제 표시가 지금 한 트랜잭션에 묶여 있다. 꼭 묶어야 하는지 본다.
- DOMAIN.md '알려진 어긋남' 가운데 목표가 '정하지 않음'인 둘(공식 API 직접 호출, frontend 의 타입 사용)은 그때 정한다.
- 알려진 위반이 모두 풀리면 `verify()` 를 켠다.

## 10. 규칙이 문서에 들어가는 때

`imstargg-backend/AGENTS.md` 는 지금 따를 규칙이다. 이 문서의 규칙은 해당 단계의 변경과 같은 PR 에서 옮겨 적는다. DOMAIN.md 는 `/superdomain:domain` 으로 고친다.

| 규칙 | 단계 | AGENTS.md | DOMAIN.md |
|---|---|---|---|
| 순수 도메인 객체는 쓰는 앱의 `domain` | 이동 | "Bounded Context & 도메인 모델", 모듈 구조와 의존 | 바꾸지 않는다 |
| 패키지 규약과 앱별 계층, `support` 와 `config` | 이동 | "Key Patterns" 의 패키지와 "Application Layer Repository" | `패키지:` 줄 전부 |
| 다른 도메인은 Service 로, implement 에서만 | 이동 | "Service ↛ Service 의존 금지" 의 "다른 도메인의 Repository 를 직접 주입" 부분 | 바꾸지 않는다 |
| 배치 잡은 의존으로 센다 | 이동 | 없음 | '의존으로 세지 않는 코드' |
| 여러 도메인을 합치는 진입 계층도 방향을 따른다(§5.4) | 이동 | "QueryComposer" 항목 | '의존으로 세지 않는 코드'에서 core-api 의 `query` 와 core-admin 의 컨트롤러를 뺀다. 컨트롤러 3개를 '알려진 어긋남'에 더한다 |
| 알려진 위반 해소 | 해소 | 해당 항목 | '알려진 어긋남' |

결정 기록은 `/superdomain:adr` 로 남긴다. 2026-12-03 에 정한 것(도메인 객체를 앱마다 둔다, 패키지의 모양, front 를 두는 때)은 이 문서의 검토가 끝나면 기록하고, 도메인 사이 접근 규칙은 이동 단계가 병합될 때 기록한다.

## 11. noguesstoday 와 다른 점

| 항목 | noguesstoday | 여기 | 이유 |
|---|---|---|---|
| 모듈 | 도메인 × 역할마다 모듈 | 앱 모듈 그대로. 패키지로만 나눈다 | 모듈을 나누지 않기로 정했다 |
| 패키지의 순서 | 도메인이 먼저(`{d}.{역할}.{계층}`) | 앱이 먼저(`{앱}.{d}.{계층}`) | 실제로 나뉘는 단위가 앱이고, 여러 앱이 함께 싣는 도메인 모듈이 없다 |
| 순수 도메인 객체 | 도메인마다 `{d}-domain` 모듈. 여러 앱이 함께 쓴다 | 쓰는 앱의 `domain` 패키지. 함께 쓰는 것은 core-enum 뿐 | api·worker·batch 의 로직이 서로 다르다 |
| 다른 도메인이 부르는 Service | 전용 모듈의 `{d}.application`. 역할 모듈의 Service 는 비공개 | `{앱}.{d}.application` | 전용 모듈이 없다 |
| 여러 도메인을 합치는 코드 | 컨트롤러 계층의 하위 패키지 | 같다(§5.4). front 는 앱 화면을 설계할 때 정한다 | |
| JPA 를 어디서나 쓰는 역할 | 배치 | 관리자·워커·배치 | 지금 코드가 그렇다 |
| 앱을 구성하는 코드 | `apps` 아래 별도 모듈의 `config` | 앱 모듈 안의 `{앱}.config` 패키지 | 모듈을 나누지 않는다 |
| 공용 코드 | `support` 아래 모듈 | `{앱}.support` 패키지. 일부는 지금의 support 모듈 | 모듈을 나누지 않는다 |

## 12. 비용과 위험

- **이동 단계가 크다.** 파일 609개의 경로가 바뀐다. 진행 중인 브랜치는 git 의 이름 변경 추적으로 대부분 병합되지만, 옛 경로에 새 파일을 더한 브랜치는 손으로 옮겨야 한다. main 핫픽스의 backmerge 도 같다. 앱별로 나누면 한 번에 바뀌는 범위가 줄어든다. 재검토 때 세어 보니 워크트리 43개 가운데 백엔드 Kotlin 을 고친 미병합 브랜치는 1개였다.
- **통계 캐시가 한 번 비워진다.** 캐시 키 버전을 올리면 배포 직후 통계 조회가 DB 로 간다. 만료가 30분인 캐시라 평소에도 30분마다 다시 채워진다. 배포 직후에 한꺼번에 비는 점만 다르다.
- **로거 이름이 바뀐다.** 로거 이름으로 건 알림이나 대시보드가 있으면 함께 고쳐야 한다. 이동 단계 문서에서 확인한다.
- **워커의 위반을 푸는 일은 설계가 필요하다.** 갱신 실행은 한 클래스가 세 도메인을 다룬다. 해소 단계에서 항목마다 설계한다.
- **같은 이름이 앱마다 있다.** `Player`, `Club`, `Battle` 이 core-api 와 core-worker 에 있고 뜻이 다르다. 패키지로 가른다.
- **같은 규칙이 두 앱에 적힐 수 있다.** 도메인 객체를 앱마다 두므로, 두 앱이 같은 규칙을 필요로 하면 따로 적게 된다. 갱신 상태 전이가 지금 세 곳에 있는 것이 그 예다(§9.2).
- **경계 검사가 이동과 함께 온다.** 이동하는 동안은 컴파일과 지금 있는 테스트만 지켜 준다.

## 13. 버린 안

2026-12-03 의 재검토에서 버린 것은 다음과 같다.

- **순수 도메인 객체를 core-domain 모듈 한 곳에 둔다.** 2026-11-13 의 안이다. 로직이 앱마다 흩어질 것을 걱정해 고른 것인데, api·worker·batch 의 로직이 서로 달라 함께 쓸 것이 적다. core-api 의 도메인 객체 64개를 다른 앱이 쓰는 곳은 없다.
- **패키지에서 도메인을 앱 앞에 둔다**(`{d}.{앱}.{계층}`). 2026-11-13 의 규약이다. 실제로 나뉘는 단위가 앱이고 여러 앱이 함께 쓰는 도메인 모듈이 없다.
- **패키지에 앱 이름을 두지 않는다**(`{d}.{계층}`). 2026-12-03 에 먼저 골랐다가 바꿨다. 앱 모듈 사이에 전체 이름이 같은 클래스가 17개 생긴다(api 와 관리자 사이에 컨트롤러 2·Service 4·응답 8, api 와 worker 사이에 Repository 2·`Battle`).
- **worker 의 겹치는 클래스에 목적이 드러나는 이름을 붙인다.** 앱 이름을 패키지에 두면 필요 없다.
- **front 를 지금 둔다.** 2026-12-02 의 모양이다. 조회 흐름 6개가 front 로 오고 api 의 Service 15개 가운데 8개가 없어져, 이동이 package·import 줄만 바꾸는 변경이 아니게 된다. 앱의 화면이 아직 없다.
- **도메인이 아닌 코드를 `support` 한 곳에 둔다.** `config` 를 따로 두기로 했다.
- **경계 검사와 어긋남 해소를 이동 앞에 둔다.** 지금 패키지로는 도메인을 알 수 없는 파일이 83개라 파일별 대응표 위에 검사를 써야 하고, 옮긴 뒤에는 그것을 버리게 된다.
- **여러 도메인을 합치는 진입 계층은 방향을 세지 않는다.** 지금 DOMAIN.md 의 모양이다. 관계 표로 판정하지 않는 구역이 남는다.
- **renewal 을 player 도메인으로 넓히고 방향을 `brawlstars → player` 로 둔다.** 2026-12-01 에 골랐다가 되돌렸다. 갱신은 brawlstars 의 데이터를 갱신하는 기능이라 brawlstars 와 밀접하다. 어떤 기능이 더해질지 모르는 때에 player 로 넓히는 것은 이르다. 세 앱의 갱신 코드도 brawlstars 를 부르는 방향이다(`54831a97`).
- **renewal 을 brawlstars 의 하위 도메인으로 둔다.** 2026-12-03 에 검토하고 고르지 않았다. 갱신은 여러 일을 차례로 시키는 흐름이고, 갱신 상태의 변경과 brawlstars 데이터의 저장이 한 트랜잭션일 필요가 없다. 갱신 안에 플레이어 통계 같은 일이 더해질 수 있다. brawlstars 는 이미 가장 큰 도메인이다. 고르면 갱신과 관련된 어긋남 3개(§7)가 일 없이 사라지는데, 그것을 얻지 못한다.

2026-12-05 에 버린 것은 다음과 같다.

- **모듈·배포 이름에서도 `core` 를 뺀다.** 모듈 이름은 이미지 저장소, 시크릿, 배포 폴더, 버전 키가 기대는 이름이다. 바꾸면 운영 설정이 함께 바뀌고 얻는 것은 이름뿐이다. `db-core`·`redis-core` 는 바뀌는 줄이 가장 많고 구조에는 영향이 없어 그대로 둔다.
- **한국 날짜 파일을 db-core 에 그대로 둔다.** DB 코드가 아닌 파일이 DB 모듈에 남고, api 의 시계 설정이 db-core 를 import 하는 예외가 생긴다(§4.3).
- **한국 날짜 파일을 core-enum 으로 옮긴다.** enum 도 도메인의 값도 아닌 파일이 들어가, core-enum 이 함께 쓰는 것을 모으는 자리로 넓어진다. 2026-12-05 에 먼저 권했다가 후보를 넓혀 바꿨다.
- **core-enum 의 이름을 넓힌다**(`shared`, `common`, `constants`). 이름과 어긋나는 것은 시즌 계산 2개뿐이다. 패키지까지 바꾸면 import 429줄, 299개 파일이 바뀌고 그중 65개가 db-core·redis-core 다(`54831a97`). 넓은 이름은 도메인 객체나 잡의 조정 값 같은 상수가 모이는 자리가 되기 쉽다. `constants` 는 시즌을 담지 못하고, 배치에서 이미 잡의 조정 값을 가리키는 이름이다.
- **시즌 계산 2개를 core-enum 에서 뺀다.** 경쟁전 시즌은 api 와 배치가 함께 써서, 앱마다 두면 날짜 계산이 두 벌이 된다.
- **한국 날짜 파일의 모듈 이름을 `time` 이나 `date` 로 한다.** `time` 은 용어 사전에 없는 낱말이다. `date` 는 사전의 뜻이 "시각 없는 날"이라 시간대 상수를 담기에 좁다.

그 전에 버린 것 가운데 지금도 해당하는 것은 다음과 같다.

- **패키지만 먼저 옮기고 implement 는 나중에 나눈다.** 같은 파일이 두 번 움직인다.
- **Gradle 모듈까지 도메인 × 역할로 나눈다.** 경계를 컴파일러가 지켜 주지만 모듈이 스무 개 가까이 된다. 모듈을 나누지 않기로 정했다.
- **배치의 `domain` 을 통째로 implement 에 두고 순수한 파일을 목록으로 관리한다.** 2026-11-13 의 안이다. 순수한 파일이 다수라서 목록이 예외가 아니게 되고, implement 가 "외부 요소와 닿는 자리"라는 뜻을 잃는다.
- **하위 패키지 단위로 가른다.** 안의 파일이 모두 순수한 하위 패키지만 `domain` 으로 보는 안이다. 같은 일을 하는 파일이 갈리지 않는 대신 순수한 파일이 implement 에 남는다. 2026-11-23 에 파일 단위를 골랐다.
- **공식 API 연동만 맡는 도메인을 따로 둔다.** 외부와 맞닿는 도메인은 brawlstars 다.
- **배치 잡을 지금처럼 의존으로 세지 않는다.** 방향이 이미 관계 표와 같아 예외가 필요 없다(§5.5).
- **Application 클래스를 루트 패키지에서 옮긴다.** 공용 모듈의 설정이 컴포넌트 스캔에서 빠진다(§2.2).

front 를 둘 때의 모양에 대해 버린 것은 다음과 같다(§6).

- **front 도 다른 도메인을 Service 로만 부른다.** front 의 implement 가 넘겨주기만 하는 계층이 된다.
- **front 에 합친 결과를 담는 타입을 따로 둔다.** 엔드포인트마다 타입이 셋(도메인 결과, 합친 결과, 응답)이 된다.

## 14. 검토에서 확인받을 것

### 14.1 확인받은 것

- **패키지를 도메인 먼저로 옮기고 implement 를 패키지로 둔다**(2026-12-03). 도메인이 계층보다 앞선다는 뜻이고, 그 앞에 앱 이름이 온다.
- **패키지는 `com.imstargg.{앱}.{d}.{계층}` 이다**(§2.1, 2026-12-03). 앱은 `api`, `admin`, `worker`, `batch` 넷이다. 같은 날 먼저 고른 "앱 이름을 두지 않는다"를 바꾼 것이다(§13).
- **순수 도메인 객체는 그것을 쓰는 앱 모듈 안의 `domain` 패키지에 둔다**(§4.1, 2026-12-03). 앱 사이에 함께 쓰는 것은 core-enum 뿐이고 core-domain 모듈은 만들지 않는다. 2026-11-13 의 "core-domain 한 곳"과 2026-11-23 의 "배치의 순수 파일을 core-domain 으로 옮긴다"를 바꾼 것이다.
- **순수하면 `domain`, 엔티티나 외부 응답에 기대면 `implement` 로 파일 단위로 가른다**(§4.2, 2026-11-23. 2026-12-03 에 그대로 두기로 했다).
- **도메인이 아닌 코드는 앱마다 `{앱}.support` 와 `{앱}.config` 둘에 둔다**(§2.3, 2026-12-03). `support` 는 여러 도메인이 함께 쓰는 코드이고 도메인을 import 하지 않는다(2026-12-02). 배치의 support 에 섞인 도메인 코드는 주인 도메인으로 간다(2026-12-02).
- **다른 도메인에 여는 패키지는 `domain` 과 `application` 둘이다**(§5.3, 2026-12-02). 다른 도메인이 부르는 Service 를 위한 패키지를 따로 만들지 않는다.
- **renewal 도메인을 그대로 두고 방향을 `renewal → brawlstars` 로 둔다**(§5.1, 2026-12-03). 갱신 접수, 갱신 상태, 갱신 실행(메시지 수신 포함), 랭킹 플레이어 사전 갱신이 renewal 의 것이다. 플레이어·클럽·전적의 반영, 새로고침, API 점검과 삭제 여부, 공식 API 는 brawlstars 의 것이다. 2026-12-01 의 "renewal 을 player 로 넓히고 `brawlstars → player` 로 둔다"를 되돌린 것이다. player 로 넓히는 것은 지금 하지 않는다. 갱신 실행이 공식 API 를 직접 부르는 것은 brawlstars 에 반영을 맡기고 결과만 받는 것으로 푼다(§7).
- **공식 API 는 brawlstars 가 맡는다**(2026-12-01). 연동만 맡는 도메인은 두지 않는다(§13).
- **statistics 와 operation 은 brawlstars 를 바라본다**(§5.1, 2026-12-01). 외부와 맞닿은 도메인을 다른 도메인이 아예 바라보지 않게 하는 것이 아니라 최대한 바깥에 두는 것이다.
- **배치 잡은 의존으로 센다**(§5.5, 2026-12-01). "Job 구성은 의존으로 세지 않는다"는 예외를 없앤다.
- **여러 도메인을 합치는 컨트롤러·조합기도 관계 표의 방향을 따른다**(§5.4, 2026-12-03). 컨트롤러 3개가 어긋남으로 고정되고, DOMAIN.md 의 '의존으로 세지 않는 코드'에서 core-api 의 `query` 와 core-admin 의 컨트롤러가 빠진다.
- **경계 검사는 패키지 이동과 같은 단계에서 켜고, 어긋남은 그 뒤 단계에서 푼다**(§9, 2026-12-03).
- **front 는 지금 두지 않고, 앱 화면을 설계할 때 정한다**(§6, 2026-12-03). 2026-12-01 의 범위와 2026-12-02 의 "프론트 서버"는 front 를 둘 때의 정의로 남긴다.
- **`core` 는 앱 패키지에서만 뺀다**(§2.1, 2026-12-05). 묶음 폴더 `core/`, 모듈 이름(`core-api` 등), 배포에 쓰는 이름, `db-core`·`redis-core` 는 그대로 둔다(§13).
- **한국 날짜 파일은 `support` 아래 새 모듈로 옮긴다**(§4.3, 2026-12-05). `domain` 패키지는 이 모듈을 import 할 수 있다(§4.1). 모듈은 `support:datetime`, 패키지는 `com.imstargg.support.datetime` 이다.
- **core-enum 은 모듈과 `core.enums` 패키지의 이름을 그대로 둔다**(2026-12-05). 운영 파일 30개 가운데 enum 이 아닌 것은 4개이고, 그중 enum 에 딸리지 않은 것은 시즌 계산 2개다. 이 둘은 지금 자리에 둔다(§13).

### 14.2 이 문서를 쓰며 정한 것

대화에서 확인받지 않았다.

1. **Application 클래스의 자리**(§2.2): 루트 패키지에 그대로 둔다.
2. **core-enum 은 패키지까지 그대로 둔다**(§2.2, §2.4): 2026-11-13 판은 enum 을 주인 도메인의 패키지로 옮겼다. 앱 사이에 함께 쓰는 것이 core-enum 뿐이라 옮기지 않는다.
3. **도메인과 `support` 는 `config` 를 import 하지 않는다**(§2.3): `config` 를 따로 두는 선택지에 붙인 설명에서 온 것이다. 도메인 코드가 지금 가져다 쓰는 설정 파일(캐시 이름, CloudFront 설정, worker 의 스케줄 설정)은 `support` 나 주인 도메인으로 간다.
4. **예외 처리기와 헬스 체크는 `config` 에 둔다**(§2.3): 2026-11-13 판의 `apps` 에 있던 것을 그대로 옮겼다. noguesstoday 는 예외 처리기를 support 모듈에 둔다.
5. **페이지 값 타입 3개는 `api.support` 로, `EnumCodeType` 은 core-enum 에 그대로**(§2.3): core-domain 의 `support.domain` 에 두려던 것이다.
6. **조합기는 `controller` 의 하위 패키지에 두고, 합치는 진입 계층은 다른 도메인의 Service 와 응답 타입을 쓸 수 있다**(§5.3, §5.4): front 를 미루면서 합치는 코드의 자리가 비어 noguesstoday 의 모양을 따랐다. 방향을 따르는 것은 확인받았다(§14.1).
7. **결과 수 누적기의 준비 변경은 이동 단계 앞에 하지 않는다**(§4.2): 갈리는 곳이 두 모듈이 아니라 같은 모듈의 두 패키지가 됐다.
8. **워커의 전투 모델 파일은 `domain` 으로 간다**(§4.2): core-domain 의 클래스와 이름이 겹쳐 옮기지 못하던 예외가 없어졌다.
9. **경계 검사는 `architecture-test` 모듈 하나에 두고 네 앱을 함께 싣는다**(§8).

### 14.3 정하지 않은 것

1. **`support:datetime` 모듈을 만드는 변경을 싣는 때**(§9.1, 2026-12-05): 이동 단계에 싣는가, 그 앞의 준비 변경으로 하는가. package·import 줄만 바꾸는 변경이 아니라는 점은 4번과 같다.
2. **"외부와 밀접한 도메인은 최대한 바깥에 둔다"는 문장을 어떻게 두는가**(§5.1): 2026-12-01 에 확인받은 문장이다. renewal 이 brawlstars 를 바라보게 되면서 관계 표에 이 문장이 적용되는 줄이 없다. 세 도메인이 모두 brawlstars 를 바라본다.
3. **갱신 뒤의 통계 수집을 `renewal → statistics` 관계로 두는가**(§7): 지금은 관계 표에 없는 방향이라 어긋남이다. 갱신을 여러 일을 시키는 흐름으로 보면 관계로 둘 수도 있다.
4. **전투 통계의 이름에서 patch 를 빼는가**(2026-11-30 에 나온 질문): 배치의 `job.statistics.patch`·`domain.statistics.patch` 패키지, 그 안의 클래스 이름, 잡 이름에 붙은 Patch 다. 테이블·엔티티·통계 유형 enum 에는 이미 없다. 빼기로 하면 package·import 줄만 바꾸는 변경이 아니라서 이동 단계에 싣지 않고 그 앞의 준비 변경으로 한다.

### 14.4 front 를 둘 때 정할 것

- front 의 Service 가 다른 도메인의 Service 를 부르는가. 부르지 않게 하면 조회 흐름 6개가 front 로 오고 api 의 Service 15개 가운데 8개가 없어진다(2026-12-02 에 센 것).
- front 가 db-core 를 직접 읽는가. 관리자 쪽 front 의 모양이 여기에 달려 있다. 관리자의 도메인 코드에는 Repository 가 없기 때문이다.
- front 는 읽기만 하는가.
- front 의 패키지 자리. 지금 규약으로는 앱 이름 다음 자리에 온다.

### 14.5 따로 가는 변경: 응답 감싸기

이 문서의 구조와는 따로 가는 변경이고 설계 문서를 따로 쓴다. 2026-12-03 에 확인받은 것은 다음과 같다.

- **응답을 `ApiResponse` 로 감싼다. 성공은 `result`, 오류는 `error` 에 담는다.** 성공만 감싸고 오류는 지금의 표준 형식(ProblemDetail)으로 두는 안은 고르지 않았다. 그 안에 붙인 근거는 오류 본문을 읽는 곳이 없다는 것이었다.
- **목록은 지금의 래퍼를 남겨 `{result:{content:[…]}}` 로 둔다.** `{result:[…]}` 은 고르지 않았다. 더 보기가 있는 목록은 어느 쪽이든 객체라서 래퍼를 남겨야 목록의 모양이 하나다.

패키지 이동과 다른 변경으로 하고 앱이 나오기 전에 한다는 것은 제안에 붙인 조건이고 따로 확인받지 않았다. `error` 의 필드와 전환 순서는 그 변경의 설계 문서에서 정한다.
