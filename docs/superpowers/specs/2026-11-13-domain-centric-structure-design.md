# 도메인 중심 구조 설계 (목표 구조)

- 작성일: 2026-11-13. 2026-12-03 에 이 설계가 지금 필요한지를 다시 검토했고, 그날 정한 것에 맞춰 본문을 다시 썼다. 그 전의 판은 git 이력에 있다(마지막 커밋 `b1fcc91b`)
- 대상: `imstargg-backend` 의 패키지·계층 구조와 그것을 지키는 규칙
- 상태: 목표 구조다. 2026-12-07 에 설계를 승인받았고 구현 전이다. 지금 따를 규칙은 `imstargg-backend/AGENTS.md` 에 있고, 이 문서의 규칙은 단계가 병합될 때 그 문서로 들어간다(§10). 확인받은 것, 이 문서를 쓰며 정한 것, 정하지 않은 것은 §14 에 있다
- 기준 커밋: develop `54831a97`(2026-12-03). 숫자 옆에 커밋을 적은 것은 그 커밋에서 센 것이고, 날짜만 적은 것은 그날의 develop 에서 센 것이다. 모두 이동 단계 문서에서 다시 센다
- 본보기: noguesstoday 의 `noguesstoday-backend/docs/architecture.md`. 다른 점은 §11 에 모았다
- 관련: `docs/superdomain/DOMAIN.md`, `imstargg-backend/AGENTS.md`. [core-domain 모듈 문서](2026-11-13-core-domain-module-design.md)는 하지 않기로 한 옛 1단계다

## 1. 배경

지금 백엔드의 패키지는 계층이 먼저다. `com.imstargg.core.{api,application,domain,…}` 아래에 도메인이 온다. 그래서 한 도메인의 코드가 계층마다 흩어져 있다.

- 도메인 사이의 방향(DOMAIN.md 관계 표)을 검사할 수단이 없다. 모듈이 앱 기준이라 Gradle 의존으로는 도메인 경계가 잡히지 않는다.
- core-api 의 `application` 패키지에는 Service 15개와, DB·캐시·큐에 닿는 클래스 26개가 함께 있다.
- 여러 도메인의 결과를 합쳐 응답을 만드는 코드(`QueryComposer` 2개)의 자리와 방향을 정한 규칙이 없다.
- 워커와 배치의 `domain` 패키지에는 순수한 코드와 엔티티에 묶인 코드가 섞여 있다.

대화에서 정한 것은 여섯 가지다.

1. 패키지를 `com.imstargg.{앱}.{도메인}.{계층}` 으로 바꾼다. Gradle 모듈은 나누지 않는다.
2. noguesstoday 처럼 `implement` 계층을 패키지로 둔다.
3. 순수 도메인 객체는 그것을 쓰는 앱의 `domain` 패키지에 둔다. 앱 사이에 함께 쓰는 것은 core-enum 뿐이다.
4. 도메인이 아닌 코드는 앱마다 `support` 와 `config` 에 둔다.
5. 경계는 테스트로 지킨다. 검사는 패키지를 옮기는 단계에서 켠다.
6. 도메인 밖에서 여러 도메인을 합치는 자리인 `front` 는 지금 두지 않는다. 웹과 앱이 같은 조합을 두 벌로 구현하게 되거나 서버에서 합치는 이점이 확인될 때, 그 조회에 한해 둔다(§6).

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

`com.imstargg.{도메인}` 은 쓰지 않고 비워 둔다. 여러 앱이 함께 싣는 도메인 모듈을 두게 되면 그 모듈이 쓴다(§13).

네 앱 모듈과 지금 있는 공용 모듈은 그대로다. 더해지는 모듈은 둘이다. 한국 날짜 파일을 담는 `support:datetime`(§4.3)과 테스트 전용 `architecture-test`(§8)다. 모듈 이름도 그대로라서 모듈 `core-api` 의 패키지가 `com.imstargg.api` 다. `core` 는 앱 패키지에서만 뺀다(§13). 네 앱 모듈은 서로 의존하지 않는다. 모듈이 도메인 경계를 지켜 주지 않으므로 경계는 테스트로 지킨다(§8).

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
│   ├── brawlstars.{controller, application, implement, domain}
│   ├── …
│   └── config
├── worker                                                core-worker
│   ├── brawlstars.{schedule, application, implement, domain}   consumer 는 renewal 에 있다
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
| `{앱}.support` | 그 앱의 여러 도메인이 함께 쓰는 코드 | api: 목록·페이지 응답 봉투, 오류 어휘(`CoreException` 등), 페이지 값 타입 3개(`OffsetLimit`, `Page`, `Slice`)와 그 변환, 캐시 이름. batch: 알림 발송, 잡 파라미터, QueryDSL·트랜잭션 보조. 관리자에는 지금 여기에 둘 것이 없다 |
| `{앱}.config` | 앱을 구성하는 코드 | 설정 클래스, 예외 처리기, 헬스 체크 |

- `support` 는 도메인을 import 하지 않는다.
- 도메인과 `support` 는 `config` 를 import 하지 않는다. `config` 는 도메인과 `support` 를 import 할 수 있다. `api` 의 `config` 도 JPA, db-core, redis-core 는 import 하지 않는다(§3).
- 지금은 도메인 코드가 `config` 의 파일을 가져다 쓴다. core-api 11개 파일(캐시 이름 8, CloudFront 설정 3), 관리자 4개 파일(CloudFront 설정), worker 2개 파일(스케줄 설정 2개)이다(2026-12-03, `0a665686`). 도메인 코드가 가져다 쓰는 그 설정 파일들은 이동 단계에서 `support` 나 주인 도메인으로 간다. 주인 도메인의 어느 계층에 둘지는 파일별 대응표에서 정한다. 관리자의 것은 `implement` 로 정했다(§3). 네 앱의 `config` 가 도메인 코드를 import 하는 곳은 지금 없다.
- 지금 core-batch 의 `support` 패키지에는 도메인 코드도 섞여 있다(공식 블로그 읽기는 brawlstars, 사전 갱신의 core-api 호출은 renewal, 게임 데이터 공개 리포 읽기는 operation). 이런 파일은 주인 도메인으로 간다.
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
| core-api `core.api.query` | 2 | `api.statistics.controller.query`(§5.4) |
| core-api 의 공용 요청·응답 타입, `core.error`, `core.api.error`, `core.config`, 헬스 체크 | 21 | 앱 구성만 하는 것은 `api.config`, 도메인 코드가 import 하는 것(캐시 이름, 오류 어휘, 응답 봉투 등)은 `api.support` |
| core-worker `consumer`·`schedule`·`application` | 24 | `worker.{d}.{consumer,schedule,application,implement}` |
| core-worker `domain` | 4 | 순수한 1개는 `worker.{d}.domain`, 3개는 `worker.{d}.implement`(§4.2) |
| core-batch `job`·`support` | 80 | `batch.{d}.{job,implement}`, `batch.support`, `batch.config`(헬스 체크 잡 구성 1개) |
| core-batch `domain` | 43 | 순수한 것은 `batch.{d}.domain`, 나머지는 `batch.{d}.implement`(§4.2) |
| core-admin `controller`·`request`·`response`·`application` | 73 | `admin.{d}.{controller,application,implement,domain}` |
| core-worker·core-batch·core-admin 의 `config` | 12 | `{앱}.config`. 도메인 코드가 import 하는 설정 값은 주인 도메인이나 `{앱}.support` |

지금 패키지만으로 도메인을 알 수 없는 파일이 83개 있다(관리자 50, worker 23, 배치 10. 2026-12-03, `0a665686`). 컨트롤러·응답·관리자 루트·배치 `support`·worker 의 하위 패키지처럼 파일마다 도메인을 정해야 하는 것이다. api 의 컨트롤러 10개와 응답 39개도 패키지에 도메인이 없어 파일마다 정해야 하는데, 이 83개에는 들어 있지 않다(`54831a97`). 이동 단계 문서의 대응표에서 정한다.

core-enum 은 옮기지 않는다. 그래서 이동 단계에서는 enum 을 import 하는 줄이 바뀌지 않고, db-core 와 redis-core 에는 바뀌는 줄이 없다. 수집 enum 둘의 타입 이름은 그 앞의 준비 변경에서 바뀐다(§9). 한국 날짜 파일은 이동 단계 앞의 준비 변경에서 옮긴다(§4.3).

## 3. 앱별 계층

| 앱 | 진입 | application | implement | domain |
|---|---|---|---|---|
| `api` | `controller` | Service | Repository, 캐시 래퍼, 엔티티 변환, 메시지 발행, 다른 도메인의 Service 호출 | 조회 모델, 통계 계산 |
| `worker` | `consumer`, `schedule` | Service | 반영·실행 컴포넌트, 엔티티 위에 만든 작업 모델, 외부 API 호출 | 순수한 작업 모델 |
| `batch` | `job` | 지금은 없다 | 스텝이 실행하는 코드(태스크, Reader, Writer), 엔티티를 만드는 집계 보조, 알림 메시지, 외부 라이브러리로 읽는 코드 | 집계·판정 로직 |
| `admin` | `controller` | Service | 전용 Repository, 읽기 컴포넌트, 엔티티에 기대는 보조, 한 도메인만 쓰는 설정 값, 이미지 저장 | 순수한 조회 모델, 이미지 입력 값 |

- **application**: Service 가 있는 자리다. 유스케이스의 흐름을 적는다.
- **implement**: 외부 요소와 닿는 컴포넌트의 자리다. DB, 캐시, 큐, 외부 API, 다른 도메인이 외부 요소다.
- **domain**: 순수 도메인 객체의 자리다(§4).
- **참조 방향**: 진입 → Service → implement → 외부 요소. 한 방향이다. 어느 계층이든 `domain` 을 쓸 수 있다.
  - Service 는 다른 Service 를 부르지 않는다.
  - implement 는 같은 도메인의 Service 를 부르지 않는다. implement 끼리는 부를 수 있다.
  - 진입 계층은 implement 를 부르지 않는다. 배치는 Service 가 없어 `job` 이 implement 를 직접 부른다.
  - application 과 implement 는 진입 계층을 참조하지 않는다.
- **JPA, db-core, redis-core**: `api` 에서는 implement 만 import 한다. `admin`·`worker`·`batch` 는 JPA 와 db-core 를 `domain` 을 뺀 어디서나 쓸 수 있다. redis-core 는 워커에서도 implement 만 import 한다(2026-12-06). 지금 코드가 그렇고, superdomain 컨벤션도 관리자·워커·배치를 예외로 둔다. superdomain 컨벤션은 이 저장소가 쓰는 superdomain 플러그인의 Kotlin·Spring 코딩 컨벤션이고, 저장소 밖에 있다.
- **요청·응답 타입**: `controller` 의 하위 패키지에 둔다. application 과 implement 는 요청·응답 타입을 모른다.
- **공식 API 클라이언트**: 워커의 Service 는 직접 부르지 않는다. implement 가 부른다(2026-12-06). 배치에서도 implement 가 부른다. 공식 API 를 부르는 brawlstars 의 태스크 5개가 implement 로 간다.
- **배치의 `job` 과 implement**: `job` 은 Job 과 Step 을 조립하는 코드다(잡 구성, 태스크릿). 스텝이 실행하는 코드(태스크, Reader, Writer)는 implement 다(2026-12-06). 지금 `job` 패키지의 55개 가운데 도메인의 잡 구성 17개와 태스크릿 1개가 `job` 에 남고, 헬스 체크 잡 구성 1개는 `batch.config` 로 간다(§2.3). 태스크 15개·Writer 5개·Reader 4개가 implement 로 간다. 그 밖의 12개는 파일별 대응표에서 가른다(`54831a97`).
- 도메인과 계층은 필요한 것만 만든다. 계층을 인터페이스로 나누지 않고 구체 클래스를 쓴다. 인터페이스는 같은 호출에 다른 구현을 실제로 넣는 곳에만 둔다(테스트에서 대역으로 바꾸는 외부 시스템, 구현이 여럿인 전략). 값의 종류를 닫힌 집합으로 나누는 `sealed interface` 는 여기에 들지 않는다.

core-api 는 지금 코드가 이미 이 모양이다. Service 15개 가운데 db-core 나 JPA 를 import 하는 것이 없고, Service 가 다른 Service 를 부르는 곳도 없다.

관리자에도 `implement` 와 `domain` 을 둔다(2026-12-06). 관리자의 Service 는 db-core 의 저장소를 직접 쓴다. `application` 패키지의 21개 가운데 업무 Service 가 12개, Service 가 아닌 파일이 7개, 이미지 저장 인터페이스와 그 S3 구현이 2개다(`54831a97`). 뒤의 둘은 이름이 Service 로 끝나지만 업무 Service 가 아니다. 이미지 저장에 걸린 파일은 brawlstars 로 간다(2026-12-06). 쓰는 곳이 brawlstars 의 Service 넷과 그 컨트롤러뿐이고, 같은 Service 들이 쓰는 CloudFront 설정과 같은 규칙이다. 이미지 저장 인터페이스와 S3 구현, 커밋 뒤에 지우는 저장 보조는 `implement` 로, Service 가 받는 이미지 입력 값은 `domain` 으로, 컨트롤러 쪽의 멀티파트 변환은 `controller` 로 간다. Service 가 아닌 나머지 5개 가운데 전용 Repository 2개, 이미지 대상을 읽는 컴포넌트 1개, 엔티티를 이름 표로 바꾸는 보조 함수 1개는 `implement` 로, 순수한 조회 모델 1개는 `domain` 으로 간다. `config` 에 있는 한 도메인 전용 설정 값(CloudFront 설정)도 그 도메인의 `implement` 로 간다. Service 가 아닌 것은 `implement`, 순수하면 `domain` 이라는 api·워커와 같은 규칙이다.

## 4. 도메인 객체의 자리

### 4.1 규칙

1. **순수 도메인 객체는 그것을 쓰는 앱의 `{앱}.{d}.domain` 에 둔다.** 값 타입, 모델, 정책·계산이 해당한다.
2. **`domain` 패키지는 순수 Kotlin 이다.** Kotlin 과 JDK 의 표준 라이브러리, core-enum, `support:datetime`(§4.3), 같은 앱의 `domain` 패키지만 import 한다. 다른 도메인의 `domain` 은 관계 표의 방향 안에서만 쓴다(§5.2).
3. **엔티티나 외부 API 응답을 직접 다루는 코드는 그 앱의 `implement` 에 둔다.** 파일을 가르는 기준은 §4.2 에 있다.
4. **앱 사이에 함께 쓰는 것은 core-enum 뿐이다.** 같은 개념이 두 앱에 필요하면 앱마다 따로 둔다. core-api 의 `Player` 는 조회 모델이고 core-worker 의 `Player` 는 동기화 모델이다. 이름이 같고 패키지로 가른다. 어느 도메인에도 속하지 않는 한국 날짜 파일은 여기에 들지 않고 `support:datetime` 에 둔다(§4.3).
5. **어느 도메인에도 속하지 않는 순수 타입은 그 앱의 `support` 에 둔다.** `domain` 밖의 계층이 쓴다. `domain` 은 자기 앱의 `support` 를 import 하지 않는다(2번). `support:datetime` 모듈은 2번대로 쓸 수 있다. 지금 페이지 값 타입 3개를 쓰는 `domain` 파일은 없다(`54831a97`).

앱마다 두는 이유는 api·worker·batch 의 로직이 서로 달라 함께 쓸 것이 적기 때문이다. core-api 의 도메인 객체 64개를 다른 앱이 쓰는 곳은 없다(2026-12-03).

db-core 에는 한국 날짜 파일 말고도 순수한 정책 파일이 하나 있다. 패치일 등록 기한을 정하는 파일이고, 운영 코드에서는 관리자의 Service 하나가 쓴다(`54831a97`). 이 파일은 옮기지 않는다.

### 4.2 지금 있는 파일이 가는 곳

파일은 하나의 기준으로 갈린다. **db-core, 외부 클라이언트, 외부 라이브러리에 직접 또는 다른 파일을 거쳐 기대면 `implement` 로 가고, 기대지 않으면 `domain` 으로 간다.** 모듈 밖에 열지 않은(`internal`) 타입은 그것을 쓰는 파일을 따라간다. 파일 단위로 가르는 것은 2026-11-23 에 확인받았다.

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
| `statistics` 루트(집계에 쓰는 전투 모델, 봇 판정·감시, 키) | 10 | 1 |
| `statistics.patch`(패치 통계 집계) | 5 | 4 |
| `statistics.ownership`(보유 통계) | 1 | 5 |
| `news`(공식 뉴스) | 2 | 2 |

`statistics.patch` 는 집계기 인터페이스와 순위형 집계기가 `domain` 에, 결과형 집계기 4개가 `implement` 에 놓인다. 같은 일을 하는 다섯이 두 패키지에 갈리는 모양이다. 결과 수 누적기가 엔티티의 임베디드 타입 대신 순수 타입을 내게 하면 다섯이 모두 `domain` 에 모인다. 누적기는 import 한 줄과 메서드 두 개의 시그니처로만 엔티티에 묶여 있다. 갈리는 곳이 같은 모듈의 두 패키지라서 이 변경은 이동 단계 앞에 하지 않고 해소 단계의 항목으로 둔다(§9.2).

워커의 4개 가운데 3개는 엔티티와 외부 응답을 직접 다뤄 `implement` 로 간다. 전투 모델 파일 1개는 외부 의존이 없어 `domain` 으로 간다.

테스트는 운영 코드를 따라 같은 모듈 안에서 움직인다.

### 4.3 한국 날짜 파일

한국 시간대 상수와 날짜 변환 함수를 담은 파일이 db-core 에 있다. 표준 라이브러리만 쓰는 파일이고, 운영 코드 16개 파일이 쓴다(관리자 1, api 3, 배치 7, worker 2, db-core 3. `54831a97`). #89 에서 시간대 정의를 한 곳으로 모은 것이다.

이 파일은 `support` 아래 새 모듈로 옮긴다(2026-12-05). 쓰는 곳이 네 앱의 시계 설정 4, brawlstars 6, statistics 4, operation 2 라서(수집을 brawlstars 로 옮긴 경계로 센 것이다. §5.1) 어느 한 도메인의 것이 아니고, 도메인에 속하지 않는 코드의 자리는 `support` 다(§2.3). db-core 도 이 파일을 쓰므로 앱의 `support` 패키지가 아니라 db-core 가 기댈 수 있는 모듈이어야 한다. db-core 는 이미 `support:logging` 에 기댄다. 모듈은 `support:datetime`, 패키지는 `com.imstargg.support.datetime` 이다. 용어 사전에 있는 낱말(일시)이고 옮겨 갈 파일의 이름과 같다. 이동 단계 앞의 준비 변경으로 먼저 만든다(§9). import 줄은 운영 16개, 테스트 13개 파일에서 바뀐다(`54831a97`).

| | db-core 에 그대로 둔다 | core-enum 으로 옮긴다 | `support` 아래 새 모듈로 옮긴다 |
|---|---|---|---|
| 옮기는 파일 | 없다 | 1개. import 줄이 16개 파일에서 바뀌고 그중 3개가 db-core 다 | 왼쪽과 같고 모듈이 하나 는다(settings, Dockerfile, 고치는 빌드 파일 5개와 새 빌드 파일 1개) |
| 배치의 경쟁전 시즌 캐시 | db-core 에 기대므로 `implement` 로 간다(29와 14) | `domain` 에 남는다(30과 13) | `domain` 이 이 모듈을 import 할 수 있게 두어 `domain` 에 남는다(30과 13) |
| api 의 `config` | 시계 설정이 db-core 를 import 한다. "api 에서 db-core 는 implement 만 import 한다"(§3)에 예외가 하나 생긴다 | 예외가 없다 | 예외가 없다 |
| core-enum | 그대로 | enum 도 도메인의 값도 아닌 파일이 하나 들어간다 | 그대로 |

- `domain` 패키지가 import 할 수 있는 것에 이 모듈이 더해진다(§4.1, §8.2).
- 지금 `support` 의 세 모듈은 기술 설정이다. 순수 Kotlin 규칙 파일을 담는 모듈은 이것이 처음이다.
- 도메인 × 역할로 모듈을 나누는 것(§13)과는 다른 일이다. 네 앱 모듈은 그대로다.

## 5. 도메인 사이

도메인 사이의 규칙은 한 앱 안에서 본다. 네 앱 모듈은 서로 의존하지 않아, 한 앱의 코드가 다른 앱의 코드를 부를 수 없다.

### 5.1 방향

DOMAIN.md 관계 표를 따른다. 넷이다. `renewal → brawlstars`, `renewal → statistics`, `statistics → brawlstars`, `operation → brawlstars`. brawlstars 는 외부(공식 API)와 맞닿은 도메인이고, 나머지 세 도메인이 기대는 도메인이다. 공식 API 는 brawlstars 가 맡는다. 공식 API 에서 받은 것을 저장하는 일도 brawlstars 의 것이다. 플레이어·클럽·전적과, 여러 플레이어에게서 모은 수집 전투가 여기에 든다. 수집은 2026-12-06 에 statistics 에서 옮겨 왔다(§14.1). 그때까지 관계는 `operation → statistics` 를 더해 다섯이었다.

갱신은 renewal 이 접수하고 실행한다. 실행할 때 플레이어·클럽·전적의 반영을 brawlstars 에 맡기고, 삭제 여부와 API 점검을 brawlstars 에 묻는다. 새 전적이 반영되면 플레이어 브롤러 통계의 반영을 statistics 에 맡기고, 갱신이 완료되면 새 전적의 수집을 brawlstars 에 맡긴다. statistics 는 brawlstars 의 수집 전투·전적·보유 브롤러를 읽어 집계한다. operation 은 brawlstars 를 읽기만 하고, 다른 도메인은 operation 에 의존하지 않는다.

2026-12-01 에는 renewal 을 player 도메인으로 넓히고 방향을 `brawlstars → player` 로 두었다. 2026-12-03 에 되돌렸다(§13). 2026-12-01 에 확인받은 "외부와 밀접한 도메인은 최대한 바깥에 둔다"는 문장은 규칙에서 내렸다(2026-12-05). 세 도메인이 모두 brawlstars 를 바라보게 되어 관계 표에 적용되는 줄이 없다. 외부의 영향은 공식 API 를 brawlstars 가 맡는 것으로 줄인다. 다른 도메인이 공식 API 를 직접 부르는 곳은 어긋남으로 남아 있고, brawlstars 가 받아 주는 것으로 푼다(§7, §9.2).

### 5.2 접근하는 방법

| 다른 도메인의 무엇을 | 어디서 | 조건 |
|---|---|---|
| `domain` 의 타입 | 어디서나 | 관계 표의 방향 안에서. 다른 도메인의 객체는 ID 로 가리킨다 |
| Service(`application`) | 자기 implement 에서 | 관계 표에 '동기 호출'이 있는 방향만 |
| Service(`application`), 응답 타입 | 여러 도메인을 합치는 진입 계층에서. Service 는 `controller.query`(하위 포함)에서만, 응답 타입은 `controller`(하위 포함) 어디서나 | Service 는 관계 표에 '동기 호출'이 있는 방향만, 응답 타입은 관계 표의 방향 안에서(§5.4) |
| db-core·redis-core 에 있는 그 도메인의 패키지 | 자기 implement 에서(관리자·워커·배치의 db-core 는 §3 의 예외 범위에서) | 관계 표에 '데이터 읽기'가 있는 방향만. 읽기만 한다 |
| implement, 진입 계층 | 쓸 수 없다 | |

지금 규칙은 "다른 도메인의 데이터가 필요하면 그 도메인의 Repository 를 직접 주입한다"이다. 이 규칙을 위 표로 바꾼다. 앱 안의 Repository 는 도메인의 내부 구현이라 다른 도메인이 쓰지 않는다. 다른 도메인에 일을 시키는 창구는 Service 하나다. db-core·redis-core 의 패키지를 읽는 것만 표의 넷째 줄대로 따로 허용한다.

Service 는 관계 표에 '동기 호출'이 있는 방향에서만 부른다(2026-12-06). 그 방향은 셋이다. `renewal → brawlstars`, `renewal → statistics`, `statistics → brawlstars`. operation 은 다른 도메인의 Service 를 부르지 않고 데이터만 읽는다. 방향만 보면 읽기만 하기로 한 operation 이 다른 도메인의 변경 Service 를 불러도 막지 못한다. 방향은 맞는데 '동기 호출'이 없어서 걸리는 곳은 지금 없다(`54831a97`).

다른 도메인의 데이터는 읽기만 하고, 쓰기는 주인 도메인만 한다. 쓰는 경로 넷에 검사를 둔다(§8.4, 2026-12-05). 저장소·캐시 저장소의 쓰기 메서드, 읽어 온 엔티티의 변경 메서드, QueryDSL 의 update·delete, 문자열 SQL 이다. 앞의 둘은 호출을 보고, 뒤의 둘은 쓰는 파일을 목록으로 고정한다. 뒤의 둘은 쓰는 대상이 바뀌는 것까지 막지 못한다(§8.4).

읽기는 위 표대로 관계 표에 '데이터 읽기'가 있는 방향에서 직접 읽는다(2026-12-05). 주인 도메인이 조회를 열고 그것만 부르게 하는 안은 고르지 않았다(§13). 그렇게 읽는 앱 파일은 17개다(statistics → brawlstars 10, operation → brawlstars 6, renewal → brawlstars 1. `54831a97`). 반대 방향으로 기대는 1개(§7)를 더하면 다른 도메인의 패키지를 import 하는 파일은 18개다(§8.4). 수집을 brawlstars 로 옮기기 전의 경계로는 15개와 4개, 합쳐 19개였다.

### 5.3 공개 패키지

다른 도메인이 볼 수 있는 패키지는 둘이다.

- `{앱}.{d}.domain` 과 그 하위 패키지
- `{앱}.{d}.application` 과 그 하위 패키지

그 밖의 패키지(`implement`, `controller`, `consumer`, `schedule`, `job`)는 다른 도메인이 볼 수 없다. 예외는 응답 타입 하나다. `controller` 아래의 응답 타입은 다른 도메인의 `controller`(하위 포함)에 열린다(§5.4).

### 5.4 여러 도메인을 합치는 진입 계층

여러 도메인의 결과를 합쳐 응답을 만드는 코드는 진입 계층에 둔다. 컨트롤러와, 컨트롤러가 쓰는 조합기(지금의 `QueryComposer`)다. 조합기는 `controller.query` 에 둔다. 조합기는 자기 도메인의 Service 와 다른 도메인의 Service 를 함께 부르고, 컨트롤러는 조합기를 부른다. Service 는 다른 Service 를 부르지 않으므로(§3) 합치는 일을 Service 에 둘 수 없다. noguesstoday 도 이 코드를 컨트롤러 계층의 하위 패키지에 둔다.

합친 응답은 다른 도메인의 응답 타입을 안에 담는다. 그래서 이 계층의 컨트롤러·조합기·응답 타입은 다른 도메인의 응답 타입을 쓸 수 있다. 지금 통계 응답 6개와 조합기 2개가 브롤러 응답을 쓴다(`54831a97`). 지금은 응답 타입이 한 패키지에 모여 있어 이 의존이 import 줄에 보이지 않고, 옮기면 import 줄이 생긴다.

검사는 이 계층을 패키지로 알아본다(2026-12-07). 진입 계층에서는 `controller.query` 와 그 하위의 조합기만 다른 도메인의 Service 를 부른다. 컨트롤러는 다른 도메인의 Service 를 직접 부르지 않고 조합기를 거친다. 다른 도메인의 응답 타입은 `controller` 와 그 하위 어디서나 쓸 수 있다. `consumer`·`schedule`·`job` 에는 이 허용이 없다. 자기 implement 에서 다른 도메인의 Service 를 부르는 것은 §5.2 그대로다. 지금 이 규칙에 걸리는 곳은 없다. core-api 의 컨트롤러 12개와 관리자의 컨트롤러 13개 가운데 다른 도메인의 Service 를 주입받는 것이 없다(`54831a97`).

지금 해당하는 것은 다음과 같다(`54831a97`).

| 앱 | 대상 | 자기 도메인 | 부르는 다른 도메인 | 관계 표 |
|---|---|---|---|---|
| api | 통계 조합기 2개(통계 컨트롤러 2개가 이 조합기를 부른다) | statistics | brawlstars 의 브롤러 Service | 있다(`statistics → brawlstars`) |

**이 코드도 관계 표의 방향을 따른다**(2026-12-03 확인). 위에서 허용한 자리도 관계 표의 방향 안에서만 다른 도메인의 Service 와 응답 타입을 쓴다. Service 는 그 가운데 '동기 호출'이 있는 방향에서만 부른다(§5.2). 도메인 사이의 참조가 모두 관계 표 하나로 판정된다.

- core-api 의 전적·이벤트 컨트롤러와 관리자의 이벤트 모드 컨트롤러는 수집 유형 Service 를 부르고, core-api 의 brawlstars 응답 파일 4개는 수집 유형의 타입을 받는다. 수집 유형이 brawlstars 의 것이 되면서(2026-12-06) 같은 도메인 안의 일이 됐다. 그 전에는 `brawlstars → statistics` 라는 반대 방향이라 컨트롤러 3개와 응답 파일 4개를 어긋남으로 고정하려 했다.
- DOMAIN.md 는 지금 core-api 의 `query` 와 core-admin 의 컨트롤러를 의존으로 세지 않는다. 이동 단계가 병합될 때 '의존으로 세지 않는 코드'에서 그 둘을 뺀다(§10).

### 5.5 배치 잡

배치 잡은 결과를 쓰는 도메인에 둔다. 잡 구성은 `batch.{d}.job` 에, 스텝이 실행하는 코드는 `batch.{d}.implement` 에 둔다(§3). 다른 도메인의 데이터를 읽는 것은 §5.2 를 따른다. 랭킹 플레이어의 사전 갱신 잡은 renewal 의 잡이다. brawlstars 의 랭킹을 읽어 갱신을 요청한다. 지금 패키지도 `job.renewal` 이다.

지금 DOMAIN.md 는 "core-batch 의 Job 구성"을 의존으로 세지 않는다. 이 예외를 없앤다. 잡이 다른 도메인을 읽는 방향을 세어 보면 statistics → brawlstars, renewal → brawlstars, operation → brawlstars 로 관계 표와 같고, 반대 방향은 없다. 앱의 타입을 가져다 쓰는 것에는 반대 방향이 하나 있다. 수집 대상 플레이어 잡이 statistics 의 전투 조립기와 전투 모델을 쓴다(§7). brawlstars 의 이벤트 동기화 파일 2개가 읽는 수집 전투는 brawlstars 의 것이 됐다(2026-12-06).

## 6. front

도메인 밖에서 여러 도메인의 조회를 합쳐 내주는 자리를 이 문서에서 front 라고 부른다. front 는 지금 두지 않는다(2026-12-03. 2026-12-07 에 다시 검토했다). 그때까지 여러 도메인을 합치는 코드는 §5.4 를 따른다.

지금 두지 않는 까닭은 셋이다(`54831a97`).

- core-api 에 관계 표의 방향을 넘는 엔드포인트가 없다. 조합기 2개는 모두 `statistics → brawlstars` 방향 안이다.
- core-api 가 이미 조회 쪽이다. 엔드포인트 36개 가운데 33개가 조회다. 쓰기는 갱신 요청 둘과 피드백 하나다.
- 웹은 Next 서버가 화면에 필요한 호출을 묶는다. 앱은 계획 중이고, 앱의 첫 표시 비용은 재지 못했다.

### 6.1 도메인에 남는 조회

조회의 입력과 집계 기준을 한 도메인이 정하면, 관계 표가 허용하는 방향으로 다른 도메인의 표시 정보를 붙여도 그 도메인의 조회다. 통계 엔드포인트 11개가 그렇다. 9개가 조합기에서 brawlstars 의 브롤러 Service 를 부르지만 모두 statistics 에 남고, 조합기 2개는 `api.statistics.controller.query` 에 둔다(§5.4). front 를 두더라도 옮기지 않는다.

통합 검색도 그 자체로는 front 가 필요하지 않다. 플레이어·클럽·이벤트·브롤러 검색 넷이 모두 brawlstars 의 것이라 brawlstars 에 엔드포인트 하나를 두면 된다. 화면 시안은 브롤러 묶음에 티어와 승률을 함께 보여 준다. 그 둘은 statistics 의 값이다. 통계 조회의 응답은 검색어와 무관하므로, 보여 주기만 할 때는 클라이언트가 통계 조회를 따로 불러 붙인다. 그 열을 둘지는 정해지지 않았다.

### 6.2 다시 여는 조건

아래 가운데 하나가 확인되면 그 조회에 한해 front 를 둔다.

- 웹과 앱이 같은 화면의 첫 응답과 부분 실패 처리를 두 벌로 구현하게 된다.
- 모바일의 첫 표시 시간이나 전송량을 재서, 서버에서 합치는 이점이 확인된다.
- 여러 화면이 같은 검색의 순서와 페이지 규칙을 함께 써야 한다. 통합 검색을 승률이나 티어 순으로 정렬해 페이지를 나누는 경우가 그렇다.

### 6.3 둘 때의 규칙

- **도메인이 아니다.** 고유한 개념과 규칙이 없다. `domain`·`implement`·포트를 두지 않는다. 티어는 statistics 가, 갱신할 수 있는지는 renewal 이 정하고, front 는 그 결과를 모으기만 한다.
- **core-api 안의 패키지 하나다.** 별도 모듈이나 서버로 떼지 않는다. 컨트롤러, 조합기, 응답 타입을 둔다. 관리자·워커·배치에는 두지 않는다.
- **각 도메인의 Service 에 있는 조회 메서드만 부른다.** 다른 도메인의 Repository, db-core, redis-core 를 직접 읽지 않는다.
- **읽기만 한다.** 상태를 바꾸거나 메시지를 내보내지 않는다. 갱신 Service 처럼 조회와 명령이 함께 있는 Service 에서는 조회 메서드만 부른다.
- **도메인은 front 를 import 하지 않는다.** 네 도메인 사이의 관계 표와 §5.2 는 그대로다.
- **검사는 front 를 만드는 변경에 함께 넣는다.** 앱 이름 다음 자리에 오는 이름(§2.1, §8.2)도 그때 고친다.

그때 정할 것은 §14.4 에 있다.

### 6.4 내린 정의

2026-12-01 과 2026-12-02 에 확인받은 정의 가운데 둘을 2026-12-07 에 내렸다.

- "front 에는 두 도메인 이상을 합쳐 응답하는 엔드포인트만 둔다." 이대로면 통계 엔드포인트 11개가 front 9개와 statistics 2개로 갈린다.
- "front 는 다른 도메인의 Repository 를 직접 참조한다." 플레이어 검색의 태그·이름 분기나 통계의 캐시 경로를 front 에서 다시 구현하게 된다.

"front 는 도메인이 아니다"는 그대로다. 2026-12-02 에 적었던 front 의 계층과 규칙, front 를 만드는 단계는 git 이력의 옛 판에 있다(그 판의 §6.3, §9.2).

## 7. 지금 코드에서 규칙과 어긋나는 곳

이동 단계는 코드를 고치지 않고 옮기기만 한다. 그래서 아래 항목은 이동 단계에서 '알려진 위반'으로 고정하고(§8.3) 해소 단계에서 푼다. 목록은 이동 단계 문서에서 테스트를 실제로 돌려 다시 뽑는다. 이 표는 지금까지 찾은 것이고 전부라는 보장이 없다. 2026-12-06 에 외부 검토에서 찾은 줄을 더했고, 수집을 brawlstars 로 옮기면서 없어진 줄을 뺐다.

| 어긋나는 곳 | 어긋나는 규칙 |
|---|---|
| core-api 의 갱신 Service(renewal)가 brawlstars 의 Repository 3개를 직접 주입받는다(삭제 여부·점검 확인) | 다른 도메인은 Service 로, implement 에서만. 방향은 관계 표와 같다. 해소(2026-12-09, [해소 4번](2026-12-09-resolution-renewal-design.md)) |
| 워커의 갱신 실행 Service 2개(renewal)가 brawlstars 의 점검 확인·점검 등록·반영·삭제 표시 컴포넌트를 직접 부른다 | 다른 도메인은 Service 로, implement 에서만. 방향은 관계 표와 같다. 해소(2026-12-09, [해소 4번](2026-12-09-resolution-renewal-design.md)) |
| 워커의 갱신 실행 Service 2개(renewal)가 공식 API 를 직접 부르고 그 응답으로 갱신 상태를 정한다 | 공식 API 는 brawlstars 가 맡는다. brawlstars 에 반영을 맡기고 결과만 받게 한다(DOMAIN.md 어긋남 2). 해소(2026-12-09, [해소 4번](2026-12-09-resolution-renewal-design.md)) |
| 배치의 브롤러·모드 감지 태스크 2개(operation)가 공식 API 를 직접 부른다 | 공식 API 는 brawlstars 가 맡는다. brawlstars 가 게임의 브롤러·모드 목록을 받아 두고 operation 은 그것을 읽게 한다(DOMAIN.md 어긋남 3). 해소(2026-12-09, [해소 5번](2026-12-09-resolution-detection-lists-design.md)) |
| 워커의 플레이어 갱신 실행 Service(renewal)가 brawlstars 의 수집 컴포넌트를 직접 부른다 | 다른 도메인은 Service 로, implement 에서만. 방향은 관계 표와 같다. 해소(2026-12-09, [해소 4번](2026-12-09-resolution-renewal-design.md)) |
| 워커의 플레이어 반영 컴포넌트가 statistics 의 캐시를 지운다 | 방향. DOMAIN.md 어긋남 1. 쓰기의 주인(§8.4)에도 걸린다. renewal 의 갱신 실행이 반영 뒤에 statistics 에 맡기게 한다. 해소(2026-12-09, [해소 4번](2026-12-09-resolution-renewal-design.md)) |
| 워커의 플레이어 갱신 실행 Service(renewal)가 brawlstars 의 전투 생성 코드를 직접 만든다 | 다른 도메인의 implement 는 쓸 수 없다(§5.2). 공식 API 직접 호출을 풀면 함께 없어진다(§9.2). 해소(2026-12-09, [해소 4번](2026-12-09-resolution-renewal-design.md)) |
| 워커의 brawlstars Service 2개(플레이어 새로고침, 전투 수집)가 공식 API 클라이언트를 직접 부른다 | 워커의 Service 는 공식 API 클라이언트를 직접 부르지 않는다(§3). renewal 의 직접 호출을 풀 때 생기는 컴포넌트를 쓰게 한다(§9.2). 해소(2026-12-09, [해소 4번](2026-12-09-resolution-renewal-design.md)) |
| 워커의 스케줄러 1개(수집 유형 다시 읽기)가 Service 가 아닌 컴포넌트를 직접 부른다 | 진입 계층은 implement 를 부르지 않는다(§3). 해소(2026-12-09, [해소 1번](2026-12-09-resolution-small-three-design.md)) |
| 배치의 operation 잡 구성 2개(브롤러·모드 감지)가 brawlstars 의 `job` 에 있는 공식 API 태스크릿을 직접 만든다 | 다른 도메인의 진입 계층은 쓸 수 없다(§5.2). 공식 API 직접 호출을 풀면 함께 없어진다(§9.2). 해소(2026-12-09, [해소 5번](2026-12-09-resolution-detection-lists-design.md)) |
| 배치의 operation 태스크 3개와 Writer 1개가 잡 구성의 상수(잡 이름)를 쓴다 | application 과 implement 는 진입 계층을 import 하지 않는다(§3, §8.2). 태스크와 Writer 를 implement 로 보내면서 생긴다(2026-12-06). 해소(2026-12-09, [해소 1번](2026-12-09-resolution-small-three-design.md)) |
| 관리자의 이미지 컨트롤러가 이미지 대상을 읽는 컴포넌트의 상수를 읽는다 | 진입 계층은 implement 를 import 하지 않는다(§3, §8.2). 관리자에 implement 를 두면서 생긴다(2026-12-06). 해소(2026-12-09, [해소 1번](2026-12-09-resolution-small-three-design.md)) |
| 관리자의 Service 12개 가운데 10개가 응답 타입을 import 한다. 그중 4개는 요청 타입도 import 한다 | application 은 진입 계층을 import 하지 않는다(§3, §8.2). 관리자를 예외로 두지 않고 고정한다(2026-12-06). 해소(2026-12-09, [해소 3번](2026-12-09-resolution-admin-service-boundary-design.md)) |
| 배치의 패치 집계 정의 파일이 잡 구성의 잡 이름 상수를 쓴다. 이 파일이 implement 로 가면 위반이다. 자리는 파일별 대응표에서 정한다 | application 과 implement 는 진입 계층을 import 하지 않는다(§3, §8.2). 2026-12-06 에 찾은 후보다 |
| 배치의 수집 대상 플레이어 잡(brawlstars)이 statistics 의 전투 조립기와 전투 모델을 쓴다. 잡 구성이 조립기를 주입받고 Writer 가 전투 모델에서 태그를 꺼낸다 | 방향. 관계 표에 `brawlstars → statistics` 가 없다. 수집 쪽이 태그를 직접 읽게 한다(§9.2). 2026-12-06 의 외부 검토에서 찾았다. 해소(2026-12-09, [해소 2번](2026-12-09-resolution-collection-player-tags-design.md)) |

## 8. 경계를 지키는 테스트

테스트 전용 모듈 `architecture-test` 에 둔다. 이동 단계에서 만든다. 네 앱 모듈을 테스트 클래스패스에 싣는다. 앱 이름이 패키지 맨 앞에 있어서 네 앱을 함께 실어도 전체 이름이 같은 클래스가 없다. 도메인 사이는 Spring Modulith 가, 도메인 안과 소스 수준은 Konsist 가 맡는다. 같은 규칙을 두 도구에 두지 않는다. 쓰기의 주인 검사의 도구는 정하지 않았다(§8.4). 지금 백엔드에는 구조를 검사하는 도구가 없다.

### 8.1 도메인 사이: Spring Modulith

- **모듈**: 앱마다 `com.imstargg.{앱}` 바로 아래 패키지 가운데 `support` 와 `config` 를 뺀 것이다. 네 앱을 각각 본다. 네 앱의 Application 클래스가 모두 `com.imstargg` 에 있어(§2.2) Application 클래스로는 앱을 가를 수 없다. 앱별 패키지 이름(`com.imstargg.{앱}`)으로 읽어야 하고, 그렇게 읽는 방법은 이동 단계의 첫 일로 확인한다(§9.1).
- **공개 패키지**: §5.3. Modulith 는 기본으로 모듈의 루트 패키지만 다른 모듈에 연다. `domain`·`application` 과 응답 타입의 패키지는 테스트 쪽 설정으로 연다(2026-12-06). 운영 코드에는 표시를 달지 않는다. 응답 타입의 패키지는 이름을 붙여 따로 열고, 쓸 수 있는 도메인은 관계 표대로 정한다. 쓰는 자리를 `controller`(하위 포함)로 좁히는 일은 Konsist 가 한다(§8.2).
- **검사**
  - 코드의 도메인 사이 의존이 허용 관계 안에 있다. 허용 관계는 DOMAIN.md 관계 표를 테스트에 한 번 옮겨 적고 네 앱에 같이 쓴다. 방향마다 방식(동기 호출, 데이터 읽기)도 함께 옮겨 적는다. 방식에 따른 검사는 Konsist 가 한다(§8.2).
  - 코드의 도메인마다 허용 관계가 선언돼 있다.
  - 다른 도메인은 공개 패키지로만 접근한다.
- Modulith 의 `verify()`(순환과 비공개 패키지 접근을 한 번에 본다)는 해소 단계의 끝에 켠다. `verify()` 는 위반이 하나라도 있으면 실패한다. Modulith 는 위반을 꺼내 걸러 낸 뒤 남은 것만 실패시키는 방법도 준다(`detectViolations()`). 알려진 위반(§7)이 남아 있는 동안은 위반을 꺼내 목록과 대조하는 방식으로 돌린다(§8.3). 2026-12-09 에 고정 목록이 비어 앱마다 `verify()` 를 켰다.
- Modulith 는 `infrastructure` 를 보지 않는다. db-core·redis-core 를 거치는 의존은 Konsist 가 본다.
- 기본으로 열리는 범위, 테스트 쪽 설정으로 이름 붙인 공개 범위를 정하는 방법, 위반을 꺼내 거르는 방법은 2026-12-06 에 공식 문서로 확인한 것이다. 패키지 이름을 받아 모듈을 읽는 방법이 있다는 것은 2026-12-07 에 공식 문서와 소스로 확인했다. 그 방법이 이 저장소에서 네 앱을 가르는지, 이 저장소의 버전 조합(Spring Boot 4.1.2, Kotlin 2.3.21, Java 25, Gradle 9.9.1)에서 도는지는 확인하지 않았다. 이동 단계의 첫 일로 확인한다(§9.1).

### 8.2 도메인 안과 소스 수준: Konsist

| 검사 | 내용 |
|---|---|
| 앱 이름 다음 자리 | 도메인 이름, `support`, `config` 만 온다 |
| `domain` 의 순수성 | `domain` 패키지는 Kotlin 과 JDK 의 표준 라이브러리, core-enum, `support:datetime`, 같은 앱의 `domain` 패키지만 import 한다 |
| JPA 의 자리 | `api` 에서 JPA, db-core, redis-core 는 implement 만 import 한다. 워커에서 redis-core 는 implement 만 import 한다 |
| 계층 방향 | Service 는 다른 Service 를, implement 는 같은 도메인의 Service 를, 진입 계층은 implement 를 import 하지 않는다(배치의 `job` 은 뺀다). application 과 implement 는 진입 계층(`controller`, `consumer`, `schedule`, `job`)을 import 하지 않는다. Service 는 `{앱}.{도메인}.application` 패키지의 클래스로 판정한다. 이름이나 `@Service` 로 판정하지 않는다. 다른 Service 를 쓰는지는 import 가 아니라 주입받는 타입으로 본다. 같은 패키지의 Service 는 import 없이 쓸 수 있다 |
| 다른 도메인의 Service | 다른 도메인의 `application` 은 implement 와 `controller.query`(하위 포함)에서만, 관계 표에 '동기 호출'이 있는 방향으로만 import 한다 |
| 데이터의 주인 | `{d}` 의 코드는 db-core·redis-core 의 `{d}` 패키지와, 관계 표에 '데이터 읽기'가 있는 도메인의 패키지만 import 한다 |
| 응답 타입 | 다른 도메인의 `controller` 는 `controller`(하위 포함)에서만, 응답 타입에 한해 import 한다 |
| 공식 API | 공식 API 클라이언트(`brawlstars-client`)는 brawlstars 의 코드만 import 한다. 워커와 배치에서는 brawlstars 의 implement 만 import 한다 |
| support | `support` 는 도메인을 import 하지 않는다 |
| config | 도메인과 `support` 는 `config` 를 import 하지 않는다 |

모두 이동 단계에서 들어온다. db-core 의 수집 패키지(`statistics.battle` 과 수집 유형)는 준비 변경에서 brawlstars 아래로 옮기므로(§9) '데이터의 주인' 검사에 예외가 없다.

### 8.3 알려진 위반을 고정하는 방법

- 위반마다 (규칙, 출발 파일 → 대상 타입)을 테스트 안의 목록에 적고, 이유를 주석으로 단다. 쓰기의 주인 검사(§8.4)의 위반은 부르는 메서드까지 적는다(2026-12-06).
- 대상을 패키지로 적으면 이미 걸린 파일이 같은 패키지의 다른 타입을 더 써도 목록이 그대로라 잡히지 않는다. core-api 의 갱신 Service 가 주입받는 brawlstars 의 Repository 3개가 한 패키지에 있다(`54831a97`).
- 목록에 없는 위반이 생기면 실패한다.
- 목록에 있는데 코드에서 사라진 항목이 있어도 실패한다. 목록이 줄어들기만 하게 하려는 것이다.
- Konsist 에는 위반을 고정하는 기능이 없어 테스트가 목록과 직접 대조한다. Modulith 쪽에서 의존을 출발 파일과 대상 타입으로 꺼내는 방법과 도구의 버전은 이동 단계의 첫 일로 확인한다(§9.1). noguesstoday 의 `architecture-test` 소스와 Modulith 문서를 본다.

### 8.4 쓰기의 주인

다른 도메인의 데이터에 쓰지 못하게 하는 검사다(§5.2). §8.2 의 '데이터의 주인'은 import 만 봐서 읽기와 쓰기를 가르지 못하므로 따로 둔다.

| 쓰는 경로 | 검사 | 지금 걸리는 곳 |
|---|---|---|
| 저장소·캐시 저장소의 쓰기 메서드 | `{d}` 의 코드는 다른 도메인의 저장소·캐시 저장소에서 조회 메서드만 부른다 | 1곳. §7 의 캐시 지우기다. 해소(2026-12-09, [해소 4번](2026-12-09-resolution-renewal-design.md)) |
| 읽어 온 엔티티의 변경 메서드 | `{d}` 의 코드는 다른 도메인의 엔티티에서 값을 읽기만 한다 | 없다 |
| QueryDSL 의 update·delete | 쓰는 파일을 목록으로 고정한다 | 앱 코드에서 찾지 못했다 |
| 문자열 SQL | 쓰는 파일을 목록으로 고정한다 | 3개 파일(배치 2, db-core 1). brawlstars 의 것이 2개(수집 전투의 팀원 행 저장, 파티션 관리 잡), statistics 의 것이 1개(패치 통계 쓰기)이고, 모두 자기 테이블에 쓴다. 2026-12-07 에 다시 찾으니 db-core 의 잠금 템플릿도 문자열 SQL 을 쓴다. 테이블에 쓰지 않고 잠금 함수를 부르는 파일이고 어느 도메인의 것도 아니다. 목록에 넣을지는 이동 단계 문서에서 정한다 |

- 지금 걸리는 곳의 앞 두 줄은 다른 도메인의 db-core·redis-core 패키지를 import 하는 앱 파일 19개를 읽어 센 것이다(2026-12-05, `54831a97`). 수집을 brawlstars 로 옮긴 경계로는 18개이고(§5.2) 걸리는 곳은 그대로다. 뒤 두 줄은 앱과 db-core 의 운영 코드를 낱말로 찾은 것이다. 목록은 이동 단계에서 검사를 돌려 다시 뽑는다.
- 이동 단계에서 들어온다. 위반은 §8.3 의 방법으로 고정한다.
- 앞의 두 검사는 호출 대상을 봐야 한다. Modulith 와 Konsist 로 되는지, 바이트코드를 읽는 검사가 따로 필요한지는 이동 단계의 첫 일로 실제로 돌려 확인한다(§9.1). 되지 않는 경로는 그 검사에 한해 도구를 바꾼다.
- 뒤의 둘은 쓰는 대상을 코드만 보고 가릴 수 없어서 파일 목록으로 둔다.
- 문자열 SQL 의 파일 목록은 쓰는 테이블이 바뀌는 것까지 막지 못한다. 패치 통계를 쓰는 파일은 테이블 이름을 다른 파일에서 받아 문장을 만든다. 파티션 관리 잡은 DB 함수를 부르고, 파티션을 만들고 옮기고 지우는 일은 그 함수 안에서 일어난다(`54831a97`). 목록의 파일이 그대로여도 이름을 넘기는 파일이나 함수의 정의가 바뀌면 쓰는 대상이 바뀐다. 이 한계를 메우는 방법은 정하지 않았다.
- 다른 도메인에 조회용 타입만 열고 불변 값을 돌려주는 방법은 쓰지 않는다. 주인 도메인이 연 조회로만 읽는 안과 같은 쪽이고, 그 안은 고르지 않았다(§13).

## 9. 단계

| 단계 | 내용 | 운영 코드가 바뀌는가 | 문서 |
|---|---|---|---|
| 이동 | 패키지를 §2 의 모양으로 옮기고 계층을 §3 의 모양으로 나눈다. 경계 검사를 켜고 그때의 어긋남을 고정한다 | package·import 줄, 캐시 키 버전, 주석 세 줄만(§9.1) | 따로 쓴다 |
| 해소 | 알려진 위반을 모두 푼다. 이동에 이어서 하고, 고정 목록이 비어 검사를 예외 없이 켜면 끝난다. 항목마다 따로 한다 | 바뀐다 | 항목마다 쓴다 |

이동 단계 앞에 준비 변경이 둘 있다. 하나는 `support:datetime` 모듈을 만들고 한국 날짜 파일을 옮기는 것이다(§4.3, 2026-12-05). 다른 하나는 수집 쪽 코드의 이름을 바꾸는 것이다(2026-12-06). 클래스 이름과 db-core 의 패키지를 바꾸고 DB 는 건드리지 않는다. core-enum 의 수집 enum 둘은 타입 이름만 바꾼다. 상수 이름과 자리(core-enum), 안에 든 값은 그대로 둔다. DB 와 관리자의 요청·응답에는 상수 이름이 나간다. 이 둘을 import 하는 파일은 운영 14개, 테스트 24개, 테스트 픽스처 1개다(`54831a97`). 테이블 이름은 그 뒤에 따로 바꾼다(§9.2). 전투 통계의 이름에서 patch 를 빼기로 하면 그것도 준비 변경이다(§14.3).

수집 쪽에는 코드 밖에서 기대는 이름이 있다(2026-12-07). 이름마다 바꾸는 때를 가른다.

| 이름 | 바꾸는 때 | 함께 맞출 것 |
|---|---|---|
| 잡 이름 `statsPlayerSyncJob` | 테이블 이름을 바꿀 때. 그때까지 그대로 둔다 | 운영 CronJob 의 `--job.name`, 실패 알림의 제목, 릴리스 노트, 통계 전투 데이터 전략 문서 |
| 배포 값의 CronJob 항목 이름 `stats-player-sync` | 잡 이름과 함께 | 파드 이름. 로그에서 파드 이름으로 잡의 실행을 찾는다 |
| 같은 잡의 스텝 2개, Reader 2개, 날짜 파라미터 빈의 이름 | 준비 변경 | 없다. 잡 저장소가 메모리 기반이라 프로세스 밖에 남지 않는다 |
| 워커의 설정 키 `app.schedule.stats-battle.*`, `app.schedule.stats-event-mode-reload.*` | 준비 변경 | `application.yml` 의 프로필별 값, 설정 클래스, 스케줄러 2개를 한 변경에서. 이 키를 예로 든 공식 API 클라이언트의 README |
| 관리자 API 의 경로 `…/stats-type` 와 응답 필드 `statsType` | 준비 변경 | 관리자 프런트엔드의 파일 4개를 한 변경에서 |
| 캐시 이름 `statsEventMode`, 스레드 이름의 머리글 `stats-battle-` | 준비 변경. 먼저 이 이름을 쓰는 알림 규칙과 대시보드가 있는지 본다 | 있으면 함께 고친다. 캐시 이름은 지표의 태그로 나가고 있다. 알림 규칙은 다른 저장소에 있어 이 문서를 쓰며 보지 못했다 |

잡 이름을 바꿀 때는 둘 가운데 하나로 한다. CronJob 의 새 실행을 멈추고, 돌고 있는 잡이 끝난 뒤 테이블·이미지·배포 값을 맞춰 다시 켠다. 또는 옛 이름의 잡과 새 이름의 잡을 함께 둔 판을 먼저 내보낸 뒤 배포 값을 바꾼다. 빈에 별칭을 다는 것으로는 되지 않는다. 실행할 잡은 잡의 이름으로 고른다(Spring Boot 4.1.2 의 소스에서 확인했다). 순서는 테이블 이름을 바꾸는 문서에서 정한다.

front 는 단계가 아니다. 다시 여는 조건이 확인될 때 그 조회에 한해 둔다(§6). 응답을 감싸는 변경은 이 문서의 단계가 아니고 따로 간다(§14.5).

### 9.1 이동 단계의 성격

- **파일을 옮기기 전에 검사 도구부터 확인한다**(2026-12-07). 이동 단계의 첫 일로 `architecture-test` 에 작은 예제를 두고 아래 여섯을 이 저장소의 버전 조합(Spring Boot 4.1.2, Kotlin 2.3.21, Java 25, Gradle 9.9.1)에서 돌린다. 여섯이 통과한 뒤에 운영 파일을 옮긴다. 통과하지 못한 검사는 그 검사에 한해 도구를 바꾸고, 바꾼 도구도 같은 예제를 통과해야 한다. 예제는 회귀 검사로 남긴다.
  1. 네 앱을 한 테스트 클래스패스에 싣고 컴파일과 두 도구의 검사가 돈다.
  2. `com.imstargg.{앱}` 별로 읽어, 다른 앱에 있는 같은 이름의 도메인을 구분하고 `support`·`config` 를 뺀다.
  3. 운영 코드에 표시를 달지 않고 `domain`·`application`·응답 타입의 허용된 참조가 통과한다. 반대 방향, 다른 도메인의 implement·요청 타입, '동기 호출'이 없는 방향의 Service, implement 와 `controller.query`(하위 포함) 밖에서 부르는 다른 도메인의 Service, `controller`(하위 포함) 밖에서 쓰는 다른 도메인의 응답 타입은 각각 실패한다.
  4. 한 파일이 같은 패키지의 두 타입을 쓰면 (규칙, 출발 파일, 대상 타입) 두 건이 나온다. 목록과 같으면 통과하고, 새 위반과 사라진 항목은 각각 실패한다.
  5. 허용된 조회는 통과하고, 다른 도메인의 저장소 쓰기(저장·삭제)·캐시 지우기·읽어 온 엔티티의 변경은 대상 타입과 메서드까지 짚어 실패한다.
  6. QueryDSL 의 update·delete 와 문자열 SQL 은 목록에 있는 파일이면 통과하고 새 파일이면 실패한다.
- **운영 코드는 옮기기만 한다.** 고치는 줄은 `package` 줄과 `import` 줄이다. 같은 패키지에 있던 파일이 다른 패키지로 갈라지면 import 줄이 새로 생긴다. 테스트 전용 모듈 `architecture-test` 를 더하는 것은 이 단계의 일이다(§8). 이 모듈도 settings 와 Dockerfile 을 바꾼다. Dockerfile 은 모듈마다 빌드 파일을 먼저 복사한 뒤 Gradle 을 돌리고, Gradle 9 는 settings 에 든 모듈의 폴더가 없으면 실패한다(래퍼는 9.9.1 이다). `support:datetime` 모듈을 만드는 것은 여기에 들지 않는다. 운영 파일이 모듈을 넘어 옮겨지고 네 앱과 db-core 의 import 가 한 번에 바뀌므로 이동 단계 앞의 준비 변경으로 한다(§9). 그때도 settings, Dockerfile, 빌드 파일 6개(고치는 5개와 새 1개)가 바뀐다.
- **수집 쪽 코드는 바뀐 이름으로 옮긴다.** 준비 변경에서 클래스 이름과 db-core 의 패키지가 먼저 바뀐다(§9). db-core 의 수집 패키지는 이동 단계가 시작할 때 이미 brawlstars 아래에 있다.
- **모듈을 넘는 파일이 없다.** 한국 날짜 파일은 준비 변경에서 먼저 `support:datetime` 으로 간다(§4.3).
- **앱 모듈마다 따로 할 수 있다.** 네 앱은 서로 의존하지 않고, core-enum·db-core·redis-core 는 바뀌지 않는다. 한 번에 할지 앱별로 나눌지는 이동 단계 문서에서 정한다.
- **규칙 위반은 고치지 않고 고정한다**(§7, §8.3).
- **운영 코드에서 `package`·`import` 줄 밖에 고치는 것은 둘이다.** 캐시 키 버전과, 주석이 전체 이름으로 가리키는 세 줄이다(아래). Redis 통계 캐시는 값과 함께 클래스 이름을 저장한다. 패키지가 바뀌면 저장된 이름이 맞지 않으므로 Redis 에 저장하는 통계 조회 6개의 캐시 키 버전을 올린다. 그 키 6개를 값으로 고정한 테스트 1개도 함께 고친다.
- 대상은 네 앱의 Kotlin 파일 609개(운영 425, 테스트 184. `54831a97`) 가운데 596개다. 루트 패키지에 있는 13개(Application 4, 테스트 9)는 옮기지 않는다.
- 옮긴 뒤에 전체 이름이 겹치는 클래스가 없다.
- 바뀌는 패키지 이름을 `package`·`import` 줄 밖에서 쓰는 곳은 넷이다(`54831a97`). 관리자의 이미지 정리 로거 이름 하나는 그대로 둔다. 주석이 전체 이름으로 가리키는 세 줄은 함께 고친다. 설정 파일에는 없다.

이동 단계 문서에서 정할 것은 다음과 같다.

- 파일별 대응표. 컨트롤러·응답·관리자 루트·배치 `support`·worker 의 하위 패키지처럼 파일마다 도메인을 정해야 하는 것과, `config` 에서 `support` 나 주인 도메인으로 갈 파일이 들어간다. 응답 타입의 패키지 모양도 여기서 정한다. 지금 core-api 의 응답은 `controller.v1.response` 에 있고, 옮긴 뒤 `v1` 을 남길지를 정하지 않았다(2026-12-07). 검사는 `controller` 아래에서 마지막 마디가 `response` 인 패키지를 응답 타입의 패키지로 본다.
- 로거 이름이 바뀌어 영향을 받는 로그 알림과 대시보드.
- 진행 중인 브랜치와의 충돌. 한 번에 할지 앱별로 나눌지도 여기서 정한다.
- 위의 여섯 확인에서 정해지는 것. `architecture-test` 가 네 앱 모듈을 읽는 방법, 테스트 쪽 설정으로 공개 패키지를 여는 방법(§8.1), Modulith 에서 의존을 출발 파일과 대상 타입으로 꺼내는 방법과 도구의 버전(§8.3), 쓰기의 주인 검사를 호출 단위로 돌리는 방법(§8.4)이다. 통과하지 못한 것은 같은 예제를 통과하는 방법을 찾은 뒤에 운영 파일을 옮긴다.

넷은 2026-12-07 에 정했다. 이동 단계 문서는 [이동 단계 계획](../plans/2026-12-07-move-phase.md)과 그 대응표다. `v1` 은 빼고, PR 하나에 앱마다 커밋을 나누고, 로거 이름에 걸린 알림·대시보드는 없다. 수집 쪽 코드는 `{앱}.brawlstars.{계층}.collection` 에 둔다. 여섯 확인의 결과는 `imstargg-backend/architecture-test/README.md` 에 있다.

### 9.2 해소 단계의 항목

해소 단계는 끝이 있다(2026-12-06). §8 의 검사가 네 앱에서 모두 돌고, 고정 목록이 비고, 앱마다 `verify()` 가 통과하면 끝난다. `verify()` 가 보는 것은 순환과 비공개 패키지 접근이다. 관계 표의 방향, 계층, 쓰기의 주인은 따로 쓴 검사가 본다(§8.1, §8.2, §8.4). 검사가 보지 못하는 것은 이 끝 조건 밖에 남는다. 문자열 SQL 이 쓰는 대상이 바뀌는 것, DB 함수 안의 쓰기, 설정 문자열과 잡 이름처럼 코드 밖과 맺은 약속이다. 이동에 이어서 아래 다섯을 차례로 푼다. 2026-12-09 에 다섯을 모두 풀어 끝 조건을 채웠다(고정 목록 셋이 비고, 네 앱의 `verify()` 가 통과한다).

1. 작은 것 셋: 워커의 스케줄러가 컴포넌트를 직접 부르는 것, 배치의 태스크와 Writer 가 잡 이름 상수를 쓰는 것, 관리자의 컨트롤러가 implement 의 상수를 읽는 것. 해소(2026-12-09, [해소 1번](2026-12-09-resolution-small-three-design.md)).
2. 수집 대상 플레이어 잡: 수집 전투에서 태그를 직접 읽고, statistics 의 전투 조립기와 전투 모델을 쓰지 않는다. 지금처럼 문서 행의 팀 정보와 팀원 행 양쪽에서 태그를 읽고, 없는 태그만 등록한다. 해소(2026-12-09, [해소 2번](2026-12-09-resolution-collection-player-tags-design.md)).
3. 관리자의 Service 가 요청·응답 타입을 쓰는 것. 해소(2026-12-09, [해소 3번](2026-12-09-resolution-admin-service-boundary-design.md)).
4. 갱신 묶음: api 와 워커의 갱신이 brawlstars 를 Service 로만 부르고, 공식 API 호출과 통계 캐시 삭제의 자리를 옮긴다(§7 의 일곱 줄). 해소(2026-12-09, [해소 4번](2026-12-09-resolution-renewal-design.md)).
5. 배치 감지 묶음: brawlstars 가 게임의 브롤러·모드 목록을 받아 두고 operation 이 읽는다(§7 의 두 줄). 해소(2026-12-09, [해소 5번](2026-12-09-resolution-detection-lists-design.md))

검사를 켰을 때 §7 에 없는 위반이 나오면 이 다섯 가운데 하나에 넣거나 항목을 더한다. 흩어진 규칙을 모으는 일, 테이블 이름, frontend 의 타입 사용은 이 끝 조건에 들지 않는다.

- §7 의 알려진 위반.
- 그 가운데 다른 도메인의 공식 API 직접 호출 4개는 brawlstars 가 받아 주는 것으로 푼다. renewal 의 목표는 2026-12-03 에, operation 의 목표는 2026-12-06 에 정했다. 전투 수집이 부르던 1개는 수집이 brawlstars 로 가면서 다른 도메인의 호출이 아니게 됐다.
  - 워커의 renewal 2개는 brawlstars 에 반영을 맡기고 결과만 받는다. renewal 에는 갱신 상태를 바꾸는 일이 남는다. 해소(2026-12-09, [해소 4번](2026-12-09-resolution-renewal-design.md)).
  - 워커의 brawlstars Service 2개(플레이어 새로고침, 전투 수집)도 공식 API 클라이언트를 직접 부른다(§7). renewal 의 것을 풀 때 생기는, 공식 API 에서 받아 주는 컴포넌트를 쓰게 한다. 전투 수집에는 수집 대상을 뽑는 일, 동시 요청 한도, 전투 기록을 볼 수 없는 계정을 수집에서 빼는 일이 남는다. 해소(2026-12-09, [해소 4번](2026-12-09-resolution-renewal-design.md)).
  - 배치의 operation 2개는 brawlstars 가 게임의 브롤러·모드 목록을 받아 저장하고 operation 이 읽는다. 로테이션이 이미 이 모양이다. brawlstars 에 수집 잡과 테이블이 늘고 스키마 변경이 따른다. 지금 목록만 두면 수천 행 안쪽이고 1MB 에 못 미친다(어림).
  - 감지를 저장된 목록으로 바꾸기 전에 완전한 첫 수집이 있어야 한다. 브롤러 감지는 등록된 것에서 게임의 목록을 뺀 것을 삭제로 알린다. 목록이 비어 있으면 등록된 브롤러를 모두, 덜 모였으면 빠진 것을 삭제로 알린다. 이 조건은 빈 응답을 저장하지 않고, 목록을 한 트랜잭션으로 통째로 바꾸고, 저장된 목록이 비어 있으면 알림과 함께 감지를 건너뛰는 것으로 충족했다(해소 5번).
  - renewal 이 brawlstars 의 Repository 와 컴포넌트를 직접 부르는 것(§7 의 앞 두 줄. 삭제 여부와 점검의 확인이 여기에 든다)도 갱신 묶음에서 함께 푼다. 지금 갱신은 점검을 먼저 보고 나서 실행 중으로 바꾼다. 아래의 '대상 없음' 항목과도 맞물린다. 해소(2026-12-09, [해소 4번](2026-12-09-resolution-renewal-design.md)).
- 통계 캐시 삭제를 renewal 의 갱신 실행으로 옮길 때(§7) 두 일의 시점이 다른 것을 지킨다(`54831a97` 의 동작이다). 해소(2026-12-09, [해소 4번](2026-12-09-resolution-renewal-design.md)). 캐시 삭제가 실패해도 갱신은 완료로 남는다.
  - 캐시 삭제는 새 전적이 커밋된 뒤에 한다. 갱신 완료 전이가 성공했는지와 묶지 않는다. 완료 전이는 버전 충돌로 실패할 수 있고, 그때도 전적은 이미 저장돼 있다.
  - 새 전적의 수집은 갱신 완료 전이가 성공한 뒤에 brawlstars 에 맡긴다.
  - 맡긴 일이 실패해도 갱신 상태가 바뀌면 안 된다. 지금 수집 제출은 실패해도 갱신이 완료로 남는다.
- 배치의 태스크 3개와 Writer 1개가 잡 구성의 상수(잡 이름)를 쓴다(`54831a97`). 태스크와 Writer 가 implement 로 가면 implement 가 `job` 을 참조하게 된다. 알려진 위반으로 고정하고(§7) 상수를 옮겨 푼다. 해소(2026-12-09, [해소 1번](2026-12-09-resolution-small-three-design.md)).
- 결과 수 누적기가 순수 타입을 내게 한다(§4.2).
- 보유 통계 누적기와 뉴스 쪽에 남은 파일을 순수한 부분과 엔티티를 만드는 부분으로 나눌지 정한다.
- 갱신 상태 전이를 순수 모델 하나로 모은다. 지금은 core-api 의 모델, db-core 의 엔티티, enum 세 곳에 있다.
- 수집 필터를 워커의 저장 컴포넌트에서 떼어 순수 정책으로 만든다.
- 수집 쪽 테이블 6개의 이름을 바꾼다. 코드 이름은 준비 변경에서 먼저 바뀌어 있다(§9). 잡 이름과 배포 값의 CronJob 항목 이름은 이때 함께 바꾼다(§9). 운영 테이블의 이름이 바뀌므로 배포 순서를 따로 설계한다. 테이블 이름을 바꾸는 때는 정하지 않았다(§14.3).
- 갱신을 '대상 없음'으로 바꾸는 일과 brawlstars 의 삭제 표시가 지금 한 트랜잭션에 묶여 있다. 꼭 묶어야 하는지 본다. 떼어 냈다. 삭제 표시는 brawlstars 가 공식 API 404 를 받았을 때 따로 커밋한다. 해소(2026-12-09, [해소 4번](2026-12-09-resolution-renewal-design.md)).
- DOMAIN.md '알려진 어긋남' 가운데 목표가 '정하지 않음'인 것은 frontend 의 타입 사용 하나다. 그때 정한다.

## 10. 규칙이 문서에 들어가는 때

`imstargg-backend/AGENTS.md` 는 지금 따를 규칙이다. 이 문서의 규칙은 해당 단계의 변경과 같은 PR 에서 옮겨 적는다. DOMAIN.md 는 `/superdomain:domain` 으로 고친다.

| 규칙 | 단계 | AGENTS.md | DOMAIN.md |
|---|---|---|---|
| 한국 날짜 파일은 `support:datetime` 모듈(§4.3) | 준비 변경 | 모듈 구조와 모듈 의존 | 바꾸지 않는다 |
| 수집 쪽 코드의 이름(§9) | 준비 변경 | 해당 클래스·패키지 이름이 나오는 곳 | `패키지:` 줄과 '알려진 어긋남'의 이름 줄 |
| 순수 도메인 객체는 쓰는 앱의 `domain` | 이동 | "Bounded Context & 도메인 모델", 모듈 구조와 의존 | 바꾸지 않는다 |
| 패키지 규약과 앱별 계층, `support` 와 `config` | 이동 | "Key Patterns" 의 패키지와 "Application Layer Repository", 테스트 지침의 "application 패키지의 Repository" | `패키지:` 줄 전부 |
| 다른 도메인은 Service 로, implement 와 `controller.query` 에서만, '동기 호출'이 있는 방향만 | 이동 | "Service ↛ Service 의존 금지" 의 "다른 도메인의 Repository 를 직접 주입" 부분 | 바꾸지 않는다 |
| 다른 도메인의 데이터는 읽기만 한다(§8.4) | 이동 | 위와 같은 항목 | 바꾸지 않는다 |
| 배치 잡은 의존으로 센다 | 이동 | 없음 | '의존으로 세지 않는 코드' |
| 여러 도메인을 합치는 진입 계층도 방향을 따르고, 다른 도메인의 Service 는 `controller.query` 에서만 부른다(§5.4) | 이동 | "QueryComposer" 항목 | '의존으로 세지 않는 코드'에서 core-api 의 `query` 와 core-admin 의 컨트롤러를 뺀다 |
| 구조 테스트 모듈 `architecture-test` 와 그 실행 방법(§8) | 이동 | 모듈 구조와 테스트 실행 지침 | 바꾸지 않는다 |
| 알려진 위반 해소 | 해소 | 해당 항목 | '알려진 어긋남' |

`imstargg-backend/docs` 의 문서 2개(워커 동시성 전략, 통계 전투 데이터 전략)는 옛 패키지 경로를 적고 있다(`54831a97`). 이동 단계의 변경에서 함께 고친다. 갱신 흐름과 API 점검을 적은 문서 2개는 클래스 이름을 적고 있다(`54831a97`). 수집 쪽 이름은 준비 변경에서, 갱신과 점검의 흐름은 해소의 해당 항목에서 함께 고친다.

결정 기록은 `/superdomain:adr` 로 남긴다. 2026-12-07 에 둘을 기록했다. [패키지의 모양, 도메인 객체의 자리, 모듈과 검사, front 를 두는 때](../../superdomain/adr/2026-12-07-app-domain-layer-packages-boundaries-by-tests.md)와 [도메인의 방향, 전투 수집의 자리](../../superdomain/adr/2026-12-07-renewal-depends-on-brawlstars-collection-in-brawlstars.md)다. 뒤의 것은 이 브랜치에만 있던 2026-12-01 의 기록을 대신한다. 도메인 사이 접근 규칙은 이동 단계가 병합될 때 기록한다.

## 11. noguesstoday 와 다른 점

| 항목 | noguesstoday | 여기 | 이유 |
|---|---|---|---|
| 모듈 | 도메인 × 역할마다 모듈 | 앱 모듈 그대로. 패키지로만 나눈다 | 모듈을 나누지 않기로 정했다 |
| 패키지의 순서 | 도메인이 먼저(`{d}.{역할}.{계층}`) | 앱이 먼저(`{앱}.{d}.{계층}`) | 실제로 나뉘는 단위가 앱이고, 여러 앱이 함께 싣는 도메인 모듈이 없다 |
| 순수 도메인 객체 | 도메인마다 `{d}-domain` 모듈. 여러 앱이 함께 쓴다 | 쓰는 앱의 `domain` 패키지. 함께 쓰는 것은 core-enum 뿐 | api·worker·batch 의 로직이 서로 다르다 |
| 다른 도메인이 부르는 Service | 전용 모듈의 `{d}.application`. 역할 모듈의 Service 는 비공개 | `{앱}.{d}.application` | 전용 모듈이 없다 |
| 여러 도메인을 합치는 코드 | 컨트롤러 계층의 하위 패키지 | 같다(§5.4). front 는 지금 두지 않는다(§6) | |
| JPA 를 어디서나 쓰는 역할 | 배치 | 관리자·워커·배치 | 지금 코드가 그렇다 |
| 앱을 구성하는 코드 | `apps` 아래 별도 모듈의 `config` | 앱 모듈 안의 `{앱}.config` 패키지 | 모듈을 나누지 않는다 |
| 예외 처리기 | `support` 아래 모듈 | `{앱}.config` 패키지 | 앱을 구성하는 코드로 봤다 |
| 공용 코드 | `support` 아래 모듈 | `{앱}.support` 패키지. 일부는 지금의 support 모듈 | 모듈을 나누지 않는다 |

## 12. 비용과 위험

- **이동 단계가 크다.** 파일 596개의 경로가 바뀐다. 진행 중인 브랜치는 git 의 이름 변경 추적으로 대부분 병합되지만, 옛 경로에 새 파일을 더한 브랜치는 손으로 옮겨야 한다. main 핫픽스의 backmerge 도 같다. 앱별로 나누면 한 번에 바뀌는 범위가 줄어든다. 재검토 때 세어 보니 워크트리 43개 가운데 백엔드 Kotlin 을 고친 미병합 브랜치는 1개였다.
- **통계 캐시가 한 번 비워진다.** 캐시 키 버전을 올리면 배포 직후 통계 조회가 DB 로 간다. 만료가 30분인 캐시라 평소에도 30분마다 다시 채워진다. 배포 직후에 한꺼번에 비는 점만 다르다.
- **로거 이름이 바뀐다.** 로거 이름으로 건 알림이나 대시보드가 있으면 함께 고쳐야 한다. 이동 단계 문서에서 확인한다.
- **워커의 위반을 푸는 일은 설계가 필요하다.** 갱신 실행은 한 클래스가 renewal 과 brawlstars 의 일을 함께 다루고, 위반을 풀면 통계 캐시 삭제를 statistics 에 맡기는 일이 더해진다(§9.2). 해소 단계에서 항목마다 설계한다.
- **operation 의 공식 API 호출을 풀면 저장이 는다.** brawlstars 에 게임의 브롤러·모드 목록을 받아 두는 수집 잡과 테이블이 생긴다. 지금 목록만 두면 1MB 에 못 미친다(어림. §9.2). 첫 수집이 끝나기 전에 감지를 바꾸면 등록된 브롤러가 삭제된 것으로 알려진다.
- **같은 이름이 앱마다 있다.** `Player`, `Club`, `Battle` 이 core-api 와 core-worker 에 있고 뜻이 다르다. 패키지로 가른다.
- **같은 규칙이 두 앱에 적힐 수 있다.** 도메인 객체를 앱마다 두므로, 두 앱이 같은 규칙을 필요로 하면 따로 적게 된다.
- **경계 검사가 이동과 함께 온다.** 이동하는 동안은 컴파일과 지금 있는 테스트만 지켜 준다.
- **구조 테스트는 네 앱의 산출물에 기댄다.** `architecture-test` 를 돌리면 네 앱이 함께 컴파일된다.
- **테이블 이름을 미루는 동안 주인을 이름으로 가릴 수 없다.** brawlstars 의 수집 테이블 6개가 `stats_` 로 시작하는 이름으로 남고, statistics 의 체크포인트 테이블도 같은 머리글이다(`54831a97`). 잡 이름과 CronJob 항목 이름도 그때까지 옛 이름으로 남는다(§9).
- **새 모듈을 Dockerfile 에 빠뜨리면 배포 빌드가 깨진다.** `support:datetime` 과 `architecture-test` 둘 다 해당한다(§9.1). PR 검사는 Gradle 테스트만 돌리고 Docker 빌드는 배포 워크플로에서만 돌아서, 빠뜨린 것이 병합 전에 드러나지 않는다.

## 13. 버린 안

2026-12-03 의 재검토에서 버린 것은 다음과 같다.

- **순수 도메인 객체를 core-domain 모듈 한 곳에 둔다.** 2026-11-13 의 안이다. 로직이 앱마다 흩어질 것을 걱정해 고른 것인데, api·worker·batch 의 로직이 서로 달라 함께 쓸 것이 적다. core-api 의 도메인 객체 64개를 다른 앱이 쓰는 곳은 없다.
- **패키지에서 도메인을 앱 앞에 둔다**(`{d}.{앱}.{계층}`). 2026-11-13 의 규약이다. 실제로 나뉘는 단위가 앱이고 여러 앱이 함께 쓰는 도메인 모듈이 없다.
- **패키지에 앱 이름을 두지 않는다**(`{d}.{계층}`). 2026-12-03 에 먼저 골랐다가 바꿨다. 앱 모듈 사이에 전체 이름이 같은 클래스가 17개 생긴다(api 와 관리자 사이에 컨트롤러 2·Service 4·응답 8, api 와 worker 사이에 Repository 2·`Battle`).
- **worker 의 겹치는 클래스에 목적이 드러나는 이름을 붙인다.** 앱 이름을 패키지에 두면 필요 없다.
- **front 를 지금 둔다.** 2026-12-02 의 모양이다. 조회 흐름 6개가 front 로 오고 api 의 Service 15개 가운데 8개가 없어져, 이동이 package·import 줄만 바꾸는 변경이 아니게 된다. 앱의 화면이 아직 없다. 이 수는 2026-12-06 에 수집을 brawlstars 로 옮기기 전에 센 것이다. 2026-12-07 에 다시 검토했고 결론은 같다. 지금 front 에 넣을 엔드포인트가 없다(§6).
- **도메인이 아닌 코드를 `support` 한 곳에 둔다.** `config` 를 따로 두기로 했다.
- **경계 검사와 어긋남 해소를 이동 앞에 둔다.** 지금 패키지로는 도메인을 알 수 없는 파일이 83개라(2026-12-03 에 `0a665686` 에서 센 값이다. §2.4) 파일별 대응표 위에 검사를 써야 하고, 옮긴 뒤에는 그것을 버리게 된다.
- **여러 도메인을 합치는 진입 계층은 방향을 세지 않는다.** 지금 DOMAIN.md 의 모양이다. 관계 표로 판정하지 않는 구역이 남는다.
- **renewal 을 player 도메인으로 넓히고 방향을 `brawlstars → player` 로 둔다.** 2026-12-01 에 골랐다가 되돌렸다. 갱신은 brawlstars 의 데이터를 갱신하는 기능이라 brawlstars 와 밀접하다. 어떤 기능이 더해질지 모르는 때에 player 로 넓히는 것은 이르다. 세 앱의 갱신 코드도 brawlstars 를 부르는 방향이다(`54831a97`).
- **renewal 을 brawlstars 의 하위 도메인으로 둔다.** 2026-12-03 에 검토하고 고르지 않았다. 갱신은 여러 일을 차례로 시키는 흐름이고, 갱신 상태의 변경과 brawlstars 데이터의 저장이 한 트랜잭션일 필요가 없다. 갱신 안에 플레이어 통계 같은 일이 더해질 수 있다. brawlstars 는 이미 가장 큰 도메인이다. 고르면 renewal 과 brawlstars 사이의 어긋남(§7. 그때 센 것은 3개다)이 일 없이 사라지는데, 그것을 얻지 못한다.

2026-12-05 에 버린 것은 다음과 같다.

- **모듈·배포 이름에서도 `core` 를 뺀다.** 모듈 이름은 이미지 저장소, 시크릿, 배포 폴더, 버전 키가 기대는 이름이다. 바꾸면 운영 설정이 함께 바뀌고 얻는 것은 이름뿐이다. `db-core`·`redis-core` 는 바뀌는 줄이 가장 많고 구조에는 영향이 없어 그대로 둔다.
- **한국 날짜 파일을 db-core 에 그대로 둔다.** DB 코드가 아닌 파일이 DB 모듈에 남고, api 의 시계 설정이 db-core 를 import 하는 예외가 생긴다(§4.3).
- **한국 날짜 파일을 core-enum 으로 옮긴다.** enum 도 도메인의 값도 아닌 파일이 들어가, core-enum 이 함께 쓰는 것을 모으는 자리로 넓어진다. 2026-12-05 에 먼저 권했다가 후보를 넓혀 바꿨다.
- **core-enum 의 이름을 넓힌다**(`shared`, `common`, `constants`). 이름과 어긋나는 것은 시즌 계산 2개뿐이다. 패키지까지 바꾸면 import 429줄, 299개 파일이 바뀌고 그중 65개가 db-core·redis-core 다(`54831a97`). 넓은 이름은 도메인 객체나 잡의 조정 값 같은 상수가 모이는 자리가 되기 쉽다. `constants` 는 시즌을 담지 못하고, 배치에서 이미 잡의 조정 값을 가리키는 이름이다.
- **시즌 계산 2개를 core-enum 에서 뺀다.** 경쟁전 시즌은 api 와 배치가 함께 써서, 앱마다 두면 날짜 계산이 두 벌이 된다.
- **새 전적이 반영된 뒤의 통계 수집과 통계 캐시 삭제를 brawlstars 의 '새 전적 반영' 이벤트로 푼다.** 2026-12-05 까지 DOMAIN.md 에 적어 둔 목표다. `renewal → statistics` 관계를 두면서 내렸다. 전적을 저장하는 곳이 갱신 실행 한 곳뿐이라(`54831a97`) 갱신 실행이 둘 다 맡길 수 있고, 이벤트를 만들 필요가 없다. 갱신 말고 전적을 저장하는 경로가 생기면 그 경로도 statistics 에 알려야 한다.
- **"외부와 밀접한 도메인은 최대한 바깥에 둔다"를 원칙으로 남긴다.** 적용되는 줄이 없는 원칙이라, 이 문장만 보고 방향을 다시 뒤집자는 근거로 쓰일 수 있다. 문장이 지키려던 것은 공식 API 를 brawlstars 가 맡는다는 규칙이 지킨다.
- **다른 도메인의 데이터를 주인 도메인이 연 조회로만 읽는다.** 통계만 쓰는 조회와 통계의 거르는 조건이 brawlstars 쪽에 놓인다. 커서로 읽는 배치 잡은 함수 하나를 부르는 모양으로 바꾸기 어렵다. 한 DB 를 쓰는 동안은 테이블 모양에 기대는 것이 조회를 옮겨도 남는다. 쓰기는 검사로 막는다(§8.4).
- **다른 도메인에 쓰지 못하게 하는 검사를 저장소·캐시 저장소의 쓰기 호출에만 둔다.** 읽어 온 엔티티의 변경 메서드를 부르면 `save` 없이 저장되어 이 검사를 지나간다.
- **`support:datetime` 모듈을 이동 단계에 싣는다.** 운영 파일이 모듈을 넘어 옮겨져, 이동 단계에 모듈을 넘는 파일이 없다는 성격(§9.1)이 깨진다. 네 앱과 db-core 의 import 가 한 번에 바뀌어 앱별로 나눌 수도 없다.
- **한국 날짜 파일의 모듈 이름을 `time` 이나 `date` 로 한다.** `time` 은 용어 사전에 없는 낱말이다. `date` 는 사전의 뜻이 "시각 없는 날"이라 시간대 상수를 담기에 좁다.

2026-12-06 에 버린 것은 다음과 같다.

- **수집 필터의 기준값(최저 트로피, 유형별 팀 구성)을 statistics 가 정한다.** brawlstars 의 수집이 statistics 의 결정을 따르게 되어, 관계 표에 없는 `brawlstars → statistics` 가 문서에 생긴다. 기준값은 brawlstars 의 수집 규칙으로 두고, statistics 는 모인 것 안에서 집계한다.
- **수집 쪽 이름을 패키지 이동이 끝난 뒤에 바꾼다.** 이동 단계는 빨리 시작하지만 brawlstars 안에 `Stats` 로 시작하는 이름이 남고, 데이터의 주인 검사에 예외를 둬야 한다. 코드 이름은 준비 변경에서 먼저, 테이블 이름은 그 뒤에 따로 바꾸기로 했다(§9). 잡 이름과 CronJob 항목 이름은 테이블 이름과 함께 바꾼다.
- **전투 수집을 statistics 에 둔다.** 2026-12-06 까지의 경계다. 수집이 공식 API 를 직접 불렀고, 전투 키·이벤트 동기화·수집 유형에서 brawlstars 와 statistics 가 서로를 참조했다. brawlstars 가 받아 준 전투를 statistics 가 받아 쓰게 하려던 목표도 함께 내렸다. 수집 전체를 brawlstars 로 옮겼다(§5.1).
- **배치의 태스크·Reader·Writer 를 `job` 에 남긴다.** 새로 생기는 참조가 없는 대신, 공식 API 를 부르는 brawlstars 의 태스크 5개가 진입 계층에 남아 "배치는 `job` 도 공식 API 를 부를 수 있다"는 예외가 생긴다. 워커에 두지 않기로 한 예외다. implement 로 보내기로 했다(§3).
- **워커의 Service 가 공식 API 클라이언트를 직접 쓰는 것을 예외로 둔다.** 워커가 JPA 를 어디서나 쓰는 것과 같은 예외로 보는 안이다. superdomain 컨벤션은 외부 응답과 오류를 경계에서 우리 타입으로 바꾸는 것을 원격 서비스 전체에 적용하고, 워커에 두는 예외는 JPA 하나다. 금지하고 그날의 1개를 위반으로 고정하기로 했다(§3, §7). 수집을 brawlstars 로 옮긴 뒤로는 2개다.
- **관리자의 Service 가 아닌 파일을 `application` 에 함께 둔다.** 새로 걸리는 위반이 없는 대신 관리자만 규칙이 달라진다. `application` 이 다른 도메인에 통째로 열리므로(§5.3) Service 만 쓰게 하는 검사가 따로 있어야 한다. 관리자에도 `implement` 와 `domain` 을 두기로 했다(§3).
- **관리자의 application 이 요청·응답 타입을 쓰는 것을 예외로 둔다.** 고칠 일이 없어지는 대신 규칙이 앱마다 달라진다. superdomain 컨벤션이 관리자·워커·배치에 두는 예외는 JPA 하나다. 알려진 위반으로 고정하기로 했다(§7).
- **Modulith 의 공개 패키지를 운영 코드에 표시를 달아 연다.** 여는 패키지마다 표시용 파일이 하나씩 늘고 앱 모듈이 Modulith 에 의존하게 된다. 이동 단계가 옮기기만 하는 변경이 아니게 된다. 테스트 쪽 설정으로 열기로 했다(§8.1).
- **알려진 위반을 (출발 파일 → 대상 패키지)로 고정한다.** 이미 걸린 파일이 같은 패키지의 다른 타입을 더 써도 잡히지 않는다. 대상 타입까지 적기로 했다(§8.3).
- **다른 도메인의 Service 호출을 방향만 보고 허용한다.** 읽기만 하기로 한 operation 이 다른 도메인의 변경 Service 를 불러도 검사를 통과한다. '동기 호출'이 있는 방향만 허용하기로 했다(§5.2).
- **operation 의 브롤러·모드 감지가 brawlstars 의 Service 를 불러 게임의 목록을 받는다.** 저장은 늘지 않는다. 대신 배치의 brawlstars 에 지금 없는 Service 계층이 생기고(§3), 관계 표의 `operation → brawlstars` 에 동기 호출이 는다. brawlstars 가 받아 두고 operation 이 읽는 쪽을 골랐다(§9.2).
- **api 만 앱 이름을 뺀다**(`com.imstargg.{도메인}.{계층}`). 워커와 배치는 core-api 에 의존하지 않아 그 이름의 타입을 쓸 수 없고, 규약이 앱마다 달라진다.
- **포트와 어댑터로 간다**(도메인마다 공용 모듈, 기술마다 어댑터 모듈). 쓰기의 주인과 도메인 방향을 컴파일러가 지키고 규칙이 한곳에 모인다. 대신 앱마다 빈을 손으로 조립하고, 공용 모듈이 바뀌면 세 앱의 버전이 함께 오르며, 플레이어 반영과 패치 집계 쓰기를 다시 써야 한다. 같은 데이터를 공식 API 에서 받아 저장하는 일을 두 실행 단위가 각자 하게 되면 다시 검토한다.
- **모듈은 그대로 두고 implement 마다 인터페이스를 둔다.** 구현이 하나뿐인 인터페이스가 늘고, 내부 저장소는 실제 DB 로 테스트해서 대역을 넣을 일이 없다.

2026-12-07 에 버린 것은 다음과 같다. 사용자가 외부 검토 둘과 조정자, 셋에게 맡겨 정한 날이다(§14.1).

- **합치는 진입 계층을 `controller` 전체로 둔다.** 컨트롤러가 조합기를 거치지 않고 다른 도메인의 Service 를 직접 불러도 검사를 통과한다.
- **다른 도메인의 응답 타입을 담는 응답도 `controller.query` 아래로 모은다.** 통계 응답 9개가 6개와 3개로 갈린다. 그 의존은 관계 표가 허용하는 방향이고 방향 검사는 그대로 걸린다.
- **수집 쪽의 바깥 이름을 한 번에 다룬다**(모두 준비 변경에서, 모두 테이블 이름을 바꿀 때, 또는 끝까지 그대로). 이름마다 밖에서 기대는 곳이 다르다. 잡 이름은 운영 CronJob 이 부르고, Reader 이름은 프로세스 안에만 있다.
- **검사 도구가 도는지를 조건 없이 이동 단계 문서에서 확인한다.** 첫 파일을 옮기기 전에 무엇이 통과해야 하는지가 정해져 있지 않다.
- **설계 문서를 승인하기 전에 버릴 검증 코드로 확인한다.** 실패해도 바뀌는 것은 검사 도구이고 패키지와 계층의 모양이 아니다. 예제를 `architecture-test` 에 다시 옮겨야 한다.
- **DOMAIN.md 의 수집 규칙에 수집 유형에 맞는 결과 값이 있어야 한다는 조건을 넣는다.** 결과형과 순위형이라는 이름이 이미 말하고, 테스트 둘이 이 동작을 고정한다. 셋 가운데 하나는 넣자고 했다. 팀 구성이 맞는데도 결과형 모드에 순위만 온 전투가 빠지는 이유를 문서가 말해 주지 않는다는 것이다.

그 전에 버린 것 가운데 지금도 해당하는 것은 다음과 같다.

- **패키지만 먼저 옮기고 implement 는 나중에 나눈다.** 같은 파일이 두 번 움직인다.
- **Gradle 모듈까지 도메인 × 역할로 나눈다.** 경계를 컴파일러가 지켜 주지만 모듈이 스무 개 가까이 된다. 모듈을 나누지 않기로 정했다.
- **배치의 `domain` 을 통째로 implement 에 두고 순수한 파일을 목록으로 관리한다.** 2026-11-13 의 안이다. 순수한 파일이 다수라서 목록이 예외가 아니게 되고, implement 가 "외부 요소와 닿는 자리"라는 뜻을 잃는다.
- **하위 패키지 단위로 가른다.** 안의 파일이 모두 순수한 하위 패키지만 `domain` 으로 보는 안이다. 같은 일을 하는 파일이 갈리지 않는 대신 순수한 파일이 implement 에 남는다. 2026-11-23 에 파일 단위를 골랐다.
- **공식 API 연동만 맡는 도메인을 따로 둔다.** 외부와 맞닿는 도메인은 brawlstars 다.
- **배치 잡을 지금처럼 의존으로 세지 않는다.** 방향이 이미 관계 표와 같아 예외가 필요 없다(§5.5).
- **Application 클래스를 루트 패키지에서 옮긴다.** 공용 모듈의 설정이 컴포넌트 스캔에서 빠진다(§2.2).

front 를 둘 때의 모양에 대해 버린 것은 다음과 같다(§6).

- **front 가 다른 도메인의 Repository 를 직접 참조한다.** 2026-12-02 의 정의다. 플레이어 검색의 태그·이름 분기나 통계의 캐시 경로를 front 에서 다시 구현하게 된다. 2026-12-07 에 내렸다.
- **두 도메인 이상을 합쳐 응답하는 엔드포인트를 모두 front 에 둔다.** 2026-12-01 의 범위다. 통계 엔드포인트 11개가 front 9개와 statistics 2개로 갈린다. 2026-12-07 에 내렸다.
- **모든 조회를 한 자리(query)로 뺀다.** core-api 의 Service 15개 가운데 쓰기가 있는 것은 갱신과 피드백 둘뿐이라, 조회를 모두 빼면 도메인이 빈다.
- **front 의 이름과 응답의 단위를 지금 정한다**(화면 단위의 `api.front`, 기능 단위의 `api.query`). 앱은 화면 단위를, 통합 검색은 기능 단위를 가리키고, 어느 쪽이 먼저 필요해질지 모른다.
- **front 에 `domain` 과 포트를 둔다.** 조합에 고유한 규칙이 없어 고칠 층만 는다. 카카오페이 홈이 조합 서버에서 헥사고날을 걷어 낸 까닭과 같다.
- **front 에 합친 결과를 담는 타입을 따로 둔다.** 엔드포인트마다 타입이 셋(도메인 결과, 합친 결과, 응답)이 된다.

2026-12-02 에 버렸던 "front 도 다른 도메인을 Service 로만 부른다"는 2026-12-07 에 규칙이 됐다(§6.3). 그때는 front 의 implement 가 넘겨주기만 하는 계층이 된다는 것이 버린 이유였다. 지금은 front 에 implement 를 두지 않고 조합기가 Service 를 바로 부른다.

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
- **statistics 와 operation 은 brawlstars 를 바라본다**(§5.1, 2026-12-01).
- **"외부와 밀접한 도메인은 최대한 바깥에 둔다"는 문장은 규칙에서 내린다**(§5.1, 2026-12-05). 2026-12-01 에 확인받은 문장이고 `brawlstars → player` 의 이유였다. 그 방향을 되돌린 뒤로 적용되는 줄이 없다.
- **배치 잡은 의존으로 센다**(§5.5, 2026-12-01). "Job 구성은 의존으로 세지 않는다"는 예외를 없앤다.
- **여러 도메인을 합치는 컨트롤러·조합기도 관계 표의 방향을 따른다**(§5.4, 2026-12-03). 컨트롤러 3개가 어긋남으로 고정되고, DOMAIN.md 의 '의존으로 세지 않는 코드'에서 core-api 의 `query` 와 core-admin 의 컨트롤러가 빠진다. 2026-12-06 의 검토에서 같은 방향으로 걸리는 응답 파일 4개를 더 찾았다. 같은 날 수집 유형이 brawlstars 로 가면서 컨트롤러 3개와 응답 파일 4개는 어긋남이 아니게 됐다(§5.4).
- **경계 검사는 패키지 이동과 같은 단계에서 켜고, 어긋남은 그 뒤 단계에서 푼다**(§9, 2026-12-03).
- **front 는 지금 두지 않고, 앱 화면을 설계할 때 정한다**(§6, 2026-12-03). 2026-12-01 의 범위와 2026-12-02 의 "프론트 서버"는 front 를 둘 때의 정의로 남긴다. 2026-12-07 에 다시 검토해 두는 때와 정의를 고쳤다(아래).
- **`core` 는 앱 패키지에서만 뺀다**(§2.1, 2026-12-05). 묶음 폴더 `core/`, 모듈 이름(`core-api` 등), 배포에 쓰는 이름, `db-core`·`redis-core` 는 그대로 둔다(§13).
- **한국 날짜 파일은 `support` 아래 새 모듈로 옮긴다**(§4.3, 2026-12-05). `domain` 패키지는 이 모듈을 import 할 수 있다(§4.1). 모듈은 `support:datetime`, 패키지는 `com.imstargg.support.datetime` 이다. 이동 단계 앞의 준비 변경으로 먼저 만든다(§9).
- **`renewal → statistics` 관계를 둔다**(§5.1, 2026-12-05). 갱신으로 새 전적이 반영되면 그 전투의 통계 수집과 플레이어 브롤러 통계의 반영을 statistics 에 맡긴다. 통계 캐시 삭제도 갱신 실행이 맡기는 것을 목표로 한다. '새 전적 반영' 이벤트는 두지 않는다(§13). DOMAIN.md 의 관계 표와 알려진 어긋남을 같은 날 고쳤다. 2026-12-06 에 수집이 brawlstars 로 가면서 이 관계에는 플레이어 브롤러 통계의 반영만 남았다. 지금 코드에서 그 반영은 통계 캐시 삭제이고, 아직 brawlstars 의 반영 컴포넌트가 하고 있다(§7).
- **공식 API 클라이언트는 brawlstars 의 코드만 import 하게 검사한다**(§8.2, 2026-12-06). 클라이언트를 쓰는 앱 파일 16개 가운데 11개가 brawlstars 이고, 나머지 5개(renewal 2, statistics 1, operation 2)를 알려진 위반으로 고정한다(§7. `54831a97`). 이 수는 그날의 경계로 센 것이다. 수집을 brawlstars 로 옮긴 뒤로는 12개가 brawlstars 이고 나머지가 4개(renewal 2, operation 2)다.
- **다른 도메인의 공식 API 직접 호출은 brawlstars 가 받아 주는 것으로 푼다**(§7, §9.2, 2026-12-06). operation 의 브롤러·모드 감지는 brawlstars 가 받아 둔 게임의 브롤러·모드 목록을 읽는다. 해소 단계의 항목이다. statistics 의 전투 수집에도 목표를 정했는데(brawlstars 가 받아 준 전투를 받아 쓴다), 같은 날 수집을 brawlstars 로 옮기면서 필요 없어졌다.
- **다른 도메인의 Service 는 관계 표에 '동기 호출'이 있는 방향에서만 부르게 검사한다**(§5.2, §8.2, 2026-12-06). 부를 수 있는 방향은 `renewal → brawlstars`, `renewal → statistics`, `statistics → brawlstars` 셋이다. operation 은 다른 도메인의 데이터만 읽는다. 지금 걸리는 곳은 없다(`54831a97`). 같은 날의 외부 검토에서 나온 것이다.
- **application 과 implement 는 진입 계층을 import 하지 않고, `api` 에서 redis-core 는 implement 만 import 한다**(§3, §8.2, 2026-12-06). 문서에 이미 있던 규칙(참조는 한 방향, 캐시는 외부 요소)에 검사를 맞춘 것이다. 앞의 것에 새로 걸리는 곳은 배치의 4개이고(관리자 Service 10개는 같은 규칙으로 먼저 고정했다. §7) 뒤의 것에 걸리는 곳은 없다(`54831a97`). 일관성 점검에서 나온 것이다.
- **수집 쪽 코드의 이름은 이동 단계 앞의 준비 변경에서 먼저 바꾼다**(§9, 2026-12-06). 클래스 이름과 db-core 의 패키지가 대상이고 DB 는 건드리지 않는다. 테이블 이름은 그 뒤에 따로 바꾼다. db-core 의 `statistics.battle` 패키지를 import 하는 파일은 테스트까지 49개이고 import 줄은 154줄이다. 그 패키지에 든 파일까지 치면 68개다. 수집 유형의 엔티티와 저장소까지 넣으면 import 하는 파일이 58개, 170줄이다(`54831a97`).
- **통계 전투의 수집 전체를 brawlstars 로 옮긴다**(2026-12-06). brawlstars 의 하위 도메인으로 가는 것은 넷이다. 통계 전투와 수집 대상 플레이어(저장·보관·파티션), 수집(대상 뽑기, 공식 API 호출, 수집 필터, 전투 키), 통계 수집 유형 등록부(모드 → 유형), 수집 대상 플레이어를 찾는 배치 잡이다. statistics 에는 집계와 조회, 플레이어 브롤러 통계와 그 캐시가 남는다. 수집 필터의 기준값(최저 트로피, 유형별 팀 구성)은 brawlstars 의 수집 규칙이다. 처음에는 statistics 가 정하는 것으로 적었다가, 같은 날 정의 검토가 반대 방향이 생긴다고 지적해 고쳤다. 상수의 자리(core-enum)는 그대로다. `operation → statistics` 관계가 없어져 관계는 넷이 되고, `renewal → statistics` 에는 플레이어 브롤러 통계의 반영만 남는다(지금 코드에서는 통계 캐시 삭제다. §7). 이유로 든 것은 둘이다. 저장된 것이 브롤스타즈 데이터 그대로이고, 통계만을 위한 것이 아니라 로그에 가깝다. 테이블 이름(`stats_*`)은 바꿔도 된다. 옮겨 온 것의 이름도 같은 날 정했다. 통계 전투는 수집 전투, 통계 수집 유형은 수집 유형으로 부르고, 수집 대상 플레이어는 그대로 둔다. 하위 도메인은 `collection`(수집)이다. DOMAIN.md 와 이 문서의 관련 절은 같은 날 맞췄다. 이름을 바꾸는 일이 남아 있다(§9.2, §14.3).
- **배치의 태스크·Reader·Writer 는 `implement` 로 간다**(§3, 2026-12-06). `job` 은 Job 과 Step 을 조립하는 코드(잡 구성, 태스크릿)만 담는다. 공식 API 를 부르는 brawlstars 의 태스크 5개가 implement 가 되어, 공식 API 는 implement 가 부른다는 규칙이 워커와 배치에서 같아진다(§8.2). 태스크 3개와 Writer 1개가 잡 구성의 상수를 써서 implement 가 `job` 을 참조하는 곳이 4개 생기고, 해소 단계에서 상수를 옮긴다(§9.2). 같은 날 이것을 막는 검사를 더해 알려진 위반으로 고정한다(§7). 같은 날의 외부 검토에서 검토자가 갈린 것이다.
- **워커의 Service 는 공식 API 클라이언트를 직접 부르지 않는다**(§3, §8.2, 2026-12-06). implement 가 부른다. 워커에서 클라이언트를 주입받는 Service 4개 가운데 3개는 다른 도메인의 것이라 이미 고정했고(§7), brawlstars 의 플레이어 새로고침 Service 1개를 계층 위반으로 더 고정한다(`54831a97`). 같은 날의 외부 검토에서 검토자가 갈린 것이다. 수집을 brawlstars 로 옮긴 뒤로는 다른 도메인의 것이 2개(renewal), brawlstars 의 것이 2개(플레이어 새로고침, 전투 수집)다.
- **관리자에도 `implement` 와 `domain` 을 둔다**(§3, 2026-12-06). 전용 Repository 2개, 읽기 컴포넌트 1개, 엔티티에 기대는 보조 1개, 한 도메인만 쓰는 설정 값이 `implement` 로, 순수한 조회 모델 1개가 `domain` 으로 간다(`54831a97`). 이미지 컨트롤러가 읽기 컴포넌트의 상수를 읽는 1건이 위반으로 새로 고정된다(§7). "관리자에는 implement 를 두지 않는다"를 바꾼 것이고, 그 근거였던 "관리자에 Repository 가 없다"가 틀렸다. 같은 날의 외부 검토에서 검토자가 갈린 것이다.
- **관리자의 Service 가 요청·응답 타입을 쓰는 것은 알려진 위반으로 고정한다**(§7, 2026-12-06). 12개 가운데 10개가 해당한다(`54831a97`). 관리자를 예외로 두지 않는다. 고정은 코드를 바꾸지 않고, 고치는 일은 해소 단계의 항목이다. 같은 날의 외부 검토에서 검토자가 갈린 것이다.
- **Modulith 의 공개 패키지는 테스트 쪽 설정으로 연다**(§8.1, 2026-12-06). `domain`·`application` 과 응답 타입의 패키지가 대상이고, 운영 코드에는 표시를 달지 않는다. 여는 방법은 공식 문서에서 확인했고, 이 저장소의 버전 조합에서 도는지는 이동 단계 문서에서 돌려 본다. 같은 날의 외부 검토에서 나온 것이다. 돌려 보는 때는 2026-12-07 에 이동 단계의 첫 일로 정했다(§9.1).
- **알려진 위반은 (규칙, 출발 파일 → 대상 타입)으로 고정한다**(§8.3, 2026-12-06). 쓰기의 주인 검사의 위반은 부르는 메서드까지 적는다. 목록이 몇 줄이 될지는 이동 단계에서 검사를 돌려야 나온다. 같은 날의 외부 검토에서 나온 것이다.
- **다른 도메인에 쓰지 못하게 하는 검사를 네 경로 모두에 둔다**(§8.4, 2026-12-05). 저장소·캐시 저장소의 쓰기 메서드, 읽어 온 엔티티의 변경 메서드, QueryDSL 의 update·delete, 문자열 SQL 이다. 검사하는 방법은 이동 단계 문서에서 돌려 확인한다. 돌려 보는 때는 2026-12-07 에 이동 단계의 첫 일로 정했다(§9.1).
- **다른 도메인의 데이터는 관계 표의 방향 안에서 직접 읽는다**(§5.2, 2026-12-05). 방향은 관계 표에 '데이터 읽기'가 있는 것을 말한다. 읽기만 한다. 주인 도메인이 조회를 여는 안은 고르지 않았다(§13).
- **core-enum 은 모듈과 `core.enums` 패키지의 이름을 그대로 둔다**(2026-12-05). 운영 파일 30개 가운데 enum 이 아닌 것은 4개이고, 그중 enum 에 딸리지 않은 것은 시즌 계산 2개다. 이 둘은 지금 자리에 둔다(§13).
- **구조를 다시 검토하고 이 문서의 구조를 유지한다**(§2.1, §3, §13, 2026-12-06). 수집 대상 플레이어에 전체 플레이어 데이터를 압축해 두는 계획에서 배치는 등록만 하고, 받아서 채우는 것은 워커다. 같은 일을 두 실행 단위가 하지 않는다.
- **알려진 위반은 끝에 모두 푼다**(§9.2, 2026-12-06). 이동 때 고정하고 이어서 풀며, 고정 목록이 비면 끝난다. 고정하는 구간을 없애려고 먼저 풀고 옮기는 순서는 고르지 않았다.
- **수집 대상 플레이어 잡이 statistics 의 전투 조립기와 전투 모델을 쓰는 것은 해소의 다섯째 항목으로 푼다**(§7, §9.2, 2026-12-06). 수집 쪽이 태그를 직접 읽고, 조립기와 모델은 statistics 에 남긴다. 작은 것에 넣는 안은 고르지 않았다. 외부 검토 둘이 따로 찾은 것이다.
- **워커에서도 redis-core 는 implement 만 import 한다**(§3, §8.2, 2026-12-06). 워커에서 redis-core 를 쓰는 파일은 1개이고 implement 로 갈 컴포넌트다(`54831a97`). 같은 날 검사의 기준 셋도 다듬었다. Service 는 `application` 패키지의 클래스로 판정하고, Service 끼리의 호출은 주입받는 타입으로 보며, `domain` 은 Kotlin 과 JDK 의 표준 라이브러리를 쓸 수 있다. 값의 종류를 나누는 `sealed interface` 는 인터페이스를 두는 곳의 규칙에 들지 않는다.
- **관리자의 이미지 저장은 brawlstars 로 보낸다**(§3, 2026-12-06). 인터페이스와 S3 구현, 저장 보조는 `implement`, 이미지 입력 값은 `domain`, 멀티파트 변환은 `controller` 다. 쓰는 곳이 brawlstars 뿐이고, 한 도메인만 쓰는 것은 그 도메인으로 보낸다는 규칙을 CloudFront 설정과 같게 적용했다. `admin.support` 에 두는 안은 고르지 않았다. 외부 검토 둘이 갈린 것이다.
- **2026-12-07 의 아래 여섯은 사용자가 외부 검토 둘과 조정자, 셋에게 맡겨 정했다.** 셋 가운데 둘 이상이 같은 쪽이면 정하기로 했고, 갈린 것은 반대 의견을 함께 적는다. 아래의 이유는 셋의 것이고 사용자가 말한 것이 아니다.
- **합치는 진입 계층은 패키지로 가른다**(§5.4, §8.2, 2026-12-07. 셋 모두). 진입 계층에서 다른 도메인의 Service 는 `controller.query`(하위 포함)의 조합기만 부르고, 다른 도메인의 응답 타입은 `controller`(하위 포함) 어디서나 쓴다. 컨트롤러가 조합기를 거치지 않는 호출은 막고, 통계 응답 9개는 한 패키지에 둔다. 첫 라운드에서는 검토 하나가 `controller` 전체를, 다른 하나가 응답까지 전용 패키지로 모으는 안을 골랐다(§13).
- **수집 쪽의 바깥 이름은 이름마다 바꾸는 때를 가른다**(§9, 2026-12-07. 셋 모두). 잡 이름과 CronJob 항목 이름은 테이블 이름을 바꿀 때, 스텝·Reader·날짜 파라미터 빈·워커 설정 키·관리자 API 의 경로와 필드·캐시 이름·스레드 이름은 준비 변경에서 바꾼다. 캐시 이름과 스레드 이름은 알림 규칙과 대시보드를 먼저 본다. 조정자가 첫 라운드의 요청문에 Reader 이름을 재시작 키라고 잘못 적었고, 잡 저장소가 메모리 기반임을 확인해 고친 뒤에 둘의 답이 모였다.
- **core-enum 의 수집 enum 둘은 준비 변경에서 타입 이름만 바꾼다**(§9, 2026-12-07. 셋 모두). 상수 이름과 자리, 안에 든 값은 그대로 둔다. 영문 이름은 아직 정하지 않았다(§14.3).
- **검사 도구는 이동 단계의 첫 일로 확인하고, 통과한 뒤에 파일을 옮긴다**(§8.1, §9.1, 2026-12-07. 셋 모두). 확인할 것은 여섯이다. 설계 문서를 승인하기 전에 돌려 보는 안은 고르지 않았다(§13).
- **DOMAIN.md 의 수집 규칙에 브롤러가 겹치지 않는다는 조건과, 최저 트로피가 전원의 기준임을 넣는다**(2026-12-07). 수집 유형에 맞는 결과 값이 있어야 한다는 조건은 넣지 않는다(둘 대 하나. §13). 문장은 줄인 모양으로 적는다(둘 대 하나. 조정자는 지금 모양을 골랐다). 가이드의 상한인 한 항목 120자, 규칙 칸 합계 500자 안이다.
- **`domain` 은 자기 앱의 `support` 를 import 하지 않는다**(§4.1, 2026-12-07. 셋 모두). 지금 쓰는 곳이 없어 문장만 다듬었다.
- **front 는 지금 두지 않고, 둘 때의 정의를 고친다**(§6, 2026-12-07. 사용자가 확인했다). 사용자가 앱(웹의 모바일 뷰와 비슷하게 만든다)과 통합 검색(클럽·플레이어·맵·브롤러)을 계획하며 front 나 query 를 다시 검토하자고 했다. 외부 검토 둘은 따로 물은 첫 라운드에서 둘 다 지금은 두지 않는다고 답했다. 다시 여는 조건을 "앱 화면을 설계할 때"에서 §6.2 의 셋으로 바꾸고, 2026-12-01 과 2026-12-02 의 정의 둘을 내렸다(§6.4). 이름과 응답의 단위는 둘 때 정한다(§14.4). 화면 시안의 모바일 화면 10장, 지금 웹의 호출, 회사 사례 둘(배달의민족의 프론트 서버 발표, 카카오페이 홈의 헥사고날 제거)을 함께 봤다. 통합 검색의 티어·승률 열을 둘지, 앱의 첫 표시 비용이 얼마인지는 확인되지 않았다.

### 14.2 이 문서를 쓰며 정한 것

대화에서 따로 묻지 않고 정한 것들이다. 2026-12-05 에 아홉 개 모두 확인받았다.

1. **Application 클래스의 자리**(§2.2): 루트 패키지에 그대로 둔다.
2. **core-enum 은 패키지까지 그대로 둔다**(§2.2, §2.4): 2026-11-13 판은 enum 을 주인 도메인의 패키지로 옮겼다. 앱 사이에 함께 쓰는 것이 core-enum 뿐이라 옮기지 않는다.
3. **도메인과 `support` 는 `config` 를 import 하지 않는다**(§2.3): `config` 를 따로 두는 선택지에 붙인 설명에서 온 것이다. 도메인 코드가 지금 가져다 쓰는 설정 파일(캐시 이름, CloudFront 설정, worker 의 스케줄 설정)은 `support` 나 주인 도메인으로 간다.
4. **예외 처리기와 헬스 체크는 `config` 에 둔다**(§2.3): 2026-11-13 판의 `apps` 에 있던 것을 그대로 옮겼다. noguesstoday 는 예외 처리기를 support 모듈에 둔다.
5. **페이지 값 타입 3개는 `api.support` 로, `EnumCodeType` 은 core-enum 에 그대로**(§2.3): core-domain 의 `support.domain` 에 두려던 것이다.
6. **조합기는 `controller` 의 하위 패키지에 두고, 합치는 진입 계층은 다른 도메인의 Service 와 응답 타입을 쓸 수 있다**(§5.3, §5.4): front 를 미루면서 합치는 코드의 자리가 비어 noguesstoday 의 모양을 따랐다. 방향을 따르는 것은 2026-12-03 에 먼저 확인받았다(§14.1). 2026-12-07 에 진입 계층에서 다른 도메인의 Service 를 부르는 자리를 `controller.query` 로 좁혔다(§5.4, §14.1).
7. **결과 수 누적기의 준비 변경은 이동 단계 앞에 하지 않는다**(§4.2): 갈리는 곳이 두 모듈이 아니라 같은 모듈의 두 패키지가 됐다.
8. **워커의 전투 모델 파일은 `domain` 으로 간다**(§4.2): core-domain 의 클래스와 이름이 겹쳐 옮기지 못하던 예외가 없어졌다.
9. **경계 검사는 `architecture-test` 모듈 하나에 두고 네 앱을 함께 싣는다**(§8).

### 14.3 정하지 않은 것

1. **전투 통계의 이름에서 patch 를 빼는가**(2026-11-30 에 나온 질문): 배치의 `job.statistics.patch`·`domain.statistics.patch` 패키지, 그 안의 클래스 이름, 잡 이름에 붙은 Patch 다. 테이블·엔티티·통계 유형 enum 에는 이미 없다. 빼기로 하면 package·import 줄만 바꾸는 변경이 아니라서 이동 단계에 싣지 않고 그 앞의 준비 변경으로 한다.
2. **문자열 SQL 의 파일 목록이 쓰는 대상의 변화를 막지 못하는 한계를 메우는 방법**(§8.4, 2026-12-06).
3. **수집 쪽의 영문 이름과, 테이블 이름을 바꾸는 때**(§9, §9.2, 2026-12-06): 영문 이름은 클래스, core-enum 의 수집 enum 둘(수집 유형, 수집 대상 플레이어의 상태)의 타입 이름, db-core 의 패키지, 테이블 6개(수집 전투 둘과 그 팀원 행 둘, 수집 대상 플레이어, 수집 유형), §9 의 바깥 이름(잡 이름, CronJob 항목 이름, 워커 설정 키, 관리자 API 의 경로와 필드, 캐시 이름, 스레드 이름)에 쓴다(`54831a97`). 개념의 이름과 코드 이름을 바꾸는 때, 바깥 이름을 바꾸는 때는 정했다(§9, §14.1).

### 14.4 front 를 둘 때 정할 것

- 이름과 응답의 단위. 웹과 앱이 화면의 첫 응답을 함께 쓰는 것이 먼저면 화면 단위(`api.front`), 화면과 무관한 조회 결과를 함께 쓰는 것이 먼저면 기능 단위(`api.query`)다. 웹의 모바일 뷰와 비슷하게 만들 앱은 앞쪽을, 통합 검색은 뒤쪽을 가리킨다.
- 부분 실패를 응답에 담는 방법. 블록마다 신선도가 다르다. 통계는 캐시가 있고 프로필과 갱신 상태는 없다.
- 경로의 규칙.

2026-12-02 에 여기에 적었던 물음 넷은 2026-12-07 에 정해 §6.3 으로 옮겼다. front 는 다른 도메인의 Service 를 부르고, db-core 를 직접 읽지 않으며, 읽기만 하고, 자리는 core-api 안이다.

### 14.5 따로 가는 변경: 응답 감싸기

이 문서의 구조와는 따로 가는 변경이고 설계 문서를 따로 쓴다. 2026-12-03 에 확인받은 것은 다음과 같다.

- **응답을 `ApiResponse` 로 감싼다. 성공은 `result`, 오류는 `error` 에 담는다.** 성공만 감싸고 오류는 지금의 표준 형식(ProblemDetail)으로 두는 안은 고르지 않았다. 그 안에 붙인 근거는 오류 본문을 읽는 곳이 없다는 것이었다.
- **목록은 지금의 래퍼를 남겨 `{result:{content:[…]}}` 로 둔다.** `{result:[…]}` 은 고르지 않았다. 더 보기가 있는 목록은 어느 쪽이든 객체라서 래퍼를 남겨야 목록의 모양이 하나다.

패키지 이동과 다른 변경으로 하고 앱이 나오기 전에 한다는 것은 제안에 붙인 조건이고 따로 확인받지 않았다. `error` 의 필드와 전환 순서는 그 변경의 설계 문서에서 정한다.
