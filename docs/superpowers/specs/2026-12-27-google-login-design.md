# 구글 로그인 설계

- 작성일: 2026-12-27
- 대상: `imstargg-backend` 의 core-api · db-core · core-enum · architecture-test
- 상태: 승인(2026-12-27). 외부 검토(codex `gpt-6.3-astra` · agy Gemini Carbon)를 반영했다. 결정 13은 구현 계획과 함께, 결정 7 · 15는 구현한 뒤 세션 연장을 넣으며 바꿔 승인받았다. 결정 11은 2026-12-28 에 사용자가 바꿨다
- 기준 코드: `develop` `32336b1e`

결정마다 누가 정했는지 적는다. **사용자**는 대화에서 정한 것, **제안**은 이 문서가 정해 승인을 받아야 하는 것이다.

## 1. 배경과 목표

로그인이 있어야 하는 기능(플레이어 즐겨찾기 등)을 앞으로 만들려고 한다. 지금은 사용자라는 개념이 없고, core-api 에 인증 코드도 없다. 이번에는 그 바탕인 로그인만, 구글 하나로 만든다.

**목표**

1. 구글 계정으로 로그인 · 로그아웃 · 탈퇴할 수 있는 API 가 있다.
2. 다른 도메인의 컨트롤러는 파라미터에 `ApiUser` 를 두는 것만으로 로그인을 요구한다. 토큰 · 쿠키 · 구글은 모른다.

**하지 않는 것**

- 로그인 버튼과 화면. 로그인이 필요한 첫 기능에 넣고 그때 공개한다(사용자). 그래서 이번에는 프런트 코드가 없다. 그때 할 일은 10장에 모았다.
- 구글이 아닌 로그인, 한 사용자에 로그인 수단 여러 개 잇기, 앱용 토큰 전달, 로그인하지 않아도 되는 `ApiUser`, 모든 기기에서 로그아웃, 관리자 화면의 사용자 목록.

**이러면 실패다**

- 로그인하지 않은 방문자의 지금 화면과 API 가 느려지거나 바뀐다.
- 다른 도메인의 코드가 세션이나 구글을 알게 된다.
- 쓰지 않는 개인정보(이메일 · 이름 · 사진)가 DB 나 로그에 남는다. ID 토큰 안에 이것들이 들어 있으므로 토큰 원문도 남기지 않는다.

## 2. 검토한 방법

### 2.1 구글 로그인 흐름

| 안 | 얻는 것 | 치르는 것 |
|---|---|---|
| **A. ID 토큰 교환 (사용자가 고름)**: 브라우저의 구글 버튼이 받은 ID 토큰을 core-api 에 보내고, core-api 가 확인해 우리 세션을 준다 | 콜백 · state · client secret 이 없다. 나중의 앱도 같은 방식으로 ID 토큰을 보낼 수 있다 | 버튼을 구글이 그려 모양을 조금만 바꿀 수 있다 |
| B. 서버 리다이렉트: core-api 가 구글로 보내고 콜백에서 code 를 토큰으로 바꾼다 | 버튼 모양이 자유롭다 | 콜백 · state · secret 관리. 앱에는 A 의 엔드포인트가 또 필요하다 |
| C. Next.js 에서 처리(Auth.js) | 프런트만으로 로그인이 된다 | 세션이 Next.js 에 생겨 core-api 가 그것을 믿을 방법이 또 필요하고 앱이 쓰지 못한다 |

### 2.2 로그인 상태를 두는 방법

| 안 | 얻는 것 | 치르는 것 |
|---|---|---|
| **DB 에 두는 임의 토큰 (제안)** | 로그아웃 · 탈퇴가 바로 적용된다. 토큰이 하나라 다시 발급하는 흐름이 없다 | 로그인이 필요한 요청마다 DB 를 한 번 읽는다 |
| JWT access + DB 의 refresh 토큰(앞선 프로젝트의 방식) | access 토큰 확인에 DB 를 읽지 않는다 | 로그아웃해도 access 토큰은 만료까지 살아 있다. 프런트에 재발급과 동시 요청 처리가 생긴다 |

`ApiUser` 를 받는 요청만 DB 를 읽으므로 지금 있는 조회 API 의 부하는 늘지 않는다.

## 3. 결정

| # | 결정 | 정한 사람 | 까닭 · 버린 안 |
|---|---|---|---|
| 1 | 구글 ID 토큰을 core-api 가 확인한다(A안) | 사용자 | 2.1 |
| 2 | 로그인 버튼은 관련 기능과 함께 나중에 넣는다. 이번에는 프런트를 고치지 않는다 | 사용자 | 로그인만 공개하면 쓸 데가 없는데 개인정보만 받게 된다. 부르는 곳이 없는 프런트 코드는 `knip` 검사에도 걸린다 |
| 3 | 컨트롤러 파라미터의 `ApiUser` 가 로그인을 요구한다 | 사용자 | Spring Security 는 쓰지 않는다. 역할 · 권한이 없어 필요한 것이 파라미터 해석기 하나다 |
| 4 | 새 도메인 이름은 `user` 다 | 제안 | 다른 도메인이 가리키는 것은 '사용자'다. `identity` 는 로그인 수단만 가리켜 탈퇴 · 세션을 담기에 좁다 |
| 5 | 세션은 DB 에 두는 임의 토큰이다 | 제안 | 2.2 |
| 6 | 웹에는 HttpOnly 쿠키 `__Host-session` 으로 준다 | 제안 | 스크립트가 토큰을 읽지 못한다. `__Host-` 로 시작하는 쿠키는 다른 하위 도메인이 심거나 덮을 수 없다. 사용자가 생긴 뒤 이름을 바꾸면 모두 로그아웃된다 |
| 7 | 세션은 쓰는 동안 연장되고, 90일 동안 오지 않으면 끝난다 | 사용자 | 처음 안은 로그인하고 180일 뒤 무조건 끝나는 것이었다. 자주 쓰는 사람까지 로그아웃시킬 까닭이 없어 바꿨다. 180일은 자주 쓰는 사람을 위한 길이였는데 그 일을 연장이 맡으므로 줄였다. 두세 달 쉬었다 와도 유지되고, 로그아웃을 잊은 기기는 절반만 열려 있다. 며칠 만에 다시 오는지 잰 자료는 없다. 쓸 때마다 늘리면 조회 요청이 DB 쓰기가 되므로 하루에 한 번만 늘린다(5.2). 절대 상한은 두지 않는다. 그래서 쿠키를 훔친 사람도 계속 쓰는 한 로그인이 유지된다. 저장하는 개인정보가 `sub` 뿐이고 결제가 없어 받아들이고, 결제처럼 지킬 것이 생기면 모든 기기에서 로그아웃과 함께 다시 정한다 |
| 8 | 구글이 주는 정보 가운데 `sub`(구글의 고유 식별자)만 저장한다 | 제안 | 구글은 `sub` 만 식별자로 쓰라고 한다. 이메일은 쓸 데가 없다. 대신 문의가 와도 이메일로 사용자를 찾지 못한다. **가장 되돌리기 비싼 결정이다**: 나중에 이메일이 필요해지면 이미 가입한 사람의 것은 다시 로그인할 때만 얻을 수 있다 |
| 9 | 처음 로그인할 때 만 14세 이상 확인이 없으면 가입시키지 않고, 서버가 막는다 | 제안 | 구글 계정에는 보호자가 만든 14세 미만 자녀 계정이 있고, 토큰으로는 나이를 알 수 없다. 화면에서만 막으면 확인 없이 가입된 사용자가 생길 수 있다 |
| 10 | 로그인과 가입은 엔드포인트 하나다 | 제안 | 버튼을 누를 때는 가입했는지 알 수 없다. 나누면 화면이 두 API 의 실패를 엮어야 한다 |
| 11 | 로그인 수단(제공자와 제공자 쪽 식별자)은 사용자와 다른 테이블에 두고, 한 사용자에 여러 개 이을 수 있게 한다. 도메인은 `user` 하나 그대로다 | 사용자 | 처음 안은 사용자 테이블 하나에 함께 두고 나중에 나누는 것이었다. 두 번째 수단을 더한 뒤에 나누면 같은 사람이 수단마다 다른 사용자로 이미 가입해 있어 그 데이터까지 합쳐야 한다. 지금은 가입한 사람이 없어 옮길 것이 없다. 이름은 `account` 가 아니라 `identity` 다. `account` 는 백분위에서 플레이어를 세는 말로 이미 쓴다. 수단을 잇고 끊는 API 는 아직 없다 |
| 12 | 탈퇴하면 사용자 · 로그인 수단 · 세션을 바로 지운다 | 제안 | 남겨 둘 까닭이 없다. 다시 로그인하면 새 사용자다 |
| 13 | 토큰 확인은 `nimbus-jose-jwt` 에 맡긴다 | 제안 | 처음 안은 구글의 `google-api-client` 였다. 계획을 쓰며 둘을 돌려 보니(2026-12-27) 구글 것은 공개키 요청의 시간 제한 20초를 바꿀 설정이 없고, 꾸며 낸 토큰에 제각각인 예외를 던지고, Guava 등 의존 20여 개가 딸려 온다. Nimbus 는 시간 제한 · 알고리즘 고정 · 필수 값 검사가 설정이고 딸려 오는 의존이 없다. 구글 문서는 범용 JWT 라이브러리도 된다고 한다. 대신 발급자 · `azp` 검사는 우리가 짜고 버전을 손으로 올린다. Spring Security 의 `NimbusJwtDecoder` 도 돌려 봤다: 안은 같은 Nimbus 이고 버전을 Boot 가 맞춰 주지만, 모르는 `kid` 마다 구글에 다시 묻고(20번에 20번) `exp` 가 없는 토큰을 기본으로 통과시켜 같은 설정을 결국 손으로 한다 |
| 14 | nonce 는 쓰지 않는다 | 제안 | 구글 문서에서 선택 항목이다. 쓰려면 로그인 전 상태를 서버가 들어야 한다. 대신 ID 토큰 원문을 가로챈 사람은 만료(1시간 남짓) 전에 그것으로 로그인할 수 있고, 그렇게 생긴 세션은 쓰는 동안 이어진다. 이 위험은 받아들인다. codex 는 반대했다(로그인 시도마다 한 번 쓰는 값을 서버에 두자) |
| 15 | 살아 있는 세션은 사용자마다 10개까지고, 넘으면 오래 쓰지 않은 것부터 지운다 | 제안 | 상한이 없으면 ID 토큰 하나를 되풀이해 보내 세션을 끝없이 만들 수 있다. 대신 열한 번째 기기에서 로그인하면 가장 오래 쓰지 않은 기기가 로그아웃된다 |

## 4. 도메인과 코드 자리

```text
브라우저 ── ID 토큰 ──▶ user.controller ─▶ user.application ─▶ user.implement ─▶ 구글 공개키 · DB
다른 도메인의 컨트롤러(ApiUser) ◀── ApiUserArgumentResolver(user.controller) ─▶ user.application
```

| 자리 | 무엇 |
|---|---|
| `api.support` | `ApiUser(id: Long)`. 다른 도메인이 아는 것은 이 타입뿐이다 |
| `api.user.controller` | 로그인 · 로그아웃 · 내 정보 · 탈퇴 컨트롤러, 세션 쿠키를 만들고 읽는 코드, `ApiUserArgumentResolver` |
| `api.user.application` | 로그인 · 로그아웃 · 세션 확인 · 내 정보 · 탈퇴 |
| `api.user.implement` | 구글 ID 토큰 확인(라이브러리는 이 안에서만 쓴다), 사용자 · 세션 저장소, 토큰 만들기와 해시, 7장의 설정 클래스(`config` 에 두면 도메인이 import 할 수 없다) |
| `api.user.domain` | 사용자 · 세션 모델 |
| `api.config` | `WebMvcConfig` 에 해석기 등록과 CORS 변경 |
| `infrastructure.db.core.user` | `UserEntity`, `UserIdentityEntity`, `UserSessionEntity` 와 JPA 저장소 |
| `core.enums.user` | `UserProvider { GOOGLE }` |

- `ApiUser` 를 `support` 에 두는 까닭: `user` 에 두면 로그인을 요구하는 모든 도메인이 `user` 를 import 해야 한다. 해석기는 쿠키와 세션을 알아야 해서 `user` 에 두고, `config` 가 등록만 한다(`config` 는 도메인을 import 할 수 있다).
- Service 는 다른 Service 를 부르지 않는다. 클래스를 하나로 할지 나눌지는 구현에서 정한다.

### 4.1 `ApiUser` 의 동작

```kotlin
@GetMapping("/v1/…")
fun get(user: ApiUser): …   // 로그인하지 않았으면 401, 했으면 user.id
```

- 쿠키가 없거나, 모르는 토큰이거나, 끝난 세션이거나, 사용자가 없으면 모두 401 `AUTHENTICATION_REQUIRED` 다. 까닭을 응답으로 구분하지 않는다.
- `ApiUser` 가 없는 컨트롤러는 쿠키가 와도 세션을 읽지 않는다. 쿠키를 스스로 읽는 로그아웃만 예외다.
- 로그인이 필요한 API 에 `ApiUser` 를 빠뜨리면 공개 API 가 된다. 이 방식의 성질이고, 막는 검사는 두지 않는다.

## 5. API

| 요청 | 성공 | 실패 |
|---|---|---|
| `POST /v1/auth/google` `{"idToken": "…", "ageConfirmed": false}` | 204 + 세션 쿠키 | 400 `INVALID_REQUEST`(`idToken` 이 없거나 빔), 401 `INVALID_GOOGLE_ID_TOKEN`, 403 `AGE_CONFIRMATION_REQUIRED` |
| `POST /v1/auth/logout` | 204 + 쿠키 지움. 로그인하지 않았어도 204 | – |
| `GET /v1/me` | 204. 세션을 연장했으면 + 세션 쿠키 | 401 `AUTHENTICATION_REQUIRED` |
| `DELETE /v1/me` | 204 + 쿠키 지움 | 401 `AUTHENTICATION_REQUIRED` |

- `ageConfirmed` 는 '만 14세 이상임을 확인했다'이고 빠지면 false 다. 이미 가입한 사용자에게는 보지 않는다.
- `GET /v1/me` 는 화면이 로그인 여부를 아는 자리다. 지금은 보여 줄 것이 없어 본문이 없다. 화면을 열 때마다 부르는 자리라 세션도 여기서 연장한다(5.2). 다른 API 는 연장하지 않는다. 필요한 값은 화면이 정해질 때 더한다.
- `GET /v1/me` 의 204 에는 `Cache-Control: no-store` 를 붙인다. 나머지 요청과 401 은 따로 적지 않아도 브라우저가 저장하지 않는다.
- 새 `ErrorType` 셋의 문구: `AUTHENTICATION_REQUIRED` "로그인이 필요합니다.", `INVALID_GOOGLE_ID_TOKEN` "구글 로그인 정보를 확인할 수 없습니다.", `AGE_CONFIRMATION_REQUIRED` "만 14세 이상 확인이 필요합니다." 로그 수준은 다른 요청 오류처럼 DEBUG 로 적는다. 지금 `ErrorLogger` 는 ERROR · WARN 이 아니면 INFO 로 찍으므로 운영 로그에 요청마다 한 줄이 남는다.

### 5.1 로그인 순서

1. ID 토큰을 확인한다. 하나라도 어긋나면 401 `INVALID_GOOGLE_ID_TOKEN`.
   - 4096자를 넘으면 읽지 않는다(정상 토큰은 1~2KB 로 알려져 있다).
   - 서명, 발급자(`accounts.google.com` 또는 `https://accounts.google.com`), 대상(`aud` = 우리 client ID), 만료, 비어 있지 않은 `sub`.
   - **요청한 쪽(`azp`)이 있으면 그것도 우리 client ID 여야 한다.** 구글 클라우드의 서비스 계정은 대상을 마음대로 적은 ID 토큰을 받을 수 있어, 대상만 보면 사람이 아닌 계정이 가입한다. 라이브러리는 `azp` 와 발급자를 보지 않으므로 우리가 본다. 나중에 앱을 더하면 앱의 client ID 도 허용한다.
2. (`GOOGLE`, `sub`)로 로그인 수단을 찾아 그 사용자 행을 잠근다. 없고 `ageConfirmed` 가 false 면 403 으로 끝내고 **아무것도 저장하지 않는다**. true 면 사용자와 로그인 수단을 만든다. 로그인 수단을 찾고 잠그는 사이에 탈퇴가 끝났으면 없는 것으로 본다.
3. 그 사용자의 끝난 세션과, 살아 있는 세션 가운데 상한(10개)을 넘기게 되는, 오래 쓰지 않은 것을 지우고 새 세션을 만든다.
4. 토큰을 쿠키로 준다.

- 1은 DB 트랜잭션 밖에서 한다(구글 공개키를 받으러 나갈 수 있다). 2와 3은 한 트랜잭션이다.
- **401 과 500 을 나눈다.** 공개키를 받지 못한 것(`KeySourceException`)만 500 `DEFAULT_ERROR` 와 오류 로그고, 토큰을 읽고 확인하다 난 예외는 모두 401 이다. 다만 모르는 키 번호(`kid`)를 되풀이해 보내면 라이브러리가 구글에 다시 묻기를 멈추고 `RateLimitReachedException` 을 던지는데, 이것은 `KeySourceException` 의 하위 타입이어도 401 로 본다. 500 으로 두면 누구나 운영에 오류 로그를 쏟아 낼 수 있다. 대신 구글 장애로 공개키를 한 번도 받지 못한 동안에는 일부 요청이 500 대신 401 을 받는다.
- **공개키 요청에 짧은 시간 제한을 둔다**(연결 · 읽기 3초씩). 받아 둔 공개키는 한 시간 쓴다(구글이 준 유효 시간은 약 6시간이다). 그래서 공개키를 담는 객체는 하나를 만들어 함께 쓴다.
- 같은 사람의 첫 로그인이 동시에 둘 오면 유니크 인덱스가 하나를 막는다. 막힌 쪽은 새 트랜잭션에서 한 번 다시 시도해, 이미 만들어진 사용자로 로그인된다. 워커의 클럽 저장과 같은 생각이지만, 워커가 쓰는 `@Retryable` 은 core-api 에 켜져 있지 않다(`@EnableResilientMethods` 가 워커에만 있다). `TransactionTemplate` 으로 커밋 경계를 안에 두면 설정을 더하지 않아도 된다. 다만 바깥에 트랜잭션이 있으면 재시도도 이미 실패한 그 트랜잭션에서 돌므로, 부르는 쪽에 `@Transactional` 을 두지 않는다.
- **탈퇴도 같은 사용자 행을 먼저 잠근다.** 로그인과 탈퇴가 겹쳐도 차례로 끝나, 지운 사용자의 세션이 남지 않는다. 탈퇴 요청 둘이 겹쳐 뒤의 것이 지울 사용자를 찾지 못하면 그대로 204 다. 잠금은 `PlayerJpaRepository` 의 방식(`@Lock`)을 따른다.
- ID 토큰과 세션 토큰은 로그와 예외 메시지에 남기지 않는다. `local` · `local-dev` 프로필은 Tomcat 의 요청 원문 로그(`org.apache.coyote.http11: trace`)가 켜져 있어 토큰과 쿠키가 콘솔에 찍힌다. **이 두 줄을 지우고, 필요할 때 실행 인자로 켠다.** 운영에는 원래 없다.
- 구현하며 확인한 예외가 둘 있다.
  - 첫 로그인이 겹쳐 유니크 인덱스에 걸리면 Hibernate 가 PostgreSQL 의 오류를 WARN 으로 찍고, 그 안에 구글의 `sub` 가 들어 있다(PostgreSQL 18.3 에서 확인). 드문 일이고 토큰 · 이메일은 아니어서 받아들인다. 탈퇴해도 그 줄은 로그의 보관 기간만큼 남는다.
  - 형식이 깨진 요청(따옴표 없는 토큰 등)은 `ApiExceptionHandler` 의 DEBUG 로그에 본문 일부가 남을 수 있다. 운영은 INFO 라 찍히지 않는다.

### 5.2 세션 토큰과 쿠키

- 토큰은 안전한 난수 32바이트를 URL 에 쓸 수 있는 Base64 로 적은 것이다. DB 에는 SHA-256 해시만 둔다. DB 가 새어도 해시로는 로그인할 수 없다. 원래 값이 충분히 긴 난수라 솔트는 쓰지 않는다.
- 쿠키: `__Host-session=<토큰>; Path=/; Max-Age=<90일>; HttpOnly; Secure; SameSite=Lax`. `Domain` 은 적지 않는다. 그래서 `api.imstargg.com` 에만 가고, Next.js 서버는 로그인 여부를 모른다. 화면은 브라우저에서 `GET /v1/me` 로 안다. Chrome 159 는 `http://localhost` 에서도 이 쿠키를 받는다(2026-12-27 확인).
- 만료는 DB 에 적어 둔 `expires_at` 과 서버 시계(`Clock`)를 견줘 판정한다. `expires_at` 과 같은 시각부터 끝난 것이다. 쿠키의 기간은 브라우저가 치우는 때일 뿐이다.
- **연장**: `GET /v1/me` 가 만료를 지금부터 90일 뒤로 늦추고 같은 토큰의 쿠키를 다시 준다. 만료가 하루 이상 늦춰질 때만 해서, 세션마다 하루에 한 번만 쓴다.
  - 토큰은 바꾸지 않는다. 그래서 탭 여럿이 겹쳐 불러도 어느 응답의 쿠키든 맞고, 프런트에 재발급 코드가 없다.
  - 연장할 때는 그 세션 행을 잠근다. 로그아웃이나 탈퇴가 먼저 지웠으면 되살리지 않는다.
  - 쓰는 세션은 만료가 늦춰지므로, 상한을 넘을 때 만료가 가장 이른 것이 오래 쓰지 않은 것이다.
  - 설정한 기간을 줄여도 이미 받은 만료는 앞당기지 않는다. 늘리면 다음에 왔을 때부터 적용된다.
- Safari(iPhone 의 브라우저 포함)는 하위 도메인의 IP 가 본 사이트와 다른 쪽이면 그 응답이 내린 쿠키를 HttpOnly 여도 길어야 7일만 둔다. `imstargg.com` 은 CloudFront(`3.168.178.x`), `api.imstargg.com` 은 우리 클러스터(`140.245.71.125`)라 여기에 걸릴 가능성이 높다(2026-12-27 조회. Safari 에서 재지는 않았다). 연장할 때 쿠키를 다시 주므로 7일 안에 다시 오면 유지될 것으로 본다. **7일 넘게 쉬었다 온 Safari 사용자는 다시 로그인해야 할 수 있다.** 버튼을 공개하기 전에 iPhone 에서 재고 정한다(10장).
- 지울 때는 같은 속성에 `Max-Age=0` 으로 내린다.

### 5.3 CORS 와 요청 위조

- `WebMvcConfig` 의 CORS 에서 `allowCredentials(true)` 로 바꾸고 허용 메서드에 `DELETE` 를 더한다. 허용 출처는 지금처럼 `https://imstargg.com` 하나다.
- 지금 프런트의 요청은 쿠키를 보내지 않는 기본값이라 바뀌지 않는다. 응답에 `Access-Control-Allow-Credentials: true` 머리말만 는다.
- 따로 CSRF 토큰은 두지 않는다. 다른 사이트의 `POST` · `DELETE` 에는 `SameSite=Lax` 쿠키가 실리지 않는다. 같은 사이트의 다른 하위 도메인에서 보낸 요청에는 쿠키가 실리지만, Spring 의 CORS 처리가 허용하지 않은 `Origin` 을 사전 요청이 없는 `POST` 까지 403 으로 막는다(허용 출처를 적은 운영에서). 대신 `GET` 으로 상태를 바꾸는 API 를 만들면 안 된다. 세션 연장만 예외다. 다른 사이트가 `GET /v1/me` 로 이동시켜 일으켜도 그 사람의 로그인 기간이 늘 뿐이다.

## 6. 데이터

```sql
create table if not exists users
(
    user_id    bigint generated always as identity primary key,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table if not exists user_identity
(
    user_identity_id bigint generated always as identity primary key,
    user_id          bigint       not null,
    provider         varchar(32)  not null,
    provider_user_id varchar(255) not null,
    created_at       timestamptz  not null default now(),
    updated_at       timestamptz  not null default now()
);
create unique index if not exists uk_user_identity__provider__provider_user_id
    on user_identity (provider, provider_user_id);
create index if not exists ix_user_identity__user_id on user_identity (user_id);

create table if not exists user_session
(
    user_session_id bigint generated always as identity primary key,
    user_id         bigint      not null,
    token_hash      varchar(64) not null,
    expires_at      timestamptz not null,
    created_at      timestamptz not null default now(),
    updated_at      timestamptz not null default now()
);
create unique index if not exists uk_user_session__token_hash on user_session (token_hash);
create index if not exists ix_user_session__user_id on user_session (user_id);
```

- `user` 는 PostgreSQL 과 H2 의 예약어라 테이블만 `users` 로 한다. 엔티티와 다른 이름은 `user` 다.
- 처음에는 로그인 수단이 `users` 안에 있었다(`V261227__create_users.sql`). `V261228__split_user_identity.sql` 이 나눈다.
- `schema.sql`, `db/migration` 의 증분 파일, 엔티티의 `@Table` 인덱스를 함께 맞춘다(백엔드 지침).
- 14세 확인은 열을 두지 않는다. 확인 없이는 사용자가 생기지 않으므로 `created_at` 이 가입한 때이자 확인을 받은 때다. 본인이 누른 확인이고 나이를 검증한 것은 아니다.
- 세션은 사용자와 내부 조인으로 읽는다. 지연 로딩 프록시에서 사용자 ID 만 꺼내면 `users` 를 읽지 않아, 사용자가 없는 세션이 통과한다.
- 끝난 세션을 치우는 배치는 두지 않는다. 다시 로그인할 때 치우고, 돌아오지 않는 사용자의 줄은 남는다. 사용자마다 많아야 10줄이라 용량 문제가 되지 않는다.

## 7. 설정과 사람이 할 일

- `app.user.google.client-id`: 구글 클라이언트 ID. 브라우저에 드러나는 공개 값이라 `application.yml` 에 적는다. 공통 값은 개발용이고 `prod` 에서 운영용으로 덮는다(로컬 주소를 허용한 클라이언트로 운영에 로그인하지 못하게). 비어 있으면 기동에 실패하므로 시험 설정(`src/test/resources`)에도 임시 값을 넣는다.
- `app.user.session.valid-period`: 세션 기간. 로그인하거나 마지막으로 연장한 때부터 센다. 기본 `90d`. 하루보다 길어야 연장된다. `app.user.session.cap`: 사용자마다 살아 있는 세션의 상한. 기본 `10`.
- **사람이 할 일(구글 콘솔)**
  1. **구글 클라우드 프로젝트를 개발용과 운영용으로 따로 만든다.** 구글 정책이 배포 단계마다 프로젝트를 나누라고 한다(로그인만 쓰는 앱도 해당).
  2. 프로젝트마다 OAuth 동의 화면을 만든다. 범위는 기본(`openid` · `email` · `profile`)만 쓴다. 개인정보처리방침 주소 칸이 있다(`https://imstargg.com/privacy`). 기본 범위만 쓰면 게시하기 전에도 테스트 사용자를 넣지 않고 로그인할 수 있다.
  3. 프로젝트마다 웹 클라이언트를 하나씩 만든다. 개발용의 승인된 JavaScript 원본은 `http://localhost` 와 `http://localhost:3000`(구글 문서가 둘 다 넣으라고 한다). 운영용은 원본을 비워 두고, 버튼을 공개할 때 `https://imstargg.com` 을 넣는다.
  4. 두 클라이언트 ID 를 알려 준다. 개발용은 8장의 로컬 확인에, 운영용은 버튼을 공개하기 전까지 필요하다. 그전에는 임시 값으로 배포해도 앱은 뜨고 로그인만 되지 않는다. 2026-12-28 에 둘 다 만들어 넣었다.

## 8. 시험

- **구글 토큰 확인(단위)**: 시험용 키로 서명한 토큰과 시험용 공개키로 본다. 네트워크를 쓰지 않는다.
  - 정상: `azp` 가 우리 client ID 인 것과 없는 것.
  - 401: 다른 키의 서명, 다른 대상, 다른 발급자, `azp` 가 서비스 계정, 만료(라이브러리가 시계 오차 1분을 봐주므로 그보다 지난 것), `exp` · `iat` · `sub` 가 없음, `ES256` 으로 적은 토큰, 모르는 `kid` 의 되풀이, 토큰 모양이 아님, 4096자 초과.
  - 500: 공개키를 받지 못함.
- **API(`CoreApiContextTest` + MockMvc)**: 구글의 공개키만 시험용으로 바꾸고 토큰 확인과 DB 는 실제로 쓴다.
  - 첫 로그인: `idToken` 이 없거나 비면 400 `INVALID_REQUEST`. 확인 없으면 403 이고 저장된 것이 없다. 확인하면 사용자 · 세션이 하나씩 생기고 쿠키 속성이 5.2 와 같다. DB 에 토큰 원문이 없다.
  - 다시 로그인: 사용자는 그대로고 세션이 는다. 끝난 세션은 지워진다. 열한 번째 세션을 만들면 가장 오래 쓰지 않은 것이 지워진다.
  - `GET /v1/me`: 쿠키 없음 · 모르는 토큰 · 만료는 401. 세션 행은 있고 사용자 행만 없는 상태도 401. 성공하면 204 다. 연장한 지 하루가 되지 않았으면 쿠키를 내리지 않는다.
  - 연장: 하루가 지났으면 만료가 늦춰지고 같은 토큰의 쿠키가 온다. 끝난 세션은 연장되지 않는다. 로그아웃이 먼저 지운 세션은 되살아나지 않고 예외도 없다.
  - `ApiUser`: 시험용으로 만든 다른 컨트롤러에서 쿠키가 없으면 401, 있으면 그 사용자의 ID 가 온다. `ApiUser` 가 없는 API 는 잘못된 쿠키가 와도 그대로 응답한다.
  - 로그아웃: 그 세션만 지워지고, 쿠키 없이 불러도 204.
  - 로그인 수단: 한 사용자에 이어진 어느 수단으로 와도 같은 사용자로 로그인된다.
  - 탈퇴: 사용자와 로그인 수단과 모든 세션이 지워지고, 다시 로그인하면 새 사용자다. 로그인이 겹쳐 탈퇴가 먼저 끝나면 새로 가입된다.
  - 첫 로그인이 겹쳐 유니크 인덱스에 걸리면 이미 있는 사용자로 로그인된다.
- **CORS**: 허용 출처의 `DELETE` 사전 요청이 통과하고 credentials 머리말이 있다. 허용하지 않은 출처의 사전 요청과, 사전 요청 없이 바로 보낸 `POST /v1/auth/logout` 은 403 이고 세션이 그대로다.
- **구조 검사**: `DOMAINS`, `ALLOWED_RELATIONS`(`user` 는 의존 없음), 도메인 수가 이름에 적힌 `RelationsTest` 를 고친다. `AppModulesTest` 의 '넷'은 예제 코드의 수라 그대로 둔다.
- **로컬에서 끝까지 한 번**: 커밋하지 않는 임시 페이지(`http://localhost:3000`)에 구글 버튼을 띄우고 **사람이 직접 로그인해** 로그인 → `GET /v1/me` 204 → 로그아웃 → 401 → 다시 로그인 → 탈퇴 → 401 을 본다. 페이지의 요청에는 `credentials: "include"` 를 주고, 로컬 core-api 에는 `app.cors.allowed-origins` 를 실행 인자로 준다. 브라우저는 Chrome 을 쓴다(다른 브라우저가 `http://localhost` 에서 `Secure` 쿠키를 받는지는 확인하지 않았다).

## 9. 배포와 되돌리기

- 순서: 마이그레이션 → core-api. 새 테이블 둘뿐이라 지금 앱에 영향이 없다. core-api 만 minor 로 올린다.
- 로그인 수단을 나누는 `V261228__split_user_identity.sql` 도 core-api 배포 전에 적용한다. 적용한 뒤 배포 전까지 옛 앱은 로그인과 로그인 확인이 실패하지만, 가입한 사람이 없어 겪을 사람이 없다. 다른 API 는 이 테이블을 읽지 않는다. core-api 만 patch 로 올린다.
- 배포해도 운영에서 가입하는 사람은 없다. 운영용 클라이언트에 허용된 원본이 없어 사람이 ID 토큰을 받을 페이지가 없고, 서비스 계정이 만든 토큰은 `azp` 검사에 막힌다(5.1). 그래서 이번에는 개인정보처리방침을 고치지 않는다.
- 배포 뒤 확인: `GET /v1/me` 가 401 이고, 지금 화면들의 API 응답이 그대로인지 본다. 며칠 뒤 `users` 가 비어 있는지도 본다.
- 되돌리기: core-api 를 앞 판으로. 테이블은 남겨도 해가 없다.

## 10. 버튼을 공개할 때 할 일 (이번 범위 아님)

첫 로그인 기능의 설계가 이어받는다.

- 구글 버튼, 만 14세 이상 확인, 로그아웃, 탈퇴 화면. 와이어프레임 → 시안 → 디자인 시스템 순서로 승인받는다.
- 프런트 `apiFetch` 에 쿠키를 보내는 선택지와 `DELETE` 를 더한다. 로그인하지 않은 방문자까지 `GET /v1/me` 를 부르게 할지는 그때 정한다(부르면 401 이 로그에 쌓인다).
- 실제 iPhone 의 Safari 에서 로그인이 며칠 유지되는지 잰다. 연장(5.2)이 7일 안에 다시 온 사람을 유지하는지도 함께 본다. 7일 넘게 쉰 사람까지 유지하려면 API 를 `imstargg.com` 아래로 받아야 한다. 쿠키만 사라진 세션은 DB 에 남아 상한 10개에 세지만, 오래 쓰지 않은 것부터 지우므로 쓰고 있는 다른 기기보다 먼저 지워진다.
- 화면이 `GET /v1/me` 를 부르지 않으면 세션이 연장되지 않는다. 로그인한 사람의 화면은 열 때마다 부르게 한다.
- 개인정보처리방침: "회원 가입 없이"(개요)와 "회원 가입을 요구하지 않으며"(수집 항목)를 고치고, 구글 식별자 수집 · 세션 쿠키 · 보관 기간 · 탈퇴 · 로그에 남을 수 있는 식별자와 로그의 보관 기간(5.1장)을 더한다. 사람이 확인한다.
- 구글 콘솔에서 운영용 클라이언트의 원본을 등록하고 동의 화면을 게시한다. 구글은 6개월 동안 쓰지 않은 클라이언트를 지우므로(30일 전에 메일이 온다) 그대로 있는지 먼저 본다. 동의 화면에 서비스 이름이나 로고를 보이려면 구글의 브랜드 확인을 받아야 하므로 일정에 넣는다.
- 두 번째 로그인 수단을 더하면, 그것을 공개하기 전에 이미 가입한 사용자에 잇는 방법(로그인한 상태에서 더하기)을 만든다. 없으면 같은 사람이 수단마다 다른 사용자로 가입한다.
- 탈퇴할 때 그 기능의 사용자 데이터를 어떻게 지울지 정한다. `user` 는 다른 도메인을 부르지 않는다.

## 11. 도메인 정의에서 바뀌는 것

| 자리 | 지금 | 이 설계대로면 |
|---|---|---|
| 도메인 | (없음) | `user` — 사용자 |
| user 역할 | (없음) | 소셜 로그인으로 사용자를 식별하고, 로그인 상태와 탈퇴를 관리한다 |
| user 기능 | (없음) | 구글 로그인(처음이면 가입), 로그아웃, 로그인 확인, 탈퇴 |
| user 분류 | (없음) | generic |
| user 패키지 | (없음) | `user`(core-api, db-core, core-enum의 로그인 제공자) |
| user 개념 | (없음) | 사용자(로그인한 사람. 게임 계정인 플레이어와 다르다), 로그인 수단(제공자와 그 식별자의 짝. 한 사용자에 여럿일 수 있다), 세션(로그인 상태 하나. 기기마다 따로다) |
| user 외부 | (없음) | 구글 로그인 — 구글이 발급한 ID 토큰을 확인해 사용자의 식별자를 받는다 |
| user 규칙 | (없음) | 로그인 제공자의 식별자만 저장한다. 이메일·이름·사진은 저장하지 않는다 |
| user 규칙 | (없음) | 만 14세 이상임을 확인해야 가입된다 |
| user 규칙 | (없음) | 세션은 쓰는 동안 연장되고, 90일 동안 오지 않으면 끝난다. 사용자마다 10개까지이고, 넘으면 오래 쓰지 않은 것부터 끝난다 |
| user 규칙 | (없음) | 탈퇴하면 사용자·로그인 수단·세션을 바로 지운다. 다시 로그인하면 새 사용자다 |

다른 도메인의 줄과 관계 표는 바뀌지 않는다. 사용자를 가리키는 도메인이 생기면 그때 관계를 더한다.

## 12. 함께 고칠 문서

- `docs/superdomain/DOMAIN.md`(11장), `docs/superglossary/glossary.md`
  - 등록할 단어: 사용자 `user`(플레이어와 구분), 세션 `session`(로그인 상태), 제공자 `provider`(로그인을 맡는 바깥 서비스), 탈퇴 `withdraw`(삭제 `delete` 와 구분), 로그인 수단 `identity`(사용자 `user` · 백분위의 계정 `account` 와 구분), 연장 `extend`(갱신 `renewal` 과 구분)
- `imstargg-backend/AGENTS.md`: 도메인 목록, 로그인을 요구하는 방법(`ApiUser`)
- `imstargg-backend/architecture-test/README.md`: 허용 관계
- 결정 기록(ADR) 하나: "구글 로그인은 core-api 가 ID 토큰을 확인하고, 세션은 DB 에 둔다". 결정 1 · 3 · 5 와 처음의 11 을 담는다. 바뀐 11 은 "사용자의 로그인 수단은 사용자와 다른 테이블에 둔다"에 따로 적는다.

## 13. 구현에 맡기는 것

클래스 나누기와 이름, 트랜잭션 · 재시도를 거는 자리, 시험용 키를 만드는 방법, 라이브러리 버전(2026-12-27 최신 10.11.1), 커밋과 PR 나누기. 구현 전에 `Feature` 이슈를 만든다.

## 14. 근거

- [서버에서 ID 토큰 확인하기](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token): 검사 항목, `sub` 만 식별자로 쓰기, 라이브러리 권고
- [클라이언트 ID 만들기](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid): 로컬 원본, 동의 화면, 기본 범위
- [JS 참조](https://developers.google.com/identity/gsi/web/reference/js-reference): nonce 는 선택
- [WebKit 의 추적 방지](https://webkit.org/tracking-prevention/): 하위 도메인이 내린 쿠키의 7일 제한
- [구글 계정의 연령 요건](https://support.google.com/accounts/answer/1350409?hl=ko), [자녀의 구글 계정](https://support.google.com/families/answer/7103338?hl=ko)
- [구글 ID 토큰의 종류](https://docs.cloud.google.com/docs/authentication/token-types): 서비스 계정은 대상을 마음대로 고른다
- [OAuth 2.0 정책](https://developers.google.com/identity/protocols/oauth2/policies): 배포 단계마다 프로젝트 나누기
- [브랜드 확인](https://developers.google.com/identity/protocols/oauth2/production-readiness/brand-verification)
- 라이브러리: 2026-12-27 에 `google-api-client` 2.9.4 와 `nimbus-jose-jwt` 10.11.1 을 같은 토큰 22가지와 응답 없는 서버로 돌려 견줬다(리포 밖 임시 프로젝트). 공개키 주소는 [구글의 OpenID 설정](https://accounts.google.com/.well-known/openid-configuration)의 `jwks_uri`
