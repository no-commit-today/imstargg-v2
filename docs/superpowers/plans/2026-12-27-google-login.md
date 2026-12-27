# 구글 로그인 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** core-api 에 구글 로그인 · 로그아웃 · 로그인 확인 · 탈퇴 API 를 만들고, 다른 도메인의 컨트롤러가 파라미터에 `ApiUser` 를 두는 것만으로 로그인을 요구하게 한다.

**Architecture:** 새 도메인 `user` 가 구글 ID 토큰을 확인하고(`implement`), 사용자와 세션을 DB 에 둔다. 컨트롤러는 세션 토큰을 `__Host-session` 쿠키로 주고받고, `ApiUserArgumentResolver` 가 쿠키를 `api.support.ApiUser` 로 바꾼다. 프런트는 고치지 않는다.

**Tech Stack:** Spring Boot 4.1.2 · Kotlin 2.3.21 · Java 25, JPA + QueryDSL, PostgreSQL(운영) · H2(시험), `com.nimbusds:nimbus-jose-jwt:10.11.1`.

**Spec:** `docs/superpowers/specs/2026-12-27-google-login-design.md`

## Global Constraints

- 저장하는 개인정보는 구글의 `sub` 하나다. 이메일 · 이름 · 사진, ID 토큰 원문, 세션 토큰 원문은 DB · 로그 · 예외 메시지에 남기지 않는다.
- 쿠키: `__Host-session=<토큰>; Path=/; Max-Age=15552000; HttpOnly; Secure; SameSite=Lax`, `Domain` 없음. 지울 때는 같은 속성에 `Max-Age=0`.
- 세션 기간 `180d`, 사용자마다 상한 `10`. 공개키 요청 시간 제한은 연결 · 읽기 3초씩, 받아 둔 공개키는 1시간. ID 토큰은 4096자까지.
- 오류 문구: `AUTHENTICATION_REQUIRED` 401 "로그인이 필요합니다.", `INVALID_GOOGLE_ID_TOKEN` 401 "구글 로그인 정보를 확인할 수 없습니다.", `AGE_CONFIRMATION_REQUIRED` 403 "만 14세 이상 확인이 필요합니다." 로그 수준은 모두 `LogLevel.DEBUG`.
- 범위 밖: 프런트 코드, 로그인 버튼, 구글 아닌 로그인, 로그인하지 않아도 되는 `ApiUser`, 세션 청소 배치.
- `imstargg-backend/AGENTS.md` 를 먼저 읽는다. 특히 파일 하나에 클래스 하나, 인자 셋 이상은 이름 붙이기(시험도), Service 끼리 부르지 않기, JPA 는 `implement` 에서만. 현재 시각은 주입받은 `Clock` 에서만 얻는다.
- 지우기는 `deleteAllByIdInBatch` 로 한다. QueryDSL · 문자열 SQL 로 쓰면 `ProductionArchitectureTest` 의 고정 목록에 걸리고, 엔티티를 하나씩 지우면 겹친 요청에서 0행 예외가 난다.
- 명령은 `imstargg-backend/` 에서 `env -u SPRING_PROFILES_ACTIVE ./gradlew …`. 태스크 끝마다 `ktlintFormat` 뒤 `ktlintCheck`. 같은 워크트리에서 Gradle 을 동시에 둘 돌리지 않는다.
- 커밋은 태스크가 끝났다는 보고 뒤에 조정자가 한다. 커밋 시각과 push 는 사용자에게 먼저 묻는다. 커밋 끝에 `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`. 종료 키워드(`Closes` 등)를 쓰지 않는다.

## Review Focus

1. 모르는 키 번호(`kid`)의 토큰을 되풀이해 보냄: 계속 401 이고 500 이나 오류 로그가 쌓이지 않는다. → Task 2.
2. 이미 가입한 사람이 `ageConfirmed` 없이 다시 로그인함: 확인을 다시 묻지 않고 로그인된다. → Task 3.
3. 상한을 줄여 배포해 세션이 상한보다 많은 사용자가 로그인함: 넘는 것이 한 번에 정리된다. → Task 3.
4. 본문이 없거나 `idToken` 이 `null` · 빈 글자: 400 이고 500 이 아니다. → Task 4.
5. 쿠키 값이 비었거나 우리가 만든 모양이 아님: 401 이고, 로그아웃은 204 다. → Task 4.

## 시작하기 전에 (조정자)

- [ ] 이 계획이 승인되면 GitHub 이슈를 만든다(유형 `Feature`, `-R no-commit-today/imstargg-v2`, 공통 템플릿). 완료 조건: 네 API 가 main 에 반영됨, `ApiUser` 로 로그인을 요구할 수 있음, 운영에서 `GET /v1/me` 가 401 임. 제외: 버튼과 화면.
- [ ] `git fetch origin develop` 뒤 `origin/develop` 에서 `feature/<번호>-google-login` 을 딴다. 설계 문서와 이 계획을 첫 커밋으로 넣는다.

---

### Task 1: 사용자와 세션의 저장소

패키지 뿌리: db-core `imstargg-backend/infrastructure/db-core/src/{main,test,testFixtures}/kotlin/com/imstargg/infrastructure/db/core/`.

**Files:**
- Create: `imstargg-backend/core/core-enum/src/main/kotlin/com/imstargg/core/enums/user/UserProvider.kt`
- Create(main): `user/UserEntity.kt`, `user/UserSessionEntity.kt`, `user/repository/UserJpaRepository.kt`, `user/repository/UserSessionJpaRepository.kt`, `user/repository/UserSessionJpaRepositoryCustom.kt`, `user/repository/UserSessionJpaRepositoryCustomImpl.kt`
- Create(testFixtures): `test/fixture/UserEntityFixture.kt`, `test/fixture/UserSessionEntityFixture.kt`
- Create: `imstargg-backend/infrastructure/db-core/src/main/resources/db/migration/V261227__create_users.sql`
- Modify: `imstargg-backend/infrastructure/db-core/src/main/resources/schema.sql`(`feedback` 테이블 뒤)
- Modify: `imstargg-backend/architecture-test/src/test/kotlin/com/imstargg/architecture/{AppModules,Relations,RelationsTest}.kt`
- Test: `user/repository/UserSessionJpaRepositoryTest.kt`

**Interfaces:**
- Produces: `enum class UserProvider { GOOGLE }`
- Produces: `UserEntity(provider: UserProvider, providerUserId: String)`, `UserSessionEntity(user: UserEntity, tokenHash: String, expiresAt: Instant)`. 둘 다 `BaseTimeEntity` 를 상속하고 `val id: Long?`(IDENTITY, 컬럼 `user_id` · `user_session_id`)를 가진다. 바뀌는 필드는 없다(`updatable = false`).
- Produces: `UserJpaRepository.findWithLockByProviderAndProviderUserId(provider: UserProvider, providerUserId: String): UserEntity?`, `UserJpaRepository.findWithLockById(id: Long): UserEntity?` — 둘 다 `@Lock(LockModeType.PESSIMISTIC_WRITE)`
- Produces: `UserSessionJpaRepository.findByTokenHash(tokenHash: String): UserSessionEntity?`, `.findAllByUserId(userId: Long): List<UserSessionEntity>`, `.findWithUserByTokenHash(tokenHash: String): UserSessionEntity?`
- Produces(픽스처): `aUserEntity().withProviderUserId(value)`, `aUserSessionEntity(user: UserEntity).withTokenHash(value).withExpiresAt(value)`

- [ ] **Step 1: 구조 검사에 `user` 를 올린다**

`DOMAINS` 끝에 `"user"`, `ALLOWED_RELATIONS` 에 `"user" to emptyMap()`. KDoc "도메인 넷"과 `RelationsTest` 의 시험 이름 "넷"을 "다섯"으로 고친다. `AppModulesTest` 의 "넷"은 예제 코드의 수라 고치지 않는다.

- [ ] **Step 2: enum · 엔티티 · 픽스처를 만든다**

`UserSessionEntity.user` 는 `@ManyToOne(fetch = LAZY, optional = false)` + `NO_CONSTRAINT`(본보기 `PlayerBrawlerEntity.player`). `@Table` 에 설계 6장의 유니크 둘(`uk_users__provider__provider_user_id`, `uk_user_session__token_hash`)과 `ix_user_session__user_id` 를 적는다. 길이는 `provider` 32, `provider_user_id` 255, `token_hash` 64. `provider` 는 `@Enumerated(EnumType.STRING)`.

- [ ] **Step 3: 실패하는 시험을 쓴다**

`UserSessionJpaRepositoryTest(sut, userJpaRepository, entityManager) : DbCoreContextTest()`. 셋째 줄은 지연 로딩 프록시의 ID 만으로 탈퇴한 사용자가 통과하는 것을 막는 시험이다.

```kotlin
@Test
fun `토큰 해시로 세션과 사용자를 함께 찾는다`() {
    // given: 사용자 둘, 세션 둘(해시 "a".repeat(64), "b".repeat(64)). flush · clear
    val result = sut.findWithUserByTokenHash("a".repeat(64))
    assertThat(result!!.user.id).isEqualTo(first.id)
    assertThat(Hibernate.isInitialized(result.user)).isTrue()
}

@Test
fun `모르는 해시면 없다`() { assertThat(sut.findWithUserByTokenHash("c".repeat(64))).isNull() }

@Test
fun `사용자 행이 없는 세션은 찾지 않는다`() {
    // given: 세션은 두고 userJpaRepository.deleteAllByIdInBatch(listOf(first.id!!)). flush · clear
    assertThat(sut.findWithUserByTokenHash("a".repeat(64))).isNull()
}
```

- [ ] **Step 4: 실패를 확인한다**

Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew :infrastructure:db-core:test --tests "*UserSessionJpaRepositoryTest"`
Expected: `findWithUserByTokenHash` 가 없어 컴파일 실패

- [ ] **Step 5: 저장소를 만든다**

`UserSessionJpaRepositoryCustomImpl` 은 `userSessionEntity` 에서 `userEntity` 로 `innerJoin(...).fetchJoin()` 한다. 모양은 `CollectionPlayerJpaRepositoryCustomImpl` 을 따른다.

- [ ] **Step 6: DDL 을 적는다**

설계 6장의 SQL 을 그대로 두 파일에 넣는다. 마이그레이션 머리 주석은 `V261214__create_brawler_battle_ban_stats.sql` 의 모양을 따른다: 적용 시점은 core-api 배포 전, 영향은 빈 테이블 둘, 롤백은 `drop table if exists user_session, users;`(가입한 사람이 없을 때만), 멱등.

- [ ] **Step 7: 통과를 확인한다**

Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew :infrastructure:db-core:test --tests "*UserSessionJpaRepositoryTest" :architecture-test:test`
Expected: BUILD SUCCESSFUL

- [ ] **Step 8: 커밋** — `feat(db-core): 사용자와 로그인 세션 테이블을 더한다`

---

### Task 2: 구글 ID 토큰 확인

패키지 뿌리: `imstargg-backend/core/core-api/src/{main,test}/kotlin/com/imstargg/`.

**Files:**
- Modify: `imstargg-backend/gradle.properties`(`nimbusJoseJwtVersion=10.11.1`), `imstargg-backend/core/core-api/build.gradle.kts`
- Create(main): `api/user/domain/ProviderUserId.kt`, `api/user/implement/GoogleLoginProperties.kt`, `api/user/implement/GoogleJwkSource.kt`, `api/user/implement/GoogleLoginVerifier.kt`
- Modify: `api/support/ErrorType.kt`, `imstargg-backend/core/core-api/src/main/resources/application.yml`, `imstargg-backend/core/core-api/src/test/resources/application.yml`
- Create(test): `api/user/GoogleIdTokenFixture.kt`, `api/user/TestGoogleJwkConfig.kt`
- Modify(test): `CoreApiContextTest.kt`
- Test: `api/user/implement/GoogleLoginVerifierTest.kt`

**Interfaces:**
- Consumes: `UserProvider.GOOGLE`
- Produces: `data class ProviderUserId(val provider: UserProvider, val value: String)` — 빈 `value` 는 `require` 로 막는다
- Produces: `GoogleLoginVerifier(jwkSource: JWKSource<SecurityContext>, properties: GoogleLoginProperties, clock: Clock)`, `fun verify(idToken: String): ProviderUserId` — 토큰이 잘못되면 `CoreException(ErrorType.INVALID_GOOGLE_ID_TOKEN)`, 공개키를 받지 못하면 `KeySourceException` 을 그대로 올린다
- Produces: `GoogleLoginProperties(val clientId: String)`(`app.user.google`, 비면 기동 실패)
- Produces(시험): `GoogleIdTokenFixture.aGoogleIdToken()` 과 `withSub · withIssuer · withAudience · withAuthorizedParty · withIssuedAt · withExpiresAt`(모두 `null` 이면 그 값을 뺀다), `withKey(RSAKey)`, `build(): String`. 상수 `GoogleIdTokenFixture.CLIENT_ID = "test-client-id.apps.googleusercontent.com"`, `GoogleIdTokenFixture.KEY: RSAKey`(kid `test-key`). 기본값은 확인을 통과하는 토큰(`sub` 는 `"google-user-1"`, 지금부터 한 시간)
- Produces(시험): 모든 `CoreApiContextTest` 는 `GoogleIdTokenFixture.KEY` 로 서명한 토큰을 진짜로 받아들인다

- [ ] **Step 1: 의존과 설정을 더한다**

`implementation("com.nimbusds:nimbus-jose-jwt:${property("nimbusJoseJwtVersion")}")`. `application.yml` 의 공통 문서에 `app.user.google.client-id: imstargg-local.apps.googleusercontent.com`, `prod` 문서에 `imstargg-prod.apps.googleusercontent.com` 을 두고, 구글 콘솔에서 만든 값으로 바꾸기 전의 임시 값이라 이대로는 아무도 로그인할 수 없다고 주석을 단다. 시험 설정에는 `GoogleIdTokenFixture.CLIENT_ID` 와 같은 값을 넣는다.

- [ ] **Step 2: 실패하는 시험을 쓴다**

`GoogleLoginVerifierTest` 는 Spring 없이 `ImmutableJWKSet(JWKSet(KEY.toPublicJWK()))` 과 `Clock.fixed` 로 돈다. 시각은 토큰의 `iat` · `exp` 와 같은 기준 `NOW` 에서 잰다.

```kotlin
// 통과: 값은 ProviderUserId(UserProvider.GOOGLE, "google-user-1")
//  - 기본 토큰 / 발급자가 "accounts.google.com" / azp 가 없음 / exp 가 NOW 보다 30초 전(시계 오차 1분 안)

@ParameterizedTest(name = "{0}")
@MethodSource("invalidTokens")
fun `잘못된 토큰은 INVALID_GOOGLE_ID_TOKEN 이다`(name: String, idToken: String) {
    val ex = catchThrowableOfType(CoreException::class.java) { sut.verify(idToken) }
    assertThat(ex.errorType).isEqualTo(ErrorType.INVALID_GOOGLE_ID_TOKEN)
    assertThat(ex.message).doesNotContain(idToken)
}
// invalidTokens:
//  다른 키의 서명(kid 는 test-key), 다른 aud, 발급자 "https://evil.example", azp "112010400000000710080",
//  exp 가 NOW 보다 2분 전, exp 없음, iat 없음, sub 없음, sub 가 "",
//  헤더만 {"alg":"ES256","kid":"test-key"} 로 바꾼 토큰, {"alg":"none"} 에 서명 없음,
//  "abc", "a.b.c", "..", 4097자("a".repeat(4097))

@Test
fun `모르는 키 번호를 되풀이해 라이브러리가 공개키 요청을 멈춰도 INVALID_GOOGLE_ID_TOKEN 이다`() {
    val sut = GoogleLoginVerifier(jwkSource = { _, _ -> throw RateLimitReachedException() }, properties = properties, clock = clock)
    // errorType 이 INVALID_GOOGLE_ID_TOKEN
}

@Test
fun `공개키를 받지 못하면 그 예외를 그대로 올린다`() {
    val sut = GoogleLoginVerifier(jwkSource = { _, _ -> throw JWKSetRetrievalException("down", null) }, properties = properties, clock = clock)
    assertThatThrownBy { sut.verify(idToken) }.isInstanceOf(KeySourceException::class.java)
}
```

- [ ] **Step 3: 실패를 확인한다**

Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-api:test --tests "*GoogleLoginVerifierTest"`
Expected: `GoogleLoginVerifier` 가 없어 컴파일 실패

- [ ] **Step 4: `GoogleJwkSource` 를 만든다**

`@Component class GoogleJwkSource : JWKSource<SecurityContext>`. 안에서 `JWKSourceBuilder.create<SecurityContext>(URL, DefaultResourceRetriever(3_000, 3_000, 50 * 1024)).cache(3_600_000, 10_000).build()` 에 맡긴다. 주소는 `https://www.googleapis.com/oauth2/v3/certs`. 만들 때는 네트워크를 쓰지 않는다.

- [ ] **Step 5: `GoogleLoginVerifier` 를 만든다**

`DefaultJWTProcessor` 에 `JWSVerificationKeySelector(JWSAlgorithm.RS256, jwkSource)` 와, 대상이 client ID 이고 필수 값이 `iss · sub · iat · exp` 인 `DefaultJWTClaimsVerifier` 를 건다. 시각은 그 클래스의 `protected Date currentTime()` 을 덮어 `clock` 에서 준다(시계 오차는 기본 60초 그대로). 길이는 읽기 전에, 발급자 둘 · `azp`(있으면 client ID) · 빈 `sub` 는 `process` 뒤에 우리가 본다. 예외는 이 차례로 잡는다.

```kotlin
} catch (e: RateLimitReachedException) {   // KeySourceException 의 하위 타입이라 먼저 잡는다
    throw CoreException(ErrorType.INVALID_GOOGLE_ID_TOKEN)
} catch (e: KeySourceException) {
    throw e
} catch (e: Exception) {
    throw CoreException(ErrorType.INVALID_GOOGLE_ID_TOKEN)
}
```

- [ ] **Step 6: 컨텍스트 시험의 공개키를 바꾼다**

`TestGoogleJwkConfig`(`@TestConfiguration`)가 `@Primary` 인 `JWKSource<SecurityContext>` 로 `GoogleIdTokenFixture.KEY` 의 공개키를 준다. `CoreApiContextTest` 의 `@Import` 에 더한다. 시험마다 따로 대역을 두면 컨텍스트가 여러 번 뜬다.

- [ ] **Step 7: 통과를 확인한다**

Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-api:test --tests "*GoogleLoginVerifierTest" --tests "*WebMvcConfigTest"`
Expected: BUILD SUCCESSFUL(뒤의 것은 컨텍스트가 뜨는지 본다)

- [ ] **Step 8: 커밋** — `feat(core-api): 구글 ID 토큰을 확인한다`

---

### Task 3: 로그인 · 세션 · 탈퇴

패키지 뿌리: `imstargg-backend/core/core-api/src/{main,test}/kotlin/com/imstargg/api/user/`.

**Files:**
- Create(main): `domain/UserSessionToken.kt`, `domain/UserSession.kt`, `domain/UserSessions.kt`, `domain/UserLogin.kt`, `implement/UserSessionProperties.kt`, `implement/UserSessionTokenGenerator.kt`, `implement/UserRepository.kt`, `application/UserService.kt`
- Modify: `../support/ErrorType.kt`(`AGE_CONFIRMATION_REQUIRED`), `application.yml`(`app.user.session.valid-period: 180d`, `cap: 10`)
- Test: `domain/UserSessionTokenTest.kt`, `domain/UserSessionsTest.kt`, `application/UserServiceTest.kt`, `implement/UserRepositoryTest.kt`

**Interfaces:**
- Consumes: Task 1 의 저장소와 엔티티, `GoogleLoginVerifier.verify`, `ProviderUserId`, `GoogleIdTokenFixture`
- Produces: `@JvmInline value class UserSessionToken(val value: String)` — `fun hash(): String`(SHA-256, 소문자 16진수 64자), `toString()` 은 `"UserSessionToken(***)"`
- Produces: `data class UserSession(val id: Long, val expiresAt: Instant)` — `fun isExpired(now: Instant): Boolean`(`expiresAt` 과 같은 시각부터 참)
- Produces: `class UserSessions(values: List<UserSession>)` — `fun findAllDeletable(now: Instant, cap: Int): List<UserSession>`: 끝난 것 전부와, 새 세션 하나를 더해도 `cap` 을 넘지 않게 하는 오래된(ID 가 작은) 것
- Produces: `data class UserLogin(val token: UserSessionToken, val validPeriod: Duration)`
- Produces: `UserSessionProperties(val validPeriod: Duration = Duration.ofDays(180), val cap: Int = 10)`(`app.user.session`, 둘 다 양수), `UserSessionTokenGenerator.generate(): UserSessionToken`(`SecureRandom` 32바이트, 채움 없는 URL 용 Base64 43자)
- Produces: `UserRepository(userJpaRepository, userSessionJpaRepository, properties, transactionManager: PlatformTransactionManager)` — `login(providerUserId: ProviderUserId, ageConfirmed: Boolean, token: UserSessionToken, now: Instant): UserLogin`, `findUserId(token: UserSessionToken, now: Instant): Long?`, `deleteSession(token: UserSessionToken)`, `withdraw(userId: Long)`
- Produces: `UserService` — `loginWithGoogle(idToken: String, ageConfirmed: Boolean): UserLogin`, `logout(token: UserSessionToken)`, `findUserId(token: UserSessionToken): Long?`, `withdraw(userId: Long)`

- [ ] **Step 1: 도메인의 실패하는 시험을 쓴다**

```kotlin
// UserSessionTokenTest
assertThat(UserSessionToken("abc").hash()).isEqualTo("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad")
assertThat("${UserSessionToken("abc")}").doesNotContain("abc")

// UserSessionsTest. ID 가 클수록 나중에 만든 세션
// `끝난 세션은 상한과 무관하게 지운다`: 끝난 것 1(expiresAt == now), 산 것 2 · 3, cap 10 → [1]
// `새 세션까지 상한을 넘으면 오래된 것을 지운다`: 산 것 1..10, cap 10 → [1]
// `상한을 줄이면 넘는 것을 한 번에 지운다`: 산 것 1..10, cap 3 → [1..8]
// `상한 안이면 지우지 않는다`: 산 것 1..9, cap 10 → []
assertThat(sut.findAllDeletable(now = now, cap = 10).map { it.id }).containsExactly(1L)
```

- [ ] **Step 2: 실패를 확인하고, 도메인 넷을 만들어 통과시킨다**

Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-api:test --tests "*UserSessionTokenTest" --tests "*UserSessionsTest"`
Expected: 처음에는 컴파일 실패, 만든 뒤 BUILD SUCCESSFUL

- [ ] **Step 3: Service 의 실패하는 시험을 쓴다**

`UserServiceTest : CoreApiContextTest()`, `@AfterEach` 에 `cleanUp.all()`. 토큰은 `aGoogleIdToken()` 으로 만든다.

```kotlin
@Test
fun `첫 로그인에 나이 확인이 없으면 가입시키지 않고 아무것도 저장하지 않는다`() {
    val ex = catchThrowableOfType(CoreException::class.java) { sut.loginWithGoogle(idToken = idToken, ageConfirmed = false) }
    assertThat(ex.errorType).isEqualTo(ErrorType.AGE_CONFIRMATION_REQUIRED)
    assertThat(userJpaRepository.count()).isZero()
    assertThat(userSessionJpaRepository.count()).isZero()
}

@Test
fun `나이를 확인하면 가입되고 세션이 생긴다`() {
    val result = sut.loginWithGoogle(idToken = idToken, ageConfirmed = true)
    val user = userJpaRepository.findAll().single()
    assertThat(user.provider).isEqualTo(UserProvider.GOOGLE)
    assertThat(user.providerUserId).isEqualTo("google-user-1")
    assertThat(userSessionJpaRepository.findAll().single().tokenHash).isEqualTo(result.token.hash())
    assertThat(result.validPeriod).isEqualTo(Duration.ofDays(180))
    assertThat(sut.findUserId(result.token)).isEqualTo(user.id)
}
// `이미 가입한 사람은 나이 확인 없이 다시 로그인된다`: 두 번째는 ageConfirmed = false → 사용자 1, 세션 2
// `열한 번째 로그인은 가장 오래된 세션을 지운다`: 11번 로그인 → 세션 10, findUserId(첫 토큰) == null, 마지막 토큰은 찾는다
// `끝난 세션은 로그인할 때 지우고, 로그인으로 치지 않는다`: 만료가 지난 UserSessionEntity 를 저장 → findUserId == null → 로그인 뒤 그 행이 없다
// `로그아웃은 그 세션만 지우고, 모르는 토큰이어도 실패하지 않는다`
// `탈퇴하면 사용자와 모든 세션이 지워지고, 다시 로그인하면 새 사용자다`: 세션 둘 → withdraw → count 0 · 0 → 새 로그인의 사용자 ID 가 다르다
// `이미 탈퇴한 사용자를 다시 탈퇴시켜도 실패하지 않는다`
```

- [ ] **Step 4: 실패를 확인한다**

Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-api:test --tests "*UserServiceTest"`
Expected: `UserService` 가 없어 컴파일 실패

- [ ] **Step 5: `UserRepository` 와 `UserService` 를 만든다**

`login` 은 `TransactionTemplate` 한 번에: 잠그며 사용자 찾기 → 없으면 `ageConfirmed` 를 보고 저장하거나 `AGE_CONFIRMATION_REQUIRED` → `UserSessions.findAllDeletable` 의 것을 지우기 → 새 세션 저장. `DataIntegrityViolationException` 이 나면 `execute` 바깥에서 잡아 새 트랜잭션으로 **한 번만** 다시 하고, 또 나면 올린다. 부르는 쪽에 트랜잭션이 있으면 재시도가 듣지 않는다고 KDoc 에 적는다. `withdraw` 는 `findWithLockById` 로 잠근 뒤 세션, 사용자 차례로 지우고, 사용자가 없으면 그대로 끝낸다. `findUserId` 는 `findWithUserByTokenHash` 로 읽는다. `UserService.loginWithGoogle` 은 `verify` 를 먼저 끝내고 저장소를 부른다(외부 호출은 트랜잭션 밖).

- [ ] **Step 6: 겹친 첫 로그인의 시험을 쓴다**

`UserRepositoryTest : CoreApiContextTest()`. 첫 조회 때만 다른 트랜잭션이 먼저 가입을 끝내게 하는 `UserJpaRepository` 를 끼워 경합을 늘 같은 순서로 만든다. `sut` 은 주입받지 않고 이 저장소와 주입받은 나머지로 직접 만든다.

```kotlin
private class RacingUserJpaRepository(
    private val delegate: UserJpaRepository,
    private val beforeFirstFind: () -> Unit,
) : UserJpaRepository by delegate {
    private var first = true

    override fun findWithLockByProviderAndProviderUserId(provider: UserProvider, providerUserId: String): UserEntity? {
        if (!first) return delegate.findWithLockByProviderAndProviderUserId(provider, providerUserId)
        first = false
        beforeFirstFind()   // PROPAGATION_REQUIRES_NEW 로 같은 사용자를 저장하고 커밋한다
        return null
    }
}

@Test
fun `첫 로그인이 겹쳐 유니크 인덱스에 걸리면 이미 있는 사용자로 로그인된다`() {
    val result = sut.login(providerUserId = providerUserId, ageConfirmed = true, token = token, now = now)
    assertThat(userJpaRepository.count()).isEqualTo(1)
    assertThat(userSessionJpaRepository.findAll().single().tokenHash).isEqualTo(result.token.hash())
}
```

이 시험이 재시도를 실제로 타는지 확인한다: 재시도를 잠깐 지우면 `DataIntegrityViolationException` 으로 실패해야 한다. 되돌린다.

- [ ] **Step 7: 통과를 확인한다**

Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-api:test --tests "com.imstargg.api.user.*" :architecture-test:test`
Expected: BUILD SUCCESSFUL

- [ ] **Step 8: 커밋** — `feat(core-api): 구글 로그인으로 가입하고 세션을 관리한다`

---

### Task 4: API 와 `ApiUser`

패키지 뿌리: `imstargg-backend/core/core-api/src/{main,test}/kotlin/com/imstargg/api/`.

**Files:**
- Create(main): `support/ApiUser.kt`, `user/controller/AuthController.kt`, `user/controller/MeController.kt`, `user/controller/UserSessionCookie.kt`, `user/controller/ApiUserArgumentResolver.kt`, `user/controller/request/GoogleLoginRequest.kt`
- Modify: `support/ErrorType.kt`(`AUTHENTICATION_REQUIRED`), `config/WebMvcConfig.kt`, `imstargg-backend/core/core-api/src/main/resources/application.yml`
- Test: `user/controller/AuthControllerTest.kt`, `user/controller/MeControllerTest.kt`, `user/controller/ApiUserArgumentResolverTest.kt`, `config/WebMvcConfigTest.kt`

**Interfaces:**
- Consumes: `UserService`, `UserLogin`, `UserSessionToken`, `GoogleIdTokenFixture`
- Produces: `data class ApiUser(val id: Long)` — 다른 도메인이 쓰는 것은 이것뿐이다
- Produces: `UserSessionCookie`(object) — `const val NAME = "__Host-session"`, `create(login: UserLogin): ResponseCookie`, `delete(): ResponseCookie`, `read(request: HttpServletRequest): UserSessionToken?`(없거나 비면 `null`)
- Produces: `GoogleLoginRequest(@field:NotBlank val idToken: String?, val ageConfirmed: Boolean = false)` — `toString()` 에 `idToken` 을 넣지 않는다

- [ ] **Step 1: 실패하는 시험을 쓴다**

`AuthControllerTest`, `MeControllerTest` 는 `@AutoConfigureMockMvc` + `CoreApiContextTest`(본보기 `FeedbackControllerTest`).

```kotlin
// AuthControllerTest
@Test
fun `로그인하면 204 와 세션 쿠키를 준다`() {
    // POST /v1/auth/google {"idToken":"<유효>","ageConfirmed":true}
    // status 204, 본문 없음
    assertThat(setCookie).startsWith("__Host-session=").contains("Path=/", "Max-Age=15552000", "Secure", "HttpOnly", "SameSite=Lax").doesNotContain("Domain")
    assertThat(userSessionJpaRepository.findAll().single().tokenHash).isNotEqualTo(cookieValue)
}
// `나이 확인이 없는 첫 로그인은 403 이고 쿠키가 없다`: ageConfirmed 를 뺀 본문 → 403, $.errorType == "AGE_CONFIRMATION_REQUIRED", Set-Cookie 없음
// `토큰이 잘못되면 401 이다`: "abc" → 401, $.errorType == "INVALID_GOOGLE_ID_TOKEN", 응답 본문에 보낸 토큰이 없음
// `idToken 이 없거나 null 이거나 비면 400 INVALID_REQUEST 다`: {} · {"idToken":null} · {"idToken":" "} → 400, $.errorType == "INVALID_REQUEST"
// `본문이 없으면 400 이다`
// `로그아웃하면 그 세션이 지워지고 쿠키를 지운다`: 204, Set-Cookie 에 "__Host-session=;" 와 "Max-Age=0", 세션 0
// `쿠키가 없거나 비었거나 모르는 값이어도 로그아웃은 204 다`

// MeControllerTest
// `로그인했으면 204 이고 저장하지 말라고 답한다`: 204, Cache-Control == "no-store", Set-Cookie 없음
// `쿠키가 없거나 비었거나 모르는 값이면 401 이다`: $.errorType == "AUTHENTICATION_REQUIRED"
// `세션이 끝났으면 401 이다`: 만료가 지난 UserSessionEntity 를 저장하고 그 토큰으로
// `탈퇴하면 204 와 쿠키 지움을 주고, 다른 기기의 쿠키도 401 이 된다`: 두 번 로그인 → 하나로 DELETE /v1/me → 다른 쿠키로 GET /v1/me 401
// `로그인하지 않으면 탈퇴는 401 이다`
```

`ApiUserArgumentResolverTest` 는 `CoreApiContextTest` 에서 해석기를 받아, 시험 안의 컨트롤러 하나로 `standaloneSetup(…).setCustomArgumentResolvers(sut).setControllerAdvice(ApiExceptionHandler(clock))` 을 만든다. 그 컨트롤러에는 스테레오타입 애노테이션을 달지 않는다(다른 컨텍스트 시험에 스캔된다).

```kotlin
private class ProbeController {
    @GetMapping("/probe/user") @ResponseBody fun user(user: ApiUser): String = "${user.id}"
    @GetMapping("/probe/open") @ResponseBody fun open(): String = "open"
}
// `쿠키가 있으면 그 사용자의 ID 가 온다` / `쿠키가 없으면 401 이고, 요청에 id 를 넣어도 마찬가지다`: GET /probe/user?id=1 → 401
// `ApiUser 가 없는 컨트롤러는 잘못된 쿠키가 와도 그대로 답한다`: GET /probe/open + 모르는 쿠키 → 200 "open"
```

`WebMvcConfigTest` 에 더한다.

```kotlin
// `허용된 origin 의 DELETE 사전 요청이 통과하고 쿠키를 허용한다`: OPTIONS /v1/me, 요청 메서드 DELETE → 200, Access-Control-Allow-Credentials == "true"
// `허용하지 않은 origin 의 사전 요청은 403 이다`: Origin https://evil.example
// `허용하지 않은 origin 이 사전 요청 없이 보낸 로그아웃은 403 이고 세션이 그대로다`: POST /v1/auth/logout + 유효 쿠키 + Origin https://cdn.imstargg.com → 403, 세션 1
```

- [ ] **Step 2: 실패를 확인한다**

Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-api:test --tests "com.imstargg.api.user.controller.*" --tests "*WebMvcConfigTest"`
Expected: 컴파일 실패

- [ ] **Step 3: 컨트롤러 · 쿠키 · 해석기를 만든다**

`ApiUserArgumentResolver(userService: UserService) : HandlerMethodArgumentResolver` 는 `@Component` 이고 파라미터 타입이 `ApiUser` 일 때만 받는다. 쿠키가 없거나 `findUserId` 가 `null` 이면 `CoreException(AUTHENTICATION_REQUIRED)`. 경로와 응답은 설계 5장의 표다. `GET /v1/me` 만 `CacheControl.noStore()` 를 붙인다. `ApiUser` 의 KDoc 에 "컨트롤러 파라미터에 두면 로그인을 요구한다. 빠뜨리면 공개 API 가 된다"를 적는다.

- [ ] **Step 4: `WebMvcConfig` 를 고친다**

생성자에 `ApiUserArgumentResolver` 를 받아 `addArgumentResolvers` 로 등록한다. CORS 는 `allowedMethods("GET", "POST", "DELETE", "OPTIONS")`, `allowCredentials(true)`. 출처 목록이 비면 매핑하지 않는 지금 동작은 그대로 둔다.

- [ ] **Step 5: 로컬의 요청 원문 로그를 끈다**

`application.yml` 의 `local` · `local-dev` 문서에서 `logging.level.org.apache.coyote.http11: trace` 를 지운다(그 `logging` 묶음에 다른 값이 없다).

Run: `grep -c http11 core/core-api/src/main/resources/application.yml`
Expected: `0`

- [ ] **Step 6: 통과를 확인한다**

Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-api:test :architecture-test:test`
Expected: BUILD SUCCESSFUL. 지금 있는 API 의 시험도 모두 통과한다.

- [ ] **Step 7: 커밋** — `feat(core-api): 로그인 API 와 ApiUser 파라미터를 더한다`

---

### Task 5: 문서

**Files:**
- Modify: `docs/superdomain/DOMAIN.md`, `docs/superglossary/glossary.md`, `imstargg-backend/AGENTS.md`, `imstargg-backend/architecture-test/README.md`
- Create: `docs/superdomain/adr/2026-12-27-google-login-id-token-db-session.md`

- [ ] **Step 1: `DOMAIN.md`** — superdomain:domain 스킬로 설계 11장의 `user` 를 더한다. 다른 도메인의 줄과 관계 표는 고치지 않는다.
- [ ] **Step 2: 용어 사전** — superglossary:glossary 스킬로 사용자 `user`, 세션 `session`, 제공자 `provider`, 탈퇴 `withdraw` 를 더한다. '나이 `age`' 의 설명에 가입할 때의 나이 확인(`ageConfirmed`)은 다른 뜻이라고 덧붙인다.
- [ ] **Step 3: 결정 기록** — superdomain:adr 스킬로 하나. 제목 "구글 로그인은 core-api 가 ID 토큰을 확인하고, 세션은 DB 에 둔다". 설계의 결정 1 · 3 · 5 · 11 을 정한 사람 · 이유 · 버린 안 · 비용과 함께 적는다.
- [ ] **Step 4: 백엔드 지침** — `AGENTS.md` 의 '패키지' 항목 도메인 목록에 `user` 를 더하고, Key Patterns 에 한 항목을 더한다: "**로그인 요구**: 컨트롤러 파라미터에 `ApiUser`(`api.support`)를 두면 로그인을 요구하고, 없으면 401 이다. 다른 도메인은 세션 · 쿠키 · 구글을 모른다. `GET` 으로 상태를 바꾸는 API 를 만들지 않는다(CSRF 토큰이 없다)."
- [ ] **Step 5: 구조 검사 README** — 허용 관계 줄 끝에 "`user` 는 어느 도메인에도 의존하지 않는다"를 더한다.
- [ ] **Step 6: 커밋** — `docs: 사용자 도메인과 구글 로그인 결정을 기록한다`

---

### Task 6: 실제 DB 와 실제 구글로 확인

**Files:**
- Modify: `imstargg-backend/core/core-api/src/main/resources/application.yml`(실제 client ID)

- [ ] **Step 1: 백엔드 전체 검사**

Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew ktlintCheck test`
Expected: BUILD SUCCESSFUL

- [ ] **Step 2: PostgreSQL 에서 같은 시험을 돌린다**

H2 시험은 `schema.sql` 을 쓰지 않으므로 매핑과 잠금을 진짜 DB 에서 본다. 임시 컨테이너에만 돌린다(시험이 테이블을 비운다).

```bash
docker run -d --name imstargg-login-pg -e POSTGRES_PASSWORD=secret -e POSTGRES_DB=imstargg -p 127.0.0.1:15434:5432 postgres:18.3
docker exec -i imstargg-login-pg psql -h 127.0.0.1 -U postgres -d imstargg -v ON_ERROR_STOP=1 < infrastructure/db-core/src/main/resources/schema.sql
docker exec -i imstargg-login-pg psql -h 127.0.0.1 -U postgres -d imstargg -v ON_ERROR_STOP=1 < infrastructure/db-core/src/main/resources/db/migration/V261227__create_users.sql
JAVA_TOOL_OPTIONS="-Dstorage.datasource.core.driver-class-name=org.postgresql.Driver -Dstorage.datasource.core.jdbc-url=jdbc:postgresql://localhost:15434/imstargg -Dstorage.datasource.core.username=postgres -Dstorage.datasource.core.password=secret -Dspring.jpa.hibernate.ddl-auto=validate" \
  env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-api:test --tests "com.imstargg.api.user.*" --rerun
```

Expected: 마이그레이션은 이미 있다는 NOTICE 만 내고(멱등) 끝나며, 시험은 BUILD SUCCESSFUL. 시험 로그의 `Database JDBC URL` 이 postgresql 이다.

- [ ] **Step 3: 구글 콘솔 (사용자)**

설계 7장의 네 가지를 부탁하고 두 client ID 를 받는다. 받을 때까지 Step 4 · 5 는 기다린다. 앞의 태스크와 develop PR 은 임시 값으로 끝낼 수 있다.

- [ ] **Step 4: 실제 값을 넣고 로컬에서 끝까지 한 번 (사용자와 함께)**

`application.yml` 의 두 값을 바꾼다. Step 2 의 DB 에 붙여 core-api 를 띄우고(`--app.cors.allowed-origins=http://localhost:3000`), 커밋하지 않는 임시 페이지를 `http://localhost:3000` 에 띄운다. 페이지는 `https://accounts.google.com/gsi/client` 의 버튼과, `credentials: "include"` 로 네 API 를 부르는 단추 넷이다. Chrome 에서 사용자가 직접 로그인한다.

Expected: 나이 확인 없이 403 → 확인하고 204 → `GET /v1/me` 204 → 로그아웃 → 401 → 다시 로그인 → 탈퇴 → 401. `users` 는 비고, core-api 콘솔에 `eyJ`(ID 토큰의 첫 글자)와 이메일이 없다.

- [ ] **Step 5: 정리하고 커밋** — 띄운 컨테이너 · core-api · 페이지만 끈다. `chore(core-api): 구글 클라이언트 ID 를 넣는다`

## 배포 (따로 승인받는다)

1. develop PR 을 만들 때 release 스킬로 core-api 를 minor(`1.11.0-SNAPSHOT`)로 올린다. PR 본문은 `Refs #<번호>`.
2. main 릴리스 전에 운영 client ID 가 임시 값이 아닌지 본다. 운영 DB 에 `V261227__create_users.sql` 을 먼저 적용한다.
3. 배포 뒤 `GET https://api.imstargg.com/v1/me` 가 401 이고 지금 화면들이 그대로인지 본다. 며칠 뒤 `users` 가 비어 있는지 본다(비어 있지 않으면 설계 9장의 전제가 틀린 것이다).
4. 되돌리기는 core-api 를 앞 판으로 내린다. 테이블은 둔다.
