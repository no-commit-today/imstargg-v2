# imstargg-tools

프로젝트 에이전트용 CLI와 사용 지침. PostgreSQL 조회(`bin/db`), 에셋 저장(`bin/asset-store`), 브롤러 정보 올리기(`bin/brawler-info-store`)를 제공한다.

## 인증정보 취급

- `.secrets/`는 사용자만 편집하는 접속정보 저장 영역이다. 에이전트는 파일 열람·검색·출력·복사·수정을 하지 않는다. 숨김/ignored 파일을 포함하는 전체 검색에서도 제외한다.
- 최초 설치 때만 `secrets.example/`의 예시를 복사해 비어 있는 설정을 생성할 수 있다. 기존 파일을 읽거나 덮어쓰지 않는다.
- 인증정보를 `cat`, `rg`, `source`, 환경변수 덤프, 디버그 추적(`set -x`, `sh -x`) 등으로 읽거나 출력하지 않는다.
- 실제 비밀번호·호스트·계정을 채팅으로 요청하지 않는다. 설정은 사용자가 직접 한다.
- `.secrets/` 경로는 CLI에 전달하며, 내용은 `psql`/libpq가 읽게 한다. 이 구분은 작업 지침이며 기술적 접근 차단이 아니다.
- 접속 문자열, 비밀번호 인수, `PGPASSWORD`로 로컬 설정을 우회하지 않는다.
- `.secrets/` 파일을 Git에 강제 추가하지 않는다. 예시에는 가짜 값만 사용한다.
- Claude Code의 Read/Edit 거부 규칙은 `.claude/settings.json`에 있다. 거부된 파일을 셸·Python 등 다른 경로로 읽으려 하지 않는다. 이 규칙은 모든 하위 프로세스의 읽기를 막는 샌드박스 차단과는 다르다.

## 도구를 고친 뒤

`bin/asset-store`·`bin/brawler-info-store` 를 고쳤으면 저장소 루트에서 테스트를 돌린다(표준 라이브러리만 쓴다, 20초쯤 걸린다):

```sh
python3 -B -m unittest discover -s imstargg-tools/tests
```

동작을 바꿨으면 `tests/` 에 그 경우를 더하고, 결과 JSON·종료 코드가 바뀌면 이 문서의 설명도 함께 고친다.

## PostgreSQL 사용

저장소 루트 기준:

```sh
./imstargg-tools/bin/db live -c 'SELECT 1;'
./imstargg-tools/bin/db live -c 'SELECT * FROM information_schema.tables LIMIT 20;'
```

- 접속정보는 스크립트 옆의 `imstargg-tools/.secrets/` 에서 찾는다. `.secrets/` 는 Git 에서 빠져 메인 체크아웃에만 있으므로, 워크트리에서는 메인 체크아웃의 `bin/db` 를 부른다(예: `"$(git rev-parse --path-format=absolute --git-common-dir)/../imstargg-tools/bin/db" live -c 'SELECT 1;'`).
- 사용 가능한 서비스는 `live`(운영 DB) 하나다. 다른 서비스가 필요하면 사용자에게 묻고, 파일을 열어 이름을 찾지 않는다.
- 운영 DB이므로 인덱스를 타지 않는 대량 스캔·장시간 쿼리를 피한다. 큰 테이블은 조건과 LIMIT를 먼저 확인하고 필요하면 `EXPLAIN`으로 계획을 본다.
- 기본 작업은 조회다. 필요한 컬럼과 LIMIT를 사용하고 대량 출력·민감 데이터 조회를 피한다.
- 서비스 설정에 읽기 전용(`default_transaction_read_only`)·실행 시간 제한(`statement_timeout`) 기본값이 걸려 있을 수 있다. 쓰기 거부나 시간 초과가 나면 임의로 해제하지 않는다.
- DDL/DML은 사용자가 해당 변경을 요청한 경우에만 `BEGIN READ WRITE; ... COMMIT;`으로 수행한다. 읽기 전용 기본값은 세션 설정일 뿐 쓰기를 강제로 막지 않는다.
- 연결 실패 시 사용자에게 로컬 설정·네트워크·DB 권한 확인을 요청한다. 설정 파일을 대신 읽지 않는다.

## 에셋 저장

에셋 수집 스킬(`.claude/skills/asset-collect`)이 받아 둔 결과물 폴더의 이미지를, 로컬에서 띄운 관리자 API(`core-admin`)로 올려 `brawlstars_image` 에 등록한다. 저장소 루트 기준:

```sh
./imstargg-tools/bin/asset-store <결과물 폴더> --type PLAYER_ICON --dry-run
./imstargg-tools/bin/asset-store <결과물 폴더> --type PLAYER_ICON
```

- 결과물 폴더는 메인 체크아웃 루트의 `.assets/{날짜}-{slug}/` 다. 그 안의 `manifest.json` 을 읽는다.
- `--type` 은 꼭 적는다. 여러 번 줄 수 있다. 적은 유형의 항목만 올리고 나머지는 유형별 개수로 보고한다.
- 이미 등록된 id 는 건너뛴다. 그래서 다시 실행해도 안전하다.
- 한 항목이 실패해도 끝까지 간다. 결과는 JSON 으로 나온다(`summary`, `uploaded`, `skippedRegistered`, `skippedOtherTypes`, `failed`). `summary` 는 유형별 개수와 합계 바이트다(`uploaded`, `bytes`, `skippedRegistered`, `failed`). `--dry-run` 에서 `uploaded` 는 올릴 것이다. 종료 코드는 0 성공, 1 실패한 항목이 있음, 2 실행할 수 없음이다.
- 관리자의 응답이 등록 목록의 모양이 아니면 올리지 않고 종료 코드 2 로 멈춘다. 그 주소에 다른 서버가 떠 있지 않은지 본다.
- 관리자 주소의 기본값은 `http://localhost:8080` 이다. 다르면 `--admin` 으로 준다. 도구는 시작할 때 대상 주소를 표준 오류에 적는다.

지킬 것:

- **어디에 올라가는지 먼저 확인한다.** 올라가는 곳은 그 관리자가 띄워진 프로필의 스토리지와 DB 다. 운영 프로필로 띄운 관리자라면 운영에 쓴다. 어느 프로필인지 모르면 사용자에게 묻는다.
- **올리기 전에 `--dry-run` 결과를 사용자에게 보이고 확인받는다.** `summary` 의 올릴 개수, 합계 바이트, 건너뛰는 것, 실패와 `skippedOtherTypes` 를 보인다. 묶음은 항목이 많으니 목록 대신 `summary` 를 보인다. 확인 없이 `--dry-run` 을 빼지 않는다.
- **크기를 정하지 않은 유형은 적지 않는다.** 초상화·가젯·스타파워·하이퍼차지·기어·버피의 팬 키트 원본은 운영 중인 이미지보다 크다. 사용자가 그 유형을 올리라고 하기 전에는 `--type` 에 넣지 않는다. 플레이어 아이콘(`PLAYER_ICON`), 클럽 배지(`CLUB_BADGE`), 브롤러 기본 핀(`BRAWLER_PIN`)은 받은 그대로 올린다.
- **버피 상태 이미지 유형은 받은 그대로 올린다.** `GADGET_BUFFY_STATE`·`STAR_POWER_BUFFY_STATE`·`HYPER_CHARGE_BUFFY_STATE` 는 버피 상태 이미지 스킬(`.claude/skills/buffy-state-image`)이 크기를 정해 만든 것이다. 결과물 폴더는 `.assets/{날짜}-buffy-state-{버전}/` 이고, 보류한 이미지는 `manifest.json` 에 없어 올라가지 않는다.
- **`--overwrite` 는 사용자가 덮어쓰라고 한 때만 쓴다.** 확장자가 달라지면 옛 파일이 지워지고, 사이트가 새 주소를 내려 주기까지 그 이미지가 깨져 보이거나 옛 그림으로 보일 수 있다(옛 파일이 CDN 에 남아 있는 곳). 확장자가 같으면 같은 주소의 파일이 바뀌므로, CDN 과 브라우저의 캐시가 끝날 때까지 옛 그림이 보일 수 있다. 덮어쓰기를 묻기 전에 아래의 걸리는 시간을 함께 알린다.
- **사이트가 새 주소를 내려 주기까지 걸리는 시간은 데이터마다 다르다.** 공개 API 의 서버 캐시 5분 위에 프런트의 캐시가 더해진다(`imstargg-frontend/src/lib/cache.ts` — 서버 데이터 캐시 `CACHE_SECONDS`, 브라우저 쿼리 `QUERY_STALE_TIME`). 브롤러 기준정보(초상화, 가젯, 스타파워, 하이퍼차지, 기어, 버피)는 브롤러·플레이어·이벤트 어느 화면에서든 브롤러 목록·상세를 서버 `CACHE_SECONDS.HOUR`, 브라우저 `QUERY_STALE_TIME.HOUR` 로 들고 있어 1시간 남짓 걸린다. 플레이어 아이콘·클럽 배지는 플레이어·클럽 응답에 실려 오고 그 응답은 프런트가 캐시하지 않으므로(`no-store`) 몇 분 안에 바뀐다.
- 올린 뒤에는 `GET <관리자>/images/unregistered?type=PLAYER_ICON`(또는 `CLUB_BADGE`, `BRAWLER_PIN`)으로 남은 미등록 id 를 본다.
- 관리자를 띄우거나 내리는 일, 운영 프로필의 접속정보를 다루는 일은 사용자가 한다.

## 브롤러 정보 올리기

브롤러 정보 스킬(`.claude/skills/brawler-info`)이 만든 수집 결과 폴더의 문서를, 로컬에서 띄운 관리자 API(`core-admin`)에 저장된 문서와 견줘 달라진 것만 올린다. 저장소 루트 기준:

```sh
./imstargg-tools/bin/brawler-info-store <수집 결과 폴더> --dry-run
./imstargg-tools/bin/brawler-info-store <수집 결과 폴더>
```

- 수집 결과 폴더는 메인 체크아웃 루트의 `.assets/brawler-info/{날짜}-{버전}/` 다. 수집이 0 으로 끝난 폴더만 `manifest.json` 과 `documents/` 가 있다. 그 `manifest.json` 을 읽고, 문서 파일마다 해시를 확인한다.
- 문서마다 저장된 문서와 JSON 값으로 견준다(키 순서와 공백은 차이가 아니다). 아이템은 목록의 순번이 아니라 `brawlStarsId` 로 짝짓는다. 저장된 문서와 같은 문서는 올리지 않는다. 그래서 다시 실행해도 안전하다.
- 결과는 JSON 으로 나온다. `summary` 는 갈래별 수다(`new`, `changed`, `versionOnly`, `same`, `failed`).
  - `new`: 저장된 문서가 없는 브롤러. 올린다.
  - `changed`: 달라진 브롤러와 그 `changes`. 올린다. `changes` 의 `type` 은 `value`(수·낱말이 바뀜, `before`·`after`), `filled`(null 이 값이 됨, `after`), `emptied`(값이 null 이 됨, `before`), `sentence`(그 `language` 의 글이 바뀜. `before`·`after` 는 토막을 이어 붙인 글이고 빈칸은 `{빈칸 표기}`), `added`·`removed`(아이템이나 키가 생기거나 없어짐)다. `path` 는 문서의 자리이고, 아이템은 `gadgets[23000347]` 처럼 id 로 적는다.
  - `versionOnly`: `gameVersion` 만 다른 브롤러. 달라진 것으로 세지 않되, 버전 표시를 새 버전으로 올린다.
  - `same`: 같은 브롤러. 올리지 않는다.
  - `failed`: 브롤러와 이유(`reason`). 해시가 다르다, 문서의 `brawlStarsId` 가 없거나 다르다, 관리자가 거절했다(404 는 등록되지 않은 브롤러, 400 은 문서의 겉이 틀림) 등이다.
- 결과의 맨 위 `renamedItems` 는 수집 결과 폴더의 `report.json` 이 적은 이름이 다른 아이템이다(`target`, `registered`, `game`). 없으면 빈 목록이다. 비어 있지 않으면 도구가 그 수를 표준 오류에 적는다. `report.json` 을 읽지 못하면 빈 목록으로 두고 표준 오류에 그렇다고 적는다. 어느 경우에도 올리기를 막지 않고 종료 코드와 `summary` 는 그대로다.
- `--dry-run` 은 저장된 문서를 조회만 하고 올리지 않는다. 등록되지 않은 브롤러는 올릴 때 관리자가 404 로 거절하므로 `--dry-run` 에서는 `new` 로 보인다.
- 한 브롤러가 실패해도 끝까지 간다. 종료 코드는 0 성공, 1 실패한 브롤러가 있음, 2 실행할 수 없음(`manifest.json` 이 없다, 관리자에 연결할 수 없다, 관리자의 응답이 저장된 문서 목록의 모양이 아니다)이다.
- 관리자 주소의 기본값은 `http://localhost:8080` 이다. 다르면 `--admin` 으로 준다. 도구는 시작할 때 대상 주소를 표준 오류에 적는다.

지킬 것:

- **어디에 올라가는지 먼저 확인한다.** 올라가는 곳은 그 관리자가 띄워진 프로필의 DB 다. 운영 프로필로 띄운 관리자라면 운영에 쓴다. 어느 프로필인지 모르면 사용자에게 묻는다.
- **수집 보고서를 먼저 본다.** 수집 결과 폴더의 `report.md` 맨 위 묶음(어긋난 화면, 견주지 않은 화면 기록, 모양이 틀린 문서, 풀린 뜻 줄·수동 값, 게임 데이터에 없는 것, 이름이 다른 아이템)을 사용자와 먼저 본다.
- **올리기 전에 `--dry-run` 결과를 사용자에게 보이고 확인받는다.** `summary` 와 함께 `new`, `changed` 의 `changes`, `versionOnly`, `failed` 를 보인다. 게임 버전이 바뀐 뒤의 `changes` 는 그 버전의 밸런스 변경 목록이다. 공식 릴리스 노트와 견준다. 확인 없이 `--dry-run` 을 빼지 않는다.
- **`renamedItems` 가 비어 있지 않으면 올리기 전에 항목마다 사용자와 판정한다.** 게임에 나온 변경이면 등록된 이름을 먼저 고친다. 아직 나오지 않은 것이면 올리지 않는다. 화면은 등록된 이름 아래에 문서의 설명을 그리므로, 둘이 다른 아이템이면 틀린 설명이 보인다.
- 관리자를 띄우거나 내리는 일, 운영 프로필의 접속정보를 다루는 일은 사용자가 한다.
