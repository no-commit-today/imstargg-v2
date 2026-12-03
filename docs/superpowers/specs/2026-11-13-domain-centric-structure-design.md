# 도메인 중심 구조 설계 (목표 구조)

- 작성일: 2026-11-13 (2026-11-23 과 2026-11-30 에 그날의 develop 기준으로 다시 검토했다. 2026-12-01 에 renewal 을 player 도메인으로 넓히고 방향을 brawlstars → player 로 둔 결정과, statistics·operation 이 brawlstars 를 바라보게 둔 결정을 반영했다. 2026-12-02 에 front 를 프론트 서버로 보는 결정을 반영했다)
- 대상: `imstargg-backend` 의 패키지·계층 구조와 그것을 지키는 규칙
- 상태: 목표 구조다. 구현 전이고 설계 검토 중이다. 지금 따를 규칙은 `imstargg-backend/AGENTS.md` 에 있고, 이 문서의 규칙은 단계가 병합될 때 그 문서로 들어간다(§10). 확인받은 것과 아직 확인받지 않은 것은 §14 에 있다. 2026-12-03 에 다시 검토하며 도메인 객체의 자리와 패키지의 모양을 바꿨고, 본문 일부는 아직 그 전의 모양이다(§14 맨 위)
- 기준 커밋: develop `0a665686`
- 본보기: noguesstoday 의 `noguesstoday-backend/docs/architecture.md`. 다른 점은 §11 에 모았다
- 관련: [1단계 문서](2026-11-13-core-domain-module-design.md), `docs/superdomain/DOMAIN.md`, `imstargg-backend/AGENTS.md`

## 1. 배경

지금 백엔드의 패키지는 계층이 먼저다. `com.imstargg.core.{api,application,domain,…}` 아래에 도메인이 온다. 그래서 한 도메인의 코드가 계층과 앱 모듈마다 흩어져 있다.

- 도메인 사이의 방향(DOMAIN.md 관계 표)을 검사할 수단이 없다. 모듈이 앱 기준이라 Gradle 의존으로는 도메인 경계가 잡히지 않는다.
- core-api 의 `application` 패키지에는 Service 15개와, DB·캐시·큐에 닿는 클래스 26개가 함께 있다.
- 여러 도메인의 결과를 합쳐 응답을 만드는 코드가 `QueryComposer` 2개, 컨트롤러 2개, 관리자 컨트롤러 1개에 나뉘어 있다.
- 배치의 집계·판정 로직은 core-batch 의 `domain` 에 있다. 43개 가운데 33개는 db-core 도 외부 라이브러리도 쓰지 않는 순수 코드인데, 다른 앱이 쓸 수 없는 자리에 있다.

대화에서 정한 것은 네 가지다.

1. 순수 도메인 객체는 core-domain 모듈 한 곳에 둔다.
2. 패키지를 도메인 먼저로 바꾼다. Gradle 모듈은 나누지 않는다.
3. noguesstoday 처럼 `implement` 계층을 둔다.
4. 여러 도메인을 합쳐 응답을 만드는 자리로 `front` 를 둔다. front 는 프론트 서버다. 다른 도메인의 Repository 를 직접 참조하고, front 의 application 만 응답 타입을 바로 돌려준다.

이 문서는 네 가지가 모두 들어간 끝 모습과 거기까지 가는 단계를 적는다. 단계마다 설계 문서를 따로 쓰고, 그 문서들은 이 문서를 따른다.

## 2. 패키지

### 2.1 규약

```text
com.imstargg.{도메인}.{역할}.{계층}[.{하위}]
```

- **도메인**: `brawlstars`, `player`, `statistics`, `operation`. DOMAIN.md 의 도메인 이름과 같다.
- **역할**: 코드가 들어 있는 모듈을 가리킨다.

  | 역할 | 모듈 |
  |---|---|
  | `domain` | core-domain |
  | `api` | core-api |
  | `admin` | core-admin |
  | `worker` | core-worker |
  | `batch` | core-batch |

- **계층**: 역할마다 정해져 있다(§3). `domain` 역할에는 계층이 없다.
- **하위**: 지금 있는 하위 패키지를 그대로 붙인다(예: `brawlstars.domain.battle`). 없어도 된다.

Gradle 모듈은 1단계가 끝난 모습 그대로다. 모듈이 경계를 지켜 주지 않으므로 경계는 테스트로 지킨다(§8).

### 2.2 최상위 패키지

| 최상위 패키지 | 내용 | 도메인인가 |
|---|---|---|
| `brawlstars` `player` `statistics` `operation` | 도메인 | 예 |
| `front` | 프론트 서버. 여러 도메인의 정보를 화면에 맞게 만들어 내주는 코드(§6) | 아니오 |
| `support` | 어느 도메인에도 속하지 않고 여러 도메인이 함께 쓰는 코드(§2.3) | 아니오 |
| `apps` | 실행 앱을 구성하는 코드. 설정, 예외 처리기, 헬스 체크 | 아니오 |
| `infrastructure` `client` | 지금 그대로 | 아니오 |

```text
com.imstargg
├── brawlstars
│   ├── domain[.player|.battle|…]                   core-domain
│   ├── api.{controller, application, implement}    core-api
│   ├── admin.{controller, application}             core-admin
│   ├── worker.{schedule, application, implement}   core-worker
│   └── batch.{job, implement}                      core-batch
├── player · statistics · operation                 같은 모양. 필요한 역할과 계층만 둔다
├── front
│   ├── api.{controller, application}               core-api
│   └── admin.{controller, application}             core-admin
├── support
│   ├── domain                                      core-domain
│   ├── api · admin · worker · batch                각 앱 모듈
│   └── http …                                      지금의 support 모듈
├── apps.{api, admin, worker, batch}                각 앱 모듈
└── infrastructure · client                         지금 그대로
```

- 네 앱의 Application 클래스와 테스트 베이스 클래스는 지금처럼 루트 패키지 `com.imstargg` 에 둔다. 컴포넌트 스캔의 기준이 바뀌지 않게 하려는 것이다.
- 의존 방향: `apps` → 도메인·front → `support`. 도메인·front·support 는 `apps` 를 import 하지 않는다.

### 2.3 도메인에 속하지 않는 코드: `support`

어느 도메인에도 속하지 않는 코드는 모두 `support` 아래에 둔다. 도메인과 같은 모양으로 역할을 붙인다.

| 패키지 | 내용 | 지금 있는 것 |
|---|---|---|
| `support.domain` | 순수 타입. core-domain 에 있다 | 페이지 값 타입 3개(`OffsetLimit`, `Page`, `Slice`), 코드를 가진 enum 의 인터페이스 `EnumCodeType`, 한국 시간대 상수와 날짜 변환(지금은 db-core 루트) |
| `support.api` | core-api 의 여러 도메인이 쓰는 코드 | 목록·페이지 응답 봉투, 오류 어휘(`CoreException` 등), 페이지 변환 확장 함수 |
| `support.batch` | core-batch 의 여러 도메인이 쓰는 코드 | 알림 발송, 잡 파라미터, QueryDSL·트랜잭션 보조 |
| `support.admin` `support.worker` | 위와 같다 | 이미지 저장, 멀티파트 변환 등 |

`support` 는 도메인을 import 하지 않는다. 지금 core-batch 의 `support` 패키지에는 도메인 코드도 섞여 있다(공식 블로그 읽기와 사전 갱신의 core-api 호출은 brawlstars, 게임 데이터 공개 리포 읽기는 operation). 이런 파일은 주인 도메인으로 간다.

### 2.4 지금 패키지가 가는 곳

파일별 대응표는 2단계 문서에서 만든다. 여기에는 묶음만 적는다.

| 지금 | 파일 수 | 목표 |
|---|---|---|
| `core.enums` | 30 | 주인 도메인의 `{d}.domain`(brawlstars 21, statistics 5, player 2, operation 1). `EnumCodeType` 은 `support.domain` |
| `core.domain.{d}` | 61 | `{d}.domain`. 지금의 `renewal` 은 `player.domain` 으로 간다 |
| `core.domain` 루트 | 3 | `support.domain` |
| core-api `core.application.{d}` 의 Service | 15 | `{d}.api.application` |
| core-api `core.application.{d}` 의 Repository·캐시 래퍼·메시지 발행 | 26 | `{d}.api.implement` |
| core-api `core.infrastructure` | 5 | 도메인 것 2개는 `{d}.api.implement`, 페이지 변환 3개는 `support.api` |
| core-api `core.api.controller.v1` 의 컨트롤러·요청·응답 | 52 | 한 도메인만 쓰면 `{d}.api.controller`, 둘 이상을 쓰면 `front.api.controller` |
| core-api `core.api.query` | 2 | `front.api.application` |
| core-api 의 공용 요청·응답 타입, `core.error`, `core.api.error`, `core.config`, 헬스 체크 | 21 | 앱 구성만 하는 것은 `apps.api`, 도메인 코드가 import 하는 것(캐시 이름, 오류 어휘 등)은 `support.api` |
| core-worker `consumer`·`schedule`·`application`·`domain` | 28 | `{d}.worker.{consumer,schedule,application,implement}` |
| core-batch `job`·`support` | 81 | `{d}.batch.{job,implement}`, `support.batch` |
| core-batch `domain` | 43 | 순수한 30개는 core-domain 의 `{d}.domain`, 나머지 13개는 `{d}.batch.implement`(§4.2) |
| db-core 루트의 한국 날짜 파일 | 1 | `support.domain`(§4.2) |
| core-admin `controller`·`request`·`response`·`application` | 73 | `{d}.admin.{controller,application}`, `front.admin`, `support.admin` |
| core-worker·core-batch·core-admin 의 `config` | 12 | 앱 구성만 하는 것은 `apps.{앱}`, 도메인 코드가 import 하는 설정 값은 그 도메인이나 `support.{역할}` |

enum 30개에 주인 도메인을 매기고 import 하는 파일 297개와 대조했다. 경로와 DOMAIN.md 의 `패키지:` 줄로 도메인이 정해지는 224개에서 관계 표와 반대 방향인 import 는 없었다. 나머지 73개(컨트롤러·응답·관리자 루트처럼 파일마다 도메인을 정해야 하는 것)는 2단계 문서에서 대응표를 만들며 확인한다.

위 대조는 관계가 `renewal → brawlstars` 이던 때의 것이다. 2026-12-01 에 관계가 `brawlstars → player` 로 뒤집혔다. enum 에는 반대 방향이 없다. player 의 enum 은 갱신 상태와 유형 둘이고, 갱신 코드는 brawlstars 의 enum 을 쓰지 않는다. 타입에는 있다. core-api 의 갱신 코드 파일 5개가 brawlstars 의 태그 타입을 쓴다(§7).

## 3. 역할별 계층

| 역할 | 진입 | application | implement |
|---|---|---|---|
| `api` | `controller` | Service | Repository, 캐시 래퍼, 엔티티 변환, 메시지 발행, 다른 도메인의 Service 호출 |
| `worker` | `consumer`, `schedule` | Service | 반영·실행 컴포넌트, 엔티티 위에 만든 작업 모델, 외부 API 호출 |
| `batch` | `job` | 지금은 없다 | 엔티티를 만드는 집계 보조, 알림 메시지, 외부 라이브러리로 읽는 코드 |
| `admin` | `controller` | Service | 두지 않는다 |

- **application**: Service 가 있는 자리다. 유스케이스의 흐름을 적는다.
- **implement**: 외부 요소와 닿는 컴포넌트의 자리다. DB, 캐시, 큐, 외부 API, 다른 도메인이 외부 요소다.
- **참조 방향**: 진입 → Service → implement → 외부 요소. 한 방향이다.
  - Service 는 다른 Service 를 부르지 않는다.
  - implement 는 같은 도메인의 Service 를 부르지 않는다. implement 끼리는 부를 수 있다.
  - 진입 계층은 implement 를 부르지 않는다.
- **JPA 와 db-core**: `api` 역할에서는 implement 만 import 한다. `admin`·`worker`·`batch` 역할은 어디서나 쓸 수 있다. 지금 코드가 그렇고, superdomain 컨벤션도 관리자·워커·배치를 예외로 둔다.
- **요청·응답 타입**: `controller` 의 하위 패키지에 둔다. application 과 implement 는 응답 타입을 모른다. 예외는 front 하나다(§6).
- 역할과 계층은 필요한 것만 만든다. 인터페이스로 나누지 않고 구체 클래스를 쓴다.

core-api 는 지금 코드가 이미 이 모양이다. Service 15개 가운데 db-core 나 JPA 를 import 하는 것이 없고, Service 가 다른 Service 를 부르는 곳도 없다.

## 4. 도메인 객체의 자리

### 4.1 규칙

1. **순수 도메인 객체는 core-domain 에만 둔다.** enum, 값 타입, 모델, 정책·계산이 모두 해당한다. 패키지는 `{d}.domain` 이다.
2. **core-domain 은 순수 Kotlin 이다.** 표준 라이브러리와 자기 모듈의 패키지만 import 한다.
3. **앱 모듈에는 `domain` 패키지가 없다.** 엔티티나 외부 API 응답을 직접 다루는 코드는 그 역할의 implement 에 둔다.
4. **어느 도메인에도 속하지 않는 순수 타입은 `support.domain` 에 둔다.**

1 ~ 3 은 1단계 문서 §2.1 과 같고 패키지 이름만 바뀐다. 옮기는 것과 합치는 것이 다르다는 점도 같다(1단계 문서 §2.3).

### 4.2 워커·배치의 `domain` 이 가는 곳

2단계에서 앱의 `domain` 패키지를 없앤다. 그 안의 파일은 하나의 기준으로 갈린다. **db-core, 외부 클라이언트, 외부 라이브러리에 직접 또는 다른 파일을 거쳐 기대면 implement 로 가고, 기대지 않으면 core-domain 으로 간다.** 파일 단위로 가르는 것은 2026-11-23 에 확인받았다.

| | 전체 | core-domain | implement |
|---|---|---|---|
| core-batch `domain` | 43 | 30 | 13 |
| core-worker `domain` | 4 | 0 | 4 |

db-core 루트의 한국 날짜 파일(한국 시간대 상수와 날짜 변환 함수)도 함께 옮긴다. 표준 라이브러리만 쓰는 파일이고 네 앱과 db-core 가 쓴다. 이 파일이 `support.domain` 으로 가면 경쟁전 시즌 캐시가 db-core 에서 풀려 30개에 든다. 옮기지 않으면 29개가 넘어가고 14개가 남는다. 이 상수는 #89 에서 시간대 정의를 한 곳으로 모은 것이고, 옮겨도 정의는 한 곳이다.

배치에 남는 13개는 다음과 같다.

- 직접 기대는 것 6개: db-core 를 쓰는 4개(결과 수 누적기, 보유 통계 누적기와 그 결과, 뉴스 알림 메시지), 배치의 알림 발송 코드를 쓰는 1개(게임 버전 알림 메시지), JSON 라이브러리를 쓰는 1개(뉴스 본문 추출).
- 거쳐서 기대는 것 4개: 결과형 집계기 4개가 결과 수 누적기를 쓴다.
- 모듈 밖에 열지 않은(`internal`) 키 3개: 보유 통계 누적기만 쓴다.

파일 단위로 가르면 하위 패키지 다섯이 두 모듈로 나뉜다.

| 하위 패키지 | core-domain | implement |
|---|---|---|
| `battle`(경쟁전 시즌 캐시) | 1 | 0 |
| `operation`(브롤러 변경 감지, 게임 버전 감지, 피드백 요약) | 11 | 1 |
| `statistics` 루트(통계 전투, 봇 판정·감시, 키) | 10 | 1 |
| `statistics.patch`(패치 통계 집계) | 5 | 4 |
| `statistics.ownership`(보유 통계) | 1 | 5 |
| `news`(공식 뉴스) | 2 | 2 |

`statistics.patch` 는 집계기 인터페이스와 순위형 집계기가 넘어가고 결과형 집계기 4개가 남는다. 같은 일을 하는 다섯이 두 모듈에 갈리는 모양이다.

**준비 변경 하나를 2단계 앞에 하면 갈리는 곳이 줄어든다.** 결과 수 누적기가 엔티티의 임베디드 타입 대신 순수 타입을 내게 하는 것이다. 누적기는 import 한 줄과 메서드 두 개의 시그니처로만 엔티티에 묶여 있고, core-batch 의 운영 코드에서 그 임베디드 타입을 이름으로 쓰는 곳은 누적기 파일뿐이다. 풀면 누적기와 결과형 집계기 4개가 함께 넘어가 `statistics` 루트와 `statistics.patch` 가 통째로 core-domain 에 간다. 4단계의 항목이고 2단계와 따로 할 수 있다. 변경의 크기는 그 항목의 문서에서 확인한다.

준비 변경을 하면 35개가 넘어가고 8개가 남는다. 갈리는 하위 패키지는 `operation`, `statistics.ownership`, `news` 셋이고, 남는 쪽은 엔티티를 직접 만들거나 알림·JSON 라이브러리를 쓰는 코드다.

확인한 것과 남는 것은 다음과 같다.

- 2026-11-30 에 30개와 한국 날짜 파일을 패키지 이름 그대로 core-domain 으로 임시로 옮겨 전 모듈의 운영·테스트 코드를 컴파일했다. 통과했고 되돌렸다. 컴파일만 확인했고 테스트는 돌리지 않았다.
- 배치 `domain` 의 클래스 50개 가운데 core-domain 의 클래스와 이름이 겹치는 것은 없다.
- 옮기는 파일의 테스트를 어디에 둘지는 2단계 문서에서 정한다. 통계 전투의 테스트 픽스처를 옮기는 클래스의 테스트 5개와 배치에 남는 테스트 13개가 함께 쓰는데, 픽스처 함수가 `internal` 이라 모듈을 넘어 쓸 수 없다. 테스트를 core-batch 에 그대로 두는 방법과 픽스처를 core-domain 의 testFixtures 로 여는 방법이 있다.
- 워커의 4개는 모두 implement 로 간다. 3개는 엔티티와 외부 응답을 직접 다룬다. 전투 모델 파일 1개는 외부 의존이 없지만 그 안의 `Battle`·`BattleEvent` 가 core-domain 의 클래스와 이름이 겹친다. 이 파일이 규칙 1 의 유일한 예외이고 4단계에서 이름을 정해 옮긴다.

## 5. 도메인 사이

### 5.1 방향

DOMAIN.md 관계 표를 따른다. 지금은 넷이다. `brawlstars → player`, `statistics → brawlstars`, `operation → brawlstars`, `operation → statistics`. brawlstars 는 외부(공식 API)와 맞닿은 도메인이라 최대한 바깥에 둔다. 다른 도메인이 아예 바라보지 않게 하는 것은 아니어서 statistics 와 operation 은 brawlstars 를 바라본다. player 는 brawlstars 를 모른다. 갱신은 player 가 접수하고 brawlstars 가 메시지를 받아 실행한 뒤 갱신 상태를 바꾼다. operation 은 다른 도메인을 읽기만 하고, 다른 도메인은 operation 에 의존하지 않는다.

### 5.2 접근하는 방법

| 다른 도메인의 무엇을 | 어디서 | 조건 |
|---|---|---|
| `domain` 의 타입 | 어디서나 | 관계 표의 방향 안에서. 다른 도메인의 객체는 ID 로 가리킨다 |
| Service(`{역할}.application`) | 자기 implement 에서만 | 관계 표의 방향 안에서 |
| db-core·redis-core 에 있는 그 도메인의 패키지 | 자기 implement 에서(관리자·워커·배치는 §3 의 예외 범위에서) | 관계 표에 '데이터 읽기'가 있는 방향만. 읽기만 한다 |
| implement, 진입 계층 | 쓸 수 없다 | |

지금 규칙은 "다른 도메인의 데이터가 필요하면 그 도메인의 Repository 를 직접 주입한다"이다. 이 규칙을 위 표로 바꾼다. Repository 는 도메인의 내부 구현이고, 다른 도메인에 여는 창구는 Service 하나로 둔다.

앱 모듈이 역할 기준이라 다른 역할의 Service 는 클래스패스에 없다. core-api 의 코드는 다른 도메인의 `api.application` 만 부를 수 있다.

front 는 도메인이 아니어서 이 표를 따르지 않는다. 다른 도메인의 Repository 를 바로 쓴다(§6.3).

### 5.3 공개 패키지

다른 도메인이 볼 수 있는 패키지는 둘이다.

- `{d}.domain` 과 그 하위 패키지
- `{d}.{역할}.application` 과 그 하위 패키지

그 밖의 패키지(`implement`, `controller`, `consumer`, `schedule`, `job`)는 다른 도메인이 볼 수 없다. front 는 도메인이 아니어서 이 목록을 따르지 않고 §6.3 을 따른다.

## 6. front

### 6.1 무엇인가

프론트 서버다. 화면(사용자 프론트엔드, 관리자 프론트엔드)에 딱 맞게 여러 도메인의 정보를 만들어 내준다. 도메인이 아니다. 고유한 개념과 규칙이 없기 때문이다. 그래서 도메인 사이의 접근 규칙(§5.2)을 따르지 않고 다른 도메인의 Repository 를 직접 참조한다(§6.3). DOMAIN.md 에는 도메인으로 더하지 않고 '의존으로 세지 않는 코드'의 자리로 적는다.

### 6.2 무엇이 들어가나

**두 도메인 이상을 합쳐 응답하는 엔드포인트**가 들어간다. 한 도메인만 쓰는 엔드포인트는 그 도메인의 `controller` 에 둔다.

지금 해당하는 것은 다음과 같다.

| 모듈 | 대상 | 합치는 것 |
|---|---|---|
| core-api | 통계 컨트롤러 2개와 `QueryComposer` 2개 | statistics 의 통계에 brawlstars 의 브롤러를 붙인다 |
| core-api | 전적 컨트롤러, 이벤트 컨트롤러 | brawlstars 의 전적·이벤트에 statistics 의 통계 수집 유형을 붙인다 |
| core-admin | 이벤트 모드 컨트롤러 | brawlstars 의 모드에 statistics 의 통계 수집 유형을 붙인다 |

front 의 역할은 `api` 와 `admin` 둘이다. 배치는 §6.4 를 따른다.

### 6.3 계층과 규칙

```text
front.api.controller  →  front.api.application  →  다른 도메인의 implement
   (응답 타입도 여기)        (Service. 응답을 돌려준다)   (Repository, 캐시 래퍼)
```

- **front 의 Service 는 다른 도메인의 Repository 를 바로 쓴다.** 도메인은 다른 도메인을 Service 로만 부르지만(§5.2) front 는 그 규칙을 따르지 않는다. 다른 도메인의 `{d}.api.implement` 에 있는 Repository 와 캐시 래퍼를 주입받는다.
- **front 에는 implement 를 두지 않는다.** 두면 넘겨주기만 하는 계층이 된다.
- **front 는 읽기만 한다.** 다른 도메인의 데이터를 바꾸는 일은 그 도메인의 Service 가 한다.
- **front 의 Service 도 다른 Service 를 부르지 않는다.** §3 의 규칙 그대로다. 그래서 지금 도메인의 Service 에 있는 조회 흐름이 front 로 온다. 컴포저 2개가 부르는 Service 메서드는 14개인데(통계 12, 플레이어 브롤러 통계 1, 브롤러 1), 12개는 Repository 로 넘겨주기만 하고 2개에 흐름이 있다(최근 패치 고르기, 패치가 없을 때의 오류). 전적·이벤트 컨트롤러가 부르는 메서드는 6개이고 4개에 흐름이 있다(플레이어 확인, 이벤트가 없을 때의 오류, 경쟁전 시즌 고르기, 맵 이름 검색). 3단계 문서에서 다시 센다.
- **front 의 application 만 응답 타입을 import 하고 돌려준다.** 자기 응답 타입과 다른 도메인의 응답 타입(예: 브롤러 응답)을 모두 쓸 수 있다. 도메인 객체나 DTO 를 따로 만들지 않는다.
- **front 에는 `domain` 패키지가 없고 계산을 두지 않는다.** 계산은 주인 도메인의 객체가 한다. 지금 컴포저에 있는 역할별 합산은 statistics 로 옮긴다.
- **front 는 db-core 를 직접 읽지 않는다.** 데이터는 다른 도메인의 Repository 로 받는다.
- **아무도 front 를 import 하지 않는다.**
- **`front.admin` 의 모양은 정하지 않았다.** 관리자의 도메인 코드에는 implement 가 없어(§3) 바로 쓸 Repository 가 없다. 관리자의 Service 는 db-core 를 직접 읽는다. front 가 db-core 를 직접 읽는지(§14)에 달려 있다.

### 6.4 배치 잡은 front 가 아니다

배치 잡은 결과를 쓰는 도메인의 `{d}.batch.job` 에 둔다. 다른 도메인의 데이터를 읽는 것은 §5.2 를 따른다. 랭킹 플레이어의 사전 갱신 잡은 랭킹을 읽어 갱신을 요청하는 brawlstars 의 잡이다. 직접 쓰는 테이블이 없고, player 에 두면 player 가 brawlstars 의 랭킹을 읽게 된다. 지금 패키지는 `job.renewal` 이다.

지금 DOMAIN.md 는 "core-batch 의 Job 구성"을 의존으로 세지 않는다. 이 예외를 없앤다. 잡이 다른 도메인을 읽는 방향을 세어 보면 statistics → brawlstars, brawlstars → player, operation → brawlstars·statistics 로 관계 표와 같다. 반대 방향은 brawlstars 의 이벤트 동기화 파일 2개뿐이고, 이미 DOMAIN.md '알려진 어긋남'에 있다.

## 7. 지금 코드에서 규칙과 어긋나는 곳

2단계는 코드를 고치지 않고 옮기기만 한다. 그래서 아래 항목은 2단계에서 '알려진 위반'으로 고정하고(§8.3) 뒤 단계에서 푼다. 목록은 2단계 문서에서 테스트를 실제로 돌려 다시 뽑는다.

| 어긋나는 곳 | 어긋나는 규칙 | 푸는 단계 |
|---|---|---|
| core-api 의 갱신 Service(player)가 brawlstars 의 Repository 3개를 주입받고(삭제 여부·점검 확인), 갱신 코드 파일 5개가 brawlstars 의 태그 타입을 쓴다 | 방향. player → brawlstars 는 관계 표와 반대다(DOMAIN.md 어긋남 6). 다른 도메인의 implement 는 쓸 수 없다 | 4 |
| 워커의 갱신 실행 Service 2개(brawlstars)가 player 의 갱신 조회·상태 변경 컴포넌트를 직접 부르고, 플레이어 쪽은 통계 수집도 부른다 | 다른 도메인은 Service 로, implement 에서만. brawlstars → statistics 는 관계 표와 반대다(DOMAIN.md 어긋남 1) | 4 |
| 워커의 플레이어 반영 컴포넌트가 statistics 의 캐시를 지운다 | 방향. DOMAIN.md 어긋남 1 | 4 |
| 워커의 통계 수집 Service 가 brawlstars 의 점검 확인 컴포넌트를 직접 부른다 | 다른 도메인은 Service 로, implement 에서만 | 4 |
| 워커의 전투 생성 코드가 statistics 쪽에 있는 전투 키를 쓴다 | 방향. DOMAIN.md 어긋남 2 | 4 |
| 배치에서 brawlstars 의 이벤트 동기화 파일 2개가 statistics 의 엔티티를 읽는다 | 방향. DOMAIN.md 어긋남 3 | 4 |
| front 로 간 컴포저 2개와 컨트롤러 3개가 다른 도메인의 Service 를 부른다 | front 에서는 Service 가 다른 도메인의 Repository 를 바로 쓰고 다른 Service 를 부르지 않는다(§6.3) | 3 |
| 워커의 전투 모델 파일 1개가 외부 의존 없이 implement 에 남는다(§4.2). 테스트로 고정되지 않아 사람이 관리한다 | 순수 도메인 객체는 core-domain | 4 |

## 8. 경계를 지키는 테스트

테스트 전용 모듈 `architecture-test` 에 둔다. 1단계에서 만든다. 도메인 사이는 Spring Modulith 가, 도메인 안과 front·소스 수준은 Konsist 가 맡는다. 같은 규칙을 두 도구에 두지 않는다.

### 8.1 도메인 사이: Spring Modulith

- **모듈**: `com.imstargg` 바로 아래 패키지 가운데 `front`, `support`, `apps`, `infrastructure`, `client` 를 뺀 것이다. 새 최상위 패키지는 자동으로 도메인이 된다.
- **공개 패키지**: §5.3.
- **검사**
  - 코드의 도메인 사이 의존이 허용 관계 안에 있다. 허용 관계는 DOMAIN.md 관계 표를 테스트에 옮겨 적는다.
  - 코드의 도메인마다 허용 관계가 선언돼 있다.
  - 다른 도메인은 공개 패키지로만 접근한다.
- Modulith 의 `verify()`(순환과 비공개 패키지 접근을 한 번에 본다)는 4단계에서 켠다. `verify()` 는 위반을 항목별로 고정할 수 없어서, 알려진 위반(§7)이 남아 있는 동안은 위 검사를 목록과 대조하는 방식으로 돌린다(§8.3).
- Modulith 는 `front` 와 `infrastructure` 를 보지 않는다. front 의 규칙과 db-core·redis-core 를 거치는 의존은 Konsist 가 본다.

### 8.2 도메인 안·front·소스 수준: Konsist

| 검사 | 내용 | 들어오는 단계 |
|---|---|---|
| core-domain 순수성 | core-domain 은 표준 라이브러리와 자기 패키지만 import 한다 | 1 |
| `domain` 패키지의 자리 | 패키지에 `domain` 이 들어간 운영 코드는 core-domain 에만 있다 | 1. 워커·배치 예외는 2에서 지운다 |
| JPA 의 자리 | `api` 역할에서 JPA 와 db-core 는 implement 만 import 한다 | 2 |
| 계층 방향 | Service 는 다른 Service 를, implement 는 같은 도메인의 Service 를, 진입 계층은 implement 를 import 하지 않는다 | 2 |
| 다른 도메인의 Service | 다른 도메인의 `application` 은 implement 에서만 import 한다 | 2 |
| 데이터의 주인 | `{x}` 의 코드는 db-core·redis-core 의 `{x}` 패키지와, 관계 표에 '데이터 읽기'가 있는 도메인의 패키지만 import 한다 | 2 |
| 응답 타입 | application 과 implement 는 `controller` 를 import 하지 않는다. `front` 의 application 은 예외다 | 2 |
| front | 도메인·support 는 front 를 import 하지 않는다. front 는 db-core 를 import 하지 않고 `domain`·`implement` 패키지를 두지 않는다. front 의 application 은 다른 도메인의 `implement` 를 import 할 수 있다 | 2 |
| apps | 도메인·front·support 는 `apps` 를 import 하지 않는다 | 2 |

### 8.3 알려진 위반을 고정하는 방법

- 위반마다 (출발 파일 → 대상 패키지)를 테스트 안의 목록에 적고, 이유와 푸는 단계를 주석으로 단다.
- 목록에 없는 위반이 생기면 실패한다.
- 목록에 있는데 코드에서 사라진 항목이 있어도 실패한다. 목록이 줄어들기만 하게 하려는 것이다.
- Konsist 에는 위반을 고정하는 기능이 없어 테스트가 목록과 직접 대조한다. Modulith 쪽에서 의존을 파일 단위로 꺼내는 방법은 2단계 문서에서 noguesstoday 의 `architecture-test` 소스와 Modulith 문서로 확인한다.

## 9. 단계

| 단계 | 내용 | 운영 코드가 바뀌는가 | 문서 |
|---|---|---|---|
| 1 | 모듈 이름을 바꾸고 core-api 의 도메인 패키지를 core-domain 으로 옮긴다 | 바뀌지 않는다 | [1단계 문서](2026-11-13-core-domain-module-design.md) |
| 2 | 패키지를 §2 의 모양으로 옮기고 계층을 §3 의 모양으로 나눈다 | package·import 줄과 캐시 키 버전만 | 따로 쓴다 |
| 3 | front 를 §6.3 의 모양으로 만든다. core-api 가 먼저고 core-admin 이 뒤다 | 바뀐다 | 따로 쓴다 |
| 4 | 알려진 위반을 풀고 흩어진 규칙을 모은다. 항목마다 따로 한다 | 바뀐다 | 항목마다 쓴다 |

3과 4는 서로 기다리지 않는다. 4단계의 항목 가운데 §4.2 의 준비 변경(결과 수 누적기)은 2단계 앞에 하길 권한다.

### 9.1 2단계의 성격

- **옮기기만 한다.** 고치는 줄은 `package` 줄과 `import` 줄이다. 같은 패키지에 있던 파일이 다른 패키지로 갈라지면 import 줄이 새로 생긴다.
- **모듈을 넘는 파일은 두 묶음뿐이다.** core-batch 의 순수 도메인 파일과 db-core 루트의 한국 날짜 파일이 core-domain 으로 간다(§4.2). 그 밖의 파일은 자기 모듈 안에서 움직인다.
- **규칙 위반은 고치지 않고 고정한다**(§7, §8.3).
- **예외가 하나 있다.** Redis 통계 캐시는 값과 함께 클래스 이름을 저장한다. 패키지가 바뀌면 저장된 이름이 맞지 않으므로 Redis 에 저장하는 통계 조회 6개의 캐시 키 버전을 올린다.
- 대상은 다섯 모듈(core-domain 과 네 앱)의 Kotlin 파일 646개다(운영 456, 테스트 190). 루트 패키지의 Application·테스트 베이스 클래스만 빠진다. db-core 와 redis-core 도 enum 의 import 줄이 바뀐다(65개).
- 이름이 겹쳐 옮기지 못하는 파일은 워커의 전투 모델 하나다(§4.2). enum 과 도메인 클래스 사이, 각 앱 모듈의 운영 코드 안에는 같은 이름의 파일이 없다.
- 바뀌는 패키지 이름을 문자열로 쓰는 곳은 관리자의 이미지 정리 로거 하나이고, 이 이름은 그대로 둔다.

2단계 문서에서 정할 것은 다음과 같다.

- 파일별 대응표. 컨트롤러·응답·관리자 루트·배치 `support` 처럼 파일마다 도메인을 정해야 하는 것이 들어간다.
- 실행 앱 모듈 네 개를 Modulith 가 읽게 하는 방법.
- 로거 이름이 바뀌어 영향을 받는 로그 알림과 대시보드.
- 진행 중인 브랜치와의 충돌. 다른 워크트리가 36개 있다. 한 번에 할지 모듈별로 나눌지도 여기서 정한다.

### 9.2 3단계에서 하는 일

- 컴포저 2개를 front 의 Service 로 바꾸고, 다른 도메인의 Service 대신 Repository 를 바로 쓰게 한다.
- 전적·이벤트 컨트롤러가 합치던 일을 front 의 Service 로 옮긴다. 관리자의 이벤트 모드 컨트롤러는 `front.admin` 의 모양을 정한 뒤에 바꾼다(§6.3).
- 부르는 곳이 없어진 도메인의 Service 는 지운다. 지금 세면 api 역할의 Service 15개 가운데 8개다(statistics 의 6개 전부, brawlstars 의 전적·이벤트 2개). statistics 의 api 역할에는 implement 만 남는다. 3단계 문서에서 다시 센다.
- 역할별 합산을 statistics 의 도메인 객체로 옮긴다.
- 테스트를 맞춘다. 통계 컴포저는 Spring 컨텍스트를 띄우는 테스트가 있다. 플레이어 통계 컴포저는 직접 검증하는 테스트가 없고, 컨트롤러 테스트가 컴포저를 모킹한다.
- 새 클래스 이름은 3단계 문서에서 용어 사전과 대조해 정한다. `front` 를 사전에 등록한다.

### 9.3 4단계의 항목

- §7 의 알려진 위반.
- 결과 수 누적기가 순수 타입을 내게 한다(§4.2. 2단계 앞에 하길 권한다).
- 보유 통계 누적기와 뉴스 쪽에 남은 파일을 순수한 부분과 엔티티를 만드는 부분으로 나눌지 정한다.
- 갱신 상태 전이를 순수 모델 하나로 모은다. 지금은 core-domain 의 모델, db-core 의 엔티티, enum 세 곳에 있다.
- 통계 수집 필터를 워커의 저장 컴포넌트에서 떼어 순수 정책으로 만든다.
- 워커의 전투 모델의 이름을 정해 core-domain 으로 옮긴다.
- DOMAIN.md '알려진 어긋남' 가운데 목표가 '정하지 않음'인 셋(공식 API 직접 호출, frontend 의 타입 사용, player 의 갱신 접수가 brawlstars 를 부르는 것)은 그때 정한다.
- 알려진 위반이 모두 풀리면 `verify()` 를 켠다.

## 10. 규칙이 문서에 들어가는 때

`imstargg-backend/AGENTS.md` 는 지금 따를 규칙이다. 이 문서의 규칙은 해당 단계의 변경과 같은 PR 에서 옮겨 적는다. DOMAIN.md 는 `/superdomain:domain` 으로 고친다.

| 규칙 | 단계 | AGENTS.md | DOMAIN.md |
|---|---|---|---|
| 순수 도메인 객체는 core-domain | 1 | "Bounded Context & 도메인 모델", 모듈 구조와 의존 | `패키지:` 줄과 '의존으로 세지 않는 코드'의 core-enum |
| 패키지 규약과 역할별 계층 | 2 | "Key Patterns" 의 패키지와 "Application Layer Repository" | `패키지:` 줄 전부 |
| 다른 도메인은 Service 로, implement 에서만 | 2 | "Service ↛ Service 의존 금지" 의 "다른 도메인의 Repository 를 직접 주입" 부분 | 바꾸지 않는다 |
| 배치 잡은 의존으로 센다 | 2 | 없음 | '의존으로 세지 않는 코드' |
| front | 2(자리), 3(규칙 전부) | "QueryComposer" 항목 | '의존으로 세지 않는 코드' |
| 알려진 위반 해소 | 4 | 해당 항목 | '알려진 어긋남' |

결정 기록은 단계가 병합될 때 `/superdomain:adr` 로 남긴다. 1단계는 core-domain 과 도메인 객체를 두는 자리, 2단계는 패키지 규약·계층·도메인 사이 접근, 3단계는 front 다.

## 11. noguesstoday 와 다른 점

| 항목 | noguesstoday | 여기 | 이유 |
|---|---|---|---|
| 모듈 | 도메인 × 역할마다 모듈 | 앱 모듈 그대로. 패키지로만 나눈다 | 모듈을 나누지 않기로 정했다 |
| 순수 도메인 모듈 | 도메인마다 `{d}-domain` | core-domain 하나 | 1단계 문서 §8 |
| 다른 도메인이 부르는 Service | 전용 모듈의 `{d}.application`. 역할 모듈의 Service 는 비공개 | `{d}.{역할}.application` | 전용 모듈이 없다 |
| 여러 도메인을 합치는 코드 | 컨트롤러 계층의 하위 패키지 | `front`. Service 가 다른 도메인의 Repository 를 바로 쓰고 응답을 돌려준다 | front 를 프론트 서버로 본다. 합친 결과를 담을 타입도 따로 만들지 않는다 |
| JPA 를 어디서나 쓰는 역할 | 배치 | 관리자·워커·배치 | 지금 코드가 그렇다 |
| 실행 앱 | `apps` 아래 별도 모듈 | 앱 모듈 안의 `apps.{앱}` 패키지 | 모듈을 나누지 않는다 |
| 공용 코드 | `support` 아래 모듈 | `support.{역할}` 패키지. 일부는 지금의 support 모듈 | 모듈을 나누지 않는다 |

## 12. 비용과 위험

- **2단계가 크다.** 파일 646개의 경로가 바뀐다. 진행 중인 브랜치는 git 의 이름 변경 추적으로 대부분 병합되지만, 옛 경로에 새 파일을 더한 브랜치는 손으로 옮겨야 한다. main 핫픽스의 backmerge 도 같다.
- **배치 로직을 고치면 세 앱의 버전이 함께 오른다.** 배치의 집계·판정 로직이 core-domain 으로 가면, 릴리즈 스킬은 그 변경을 core-api·core-worker 에도 적용한다. 1단계에서 받아들인 것은 core-api 의 도메인 모델에 대해서였다. 2026-11-13 부터 열흘 동안 배치의 `domain` 을 고친 커밋은 14개로, core-api 의 `domain`(9개)이나 core-enum(8개)보다 많다. 버전이 함께 오르는 횟수가 그만큼 는다.
- **통계 캐시가 한 번 비워진다.** 캐시 키 버전을 올리면 배포 직후 통계 조회가 DB 로 간다. 만료가 30분인 캐시라 평소에도 30분마다 다시 채워진다. 배포 직후에 한꺼번에 비는 점만 다르다.
- **로거 이름이 바뀐다.** 로거 이름으로 건 알림이나 대시보드가 있으면 함께 고쳐야 한다. 2단계 문서에서 확인한다.
- **조회의 흐름이 front 로 온다.** front 의 Service 는 다른 도메인의 Repository 를 바로 쓰고 다른 Service 를 부르지 않는다. 그래서 지금 도메인의 Service 에 있는 조회 흐름 6개(§6.3)가 front 에 놓이고, api 역할의 Service 8개가 없어져 statistics 의 api 역할에는 Service 가 남지 않는다(§9.2). 같은 흐름이 한 도메인만 쓰는 엔드포인트에도 필요해지면 두 곳에 적게 된다.
- **워커의 위반을 푸는 일은 설계가 필요하다.** 갱신 실행은 한 클래스가 세 도메인을 다룬다. 4단계에서 항목마다 설계한다.
- **이름이 겹친다.** `Player`, `Club`, `Battle`, `BattleEvent` 가 core-domain 과 워커에 있다. 패키지가 달라 컴파일에는 문제가 없다.

## 13. 버린 안

- **front 도 다른 도메인을 Service 로만 부른다.** 2026-12-01 까지의 안이다. front 의 implement 가 넘겨주기만 하는 계층이 된다(메서드 14개). front 는 프론트 서버라서 도메인과 달리 다른 도메인의 Repository 를 직접 참조할 수 있다.
- **front 에 합친 결과를 담는 타입을 따로 둔다.** application 이 응답 타입을 모르게 할 수 있지만 엔드포인트마다 타입이 셋(도메인 결과, 합친 결과, 응답)이 된다. front 에는 도메인 객체라 할 것이 없어 버렸다.
- **패키지만 먼저 옮기고 implement 는 나중에 나눈다.** 같은 파일이 두 번 움직인다.
- **Gradle 모듈까지 도메인 × 역할로 나눈다.** 경계를 컴파일러가 지켜 주지만 모듈이 스무 개 가까이 된다. 모듈을 나누지 않기로 정했다.
- **워커·배치의 `domain` 패키지를 예외로 남긴다.** 47개가 모두 한 번 더 움직여야 하고 "앱에 `domain` 패키지가 없다"가 성립하지 않는다.
- **배치의 `domain` 을 통째로 implement 에 두고 순수한 파일을 목록으로 관리한다.** 2026-11-13 의 안이다. 그때는 배치 36개 가운데 14개가 db-core 를 썼다. 지금은 43개 가운데 33개가 순수해서 목록이 예외가 아니라 다수가 되고, implement 가 "외부 요소와 닿는 자리"라는 뜻을 잃는다.
- **하위 패키지 단위로 옮긴다.** 안의 파일이 모두 순수한 하위 패키지만 core-domain 으로 보내는 안이다. 같은 일을 하는 파일이 갈리지 않는다. 대신 준비 변경 없이는 `battle` 의 1개만 넘어가 순수한 파일 29개가 implement 에 남는다. 준비 변경을 하면 21개가 넘어가고 순수한 파일 14개(`operation` 11, `news` 2, `statistics.ownership` 1)가 남는데, 이 14개는 규칙 1 의 예외로 계속 관리해야 한다.
- **renewal 이라는 이름을 그대로 둔다.** 갱신 하나로 좁게 잡은 이름이다. 플레이어에 관한 우리 기능이 더해질 자리라 player 로 넓힌다.
- **player 에 플레이어·클럽 프로필과 전적까지 옮긴다.** 그 데이터는 공식 API 의 모양을 따른다. 옮기면 외부와 맞닿은 데이터가 우리 도메인에 들어오고 player 가 brawlstars 에 의존하게 된다.
- **공식 API 연동만 맡는 도메인을 따로 둔다.** 외부와 맞닿는 도메인은 brawlstars 다. 갱신 실행이 brawlstars 의 일이라 player 는 공식 API 를 부르지 않는다.
- **관리자 컨트롤러와 배치 잡을 지금처럼 예외로 둔다.** 관리자는 api 와 같은 규칙(front)을 쓰는 편이 규칙이 하나다. 배치는 방향이 이미 관계 표와 같아 예외가 필요 없다.
- **공용 코드에 새 최상위 패키지를 만든다.** `support` 가 이미 도메인이 아닌 공용 코드의 자리다.
- **Application 클래스를 `apps` 로 옮긴다.** 컴포넌트 스캔 기준을 따로 적어야 해서 2단계가 package·import 줄만 바꾼다는 성격이 흐려진다.

## 14. 검토에서 확인받을 것

**2026-12-03 재검토.** 이 설계가 지금 필요한지를 다시 따졌다. 이 문단이 아래 목록과 본문보다 앞선다.

- **패키지를 도메인 먼저로 옮기고 implement 를 패키지로 둔다.** 그대로 한다(2026-12-03 확인). 도메인이 계층보다 앞선다는 뜻이고, 그 앞에 앱 이름이 온다(아래).
- **순수 도메인 객체는 그것을 쓰는 앱 모듈 안의 `domain` 패키지에 둔다**(2026-12-03 확인). 앱 사이에 함께 쓰는 것은 core-enum 뿐이다. core-domain 모듈은 만들지 않아 1단계가 없어진다. 2026-11-13 의 "core-domain 한 곳"과 2026-11-23 의 "배치의 순수 파일을 core-domain 으로 옮긴다"를 바꾼 것이다. 순수하면 `domain`, 엔티티나 외부 응답에 기대면 `implement` 라는 파일 단위 기준은 그대로다. api·worker·batch 의 로직이 서로 달라 함께 쓸 것이 적다는 것이 이유다. core-api 의 도메인 객체 64개를 다른 앱이 쓰는 곳은 없다.
- **패키지는 `com.imstargg.{앱}.{d}.{계층}` 이다**(2026-12-03 확인). 앱은 `api`, `admin`, `worker`, `batch` 넷이고 앱 모듈과 하나씩 맞는다. 예: `com.imstargg.api.brawlstars.application`, `com.imstargg.admin.brawlstars.application`. §2 의 `{d}.{역할}.{계층}` 과, 같은 날 먼저 정한 "역할 이름을 두지 않는다"(`{d}.{계층}`)를 바꾼 것이다. 역할 없이 두면 앱 모듈 사이에 전체 이름이 같은 클래스가 17개 생겼는데(api 와 관리자 사이에 컨트롤러 2·Service 4·응답 8, api 와 worker 사이에 Repository 2·`Battle`) 이 모양에서는 없다. 앱마다 뜻이 다른 같은 이름(`Player`, `Club`)은 남고 패키지로 가른다. 도메인을 앱 앞에 두는 모양(`{d}.{앱}.{계층}`)은 고르지 않았다. 제안에 붙인 근거는 실제로 나뉘는 단위가 앱이고 여러 앱이 함께 쓰는 도메인 모듈이 없다는 것이다.
- **front 는 지금 두지 않고, 앱 화면을 설계할 때 정한다**(2026-12-03 확인). 앱 개발이 계획돼 있고 그 화면은 아직 없다. §9 의 3단계(§9.2)는 그때까지 하지 않는다. §6 과 아래 확인받은 것의 front 두 항목(2026-12-01 의 범위, 2026-12-02 의 '프론트 서버')은 front 를 둘 때의 정의로 남기고, 확인받지 않은 것의 6·7·8번은 그때 정한다. 그때까지 여러 도메인을 합치는 엔드포인트는 지금의 도메인에 둔다. 통계 컨트롤러 2개와 조합기 2개는 statistics 에 둔다(`statistics → brawlstars` 는 관계 표에 있다). 전적·이벤트 컨트롤러 2개는 brawlstars 에 둔다. 이 둘이 statistics 의 Service 를 부르는 것은 관계 표와 반대 방향이고 DOMAIN.md '알려진 어긋남'에 없어서, §7 에 더하고 DOMAIN.md 에 적을지는 따로 확인받는다. 관리자의 이벤트 모드 컨트롤러도 같은 일을 하는데, DOMAIN.md 는 core-admin 의 컨트롤러를 의존으로 세지 않는다.
- **응답을 `ApiResponse` 로 감싼다. 성공은 `result`, 오류는 `error` 에 담는다**(2026-12-03 확인). 성공만 감싸고 오류는 지금의 표준 형식(ProblemDetail)으로 두는 안은 고르지 않았다. 그 안에 붙인 근거는 오류 본문을 읽는 곳이 없다는 것이었다. 패키지 이동과 다른 변경으로 하고 앱이 나오기 전에 한다(이 둘은 제안에 붙인 조건이고 따로 확인받지 않았다). 목록은 지금의 래퍼를 남겨 `{result:{content:[…]}}` 로 둔다(2026-12-03 확인). `{result:[…]}` 은 고르지 않았다. 더 보기가 있는 목록은 어느 쪽이든 객체라서 래퍼를 남겨야 목록의 모양이 하나다. `error` 의 필드와 전환 순서는 그 변경의 설계 문서에서 정한다. 이 문서의 구조와는 따로 가는 변경이다.
- **이 결정들 전의 모양으로 남은 곳**: §1 의 1번과 4번, §2 전체, §3, §4, §5.3, §7 의 front 줄, §8(모듈을 찾는 방법, core-domain 검사, front 검사), §9 의 1단계와 3단계, §12 의 버전 항목과 front 항목, 아래 '확인받은 것'에 적힌 패키지 표기(`{d}.{역할}.application`, `support.{역할}`, `support.domain`), [1단계 문서](2026-11-13-core-domain-module-design.md). 아래 '정하지 않은 것'이 정해지면 한 번에 고친다.
- **도메인이 아닌 코드는 앱마다 `{앱}.support` 와 `{앱}.config` 둘에 둔다**(2026-12-03 확인). 앱 이름 다음 자리는 도메인 이름이거나 `support` 이거나 `config` 다. `support` 는 그 앱의 여러 도메인이 함께 쓰는 코드이고 도메인을 import 하지 않는다. 2026-12-02 의 `support.{역할}` 을 새 모양으로 옮겨 적은 것이다. `config` 는 앱을 구성하는 코드이고 §2.2 의 `apps` 자리다. `support` 한 곳에 모으는 안은 고르지 않았다. 아래 세 가지는 선택지에 붙인 설명과 표에서 온 것이고 따로 확인받지 않았다.
  - 도메인과 `support` 는 `config` 를 import 하지 않는다(§2.2 의 `apps` 규칙 그대로). 지금은 도메인 코드가 `config` 의 파일을 가져다 쓴다(core-api 11개 파일, 관리자 4개, worker 2개. 캐시 이름, CloudFront 설정, worker 의 스케줄 설정 2개). 이 파일들은 `support` 나 주인 도메인으로 간다. 네 앱의 `config` 가 도메인 코드를 import 하는 곳은 지금 없다.
  - core-domain 의 `support.domain` 에 두려던 순수 공용 타입: 페이지 값 타입 3개는 core-api 만 써서 `api.support` 로 간다. `EnumCodeType` 은 core-enum 에, 한국 날짜 파일은 db-core 에 그대로 둔다(둘 다 여러 앱과 db-core 가 쓴다). 그래서 아래 확인받지 않은 것의 2번은 없어진다.
  - 파일마다의 자리는 이동 단계의 대응표에서 정한다.
- **경계 검사는 패키지 이동과 같은 단계에서 켜고, 어긋남은 그 뒤 단계에서 푼다**(2026-12-03 확인). 옮긴 뒤에 검사를 켜고 그때의 어긋남을 고정한다. 검사와 해소를 이동 앞에 두는 안은 고르지 않았다. 지금 패키지로는 도메인을 알 수 없는 파일이 83개라 파일별 대응표 위에 검사를 써야 하고, 옮긴 뒤에는 그것을 버리게 된다.
- 재검토에서 연 항목은 모두 정해졌다. 본문을 이 결정들에 맞춰 고친다.

아래는 대화에서 정하지 않고 이 문서를 쓰며 정한 것이다.

확인받은 것은 여덟이다.

- **배치의 순수 도메인 파일은 파일 단위로 옮긴다**(§4.2, 2026-11-23). 하위 패키지 단위로 옮기는 안과 통째로 implement 에 두는 안은 버렸다(§13). 같은 일을 하는 파일이 두 모듈로 갈리는 것과, 배치 로직을 고칠 때 세 앱의 버전이 함께 오르는 것(§12)을 받아들인다.
- **renewal 을 player 도메인으로 넓히고 방향을 `brawlstars → player` 로 둔다**(§5.1, 2026-12-01). player 에는 지금 갱신 요청과 그 상태만 있다. 플레이어·클럽 프로필, 보유 브롤러, 전적, 갱신 실행, 새로고침은 brawlstars 에 그대로 둔다. brawlstars 는 외부와 맞닿은 도메인이라 최대한 바깥에 둔다. 메시지 수신과 랭킹 플레이어 사전 갱신 잡은 brawlstars 의 것이다. core-api 의 갱신 접수는 지금 반대 방향으로 brawlstars 를 부른다(§7).
- **공식 API 는 brawlstars 가 맡는다**(2026-12-01). 연동만 맡는 도메인은 두지 않는다(§13).
- **statistics 와 operation 은 brawlstars 를 바라본다**(§5.1, 2026-12-01). 외부와 맞닿은 도메인을 다른 도메인이 아예 바라보지 않게 하는 것이 아니라 최대한 바깥에 두는 것이다. `statistics → brawlstars` 와 `operation → brawlstars` 는 그대로 둔다.
- **front 에는 두 도메인 이상을 합쳐 응답하는 엔드포인트만 둔다**(§6.2, §6.4, 2026-12-01). 통계 컨트롤러 2개, 전적·이벤트 컨트롤러 2개, 관리자의 이벤트 모드 컨트롤러가 간다. 배치 잡은 front 가 아니고, "Job 구성은 의존으로 세지 않는다"는 예외를 없앤다.
- **어느 도메인에도 속하지 않는 코드는 모두 `support` 아래에 둔다**(§2.3, 2026-12-02). 순수 타입(페이지 값 타입 3개, `EnumCodeType`, 한국 날짜 파일)은 `support.domain` 에, 앱의 공용 코드는 `support.{역할}` 에 둔다. support 는 도메인을 import 하지 않는다. 배치의 support 에 섞인 도메인 코드는 주인 도메인으로 간다.
- **다른 도메인에 여는 패키지는 `{d}.domain` 과 `{d}.{역할}.application` 둘이다**(§5.3, 2026-12-02). 다른 도메인이 부르는 Service 를 위한 패키지를 따로 만들지 않는다.
- **front 는 프론트 서버다**(§6, 2026-12-02). 여러 정보를 화면에 딱 맞게 만들어 내주는 자리다. 도메인과 달리 다른 도메인의 Repository 같은 것을 직접 참조할 수 있다. front 의 Service 가 다른 도메인의 Repository 를 바로 쓰고, 넘겨주기만 하는 front 의 implement 는 두지 않는다(§6.3).

아직 확인받지 않은 것은 다음과 같다.

1. **Application 클래스의 자리**(§2.2): 루트 패키지에 그대로 둔다.
2. **한국 날짜 파일을 2단계에서 옮긴다**(§4.2): 2026-11-13 판에서는 4단계의 항목이었다. 표준 라이브러리만 쓰는 파일이라 2단계의 옮기기에 넣었다. 넣지 않으면 넘어가는 배치 파일이 하나 준다(30 → 29).
3. **준비 변경을 2단계 앞에 한다**(§4.2, §9): 결과 수 누적기가 순수 타입을 내게 하는 변경이다. 하면 35개가 넘어가고 8개가 남는다. 하지 않으면 30개가 넘어가고 13개가 남으며 패치 통계 집계기가 두 모듈로 갈린다.
4. **전투 통계의 이름에서 patch 를 뺀다**(2026-11-30 에 나온 질문): 배치의 `job.statistics.patch`·`domain.statistics.patch` 패키지, 그 안의 클래스 이름, 잡 이름에 붙은 Patch 다. 테이블·엔티티·통계 유형 enum 에는 이미 없다. 빼기로 하면 package·import 줄만 바꾸는 변경이 아니라서 2단계에 싣지 않고 그 앞의 준비 변경으로 한다. 그러면 §4.2 의 `statistics.patch` 가 다른 이름으로 core-domain 에 들어간다.
5. **태그 타입의 주인**(player 를 정하며 나온 질문): 플레이어·클럽 태그 타입이 지금 brawlstars 에 있고 player 와 statistics 가 쓴다. player 가 brawlstars 를 모르게 하려면 이 타입이 갈 곳을 정해야 한다. 2단계의 파일별 대응표를 만들기 전에 정한다.
6. **front 의 Service 는 다른 도메인의 Service 를 부르지 않는다**(§6.3): §3 의 규칙을 front 에도 그대로 둔 것이다. 그래서 조회 흐름 6개가 front 로 오고 api 역할의 Service 8개가 없어진다(§12). 부르게 하면 흐름과 Service 는 도메인에 남고, "Service 는 다른 Service 를 부르지 않는다"에 예외가 하나 생긴다.
7. **front 가 db-core 를 직접 읽는가**(§6.3): 지금 문서는 읽지 않는다고 적는다. 2026-12-02 의 말에는 이것이 없어 그대로 두었다. `front.admin` 의 모양이 여기에 달려 있다. 관리자의 도메인 코드에는 Repository 가 없기 때문이다.
8. **front 는 읽기만 한다**(§6.3): 말에는 없고 이 문서를 쓰며 채웠다.
