# imstargg-tools

프로젝트 에이전트용 CLI와 사용 지침. PostgreSQL 조회(`bin/db`)와 에셋 저장(`bin/asset-store`)을 제공한다.

## 인증정보 취급

- `.secrets/`는 사용자만 편집하는 접속정보 저장 영역이다. 에이전트는 파일 열람·검색·출력·복사·수정을 하지 않는다. 숨김/ignored 파일을 포함하는 전체 검색에서도 제외한다.
- 최초 설치 때만 `secrets.example/`의 예시를 복사해 비어 있는 설정을 생성할 수 있다. 기존 파일을 읽거나 덮어쓰지 않는다.
- 인증정보를 `cat`, `rg`, `source`, 환경변수 덤프, 디버그 추적(`set -x`, `sh -x`) 등으로 읽거나 출력하지 않는다.
- 실제 비밀번호·호스트·계정을 채팅으로 요청하지 않는다. 설정은 사용자가 직접 한다.
- `.secrets/` 경로는 CLI에 전달하며, 내용은 `psql`/libpq가 읽게 한다. 이 구분은 작업 지침이며 기술적 접근 차단이 아니다.
- 접속 문자열, 비밀번호 인수, `PGPASSWORD`로 로컬 설정을 우회하지 않는다.
- `.secrets/` 파일을 Git에 강제 추가하지 않는다. 예시에는 가짜 값만 사용한다.
- Claude Code의 Read/Edit 거부 규칙은 `.claude/settings.json`에 있다. 거부된 파일을 셸·Python 등 다른 경로로 읽으려 하지 않는다. 이 규칙은 모든 하위 프로세스의 읽기를 막는 샌드박스 차단과는 다르다.

## PostgreSQL 사용

저장소 루트 기준:

```sh
./imstargg-tools/bin/db live -c 'SELECT 1;'
./imstargg-tools/bin/db live -c 'SELECT * FROM information_schema.tables LIMIT 20;'
```

- 사용 가능한 서비스는 `live`(운영 DB) 하나다. 다른 서비스가 필요하면 사용자에게 묻고, 파일을 열어 이름을 찾지 않는다.
- 운영 DB이므로 인덱스를 타지 않는 대량 스캔·장시간 쿼리를 피한다. 큰 테이블은 조건과 LIMIT를 먼저 확인하고 필요하면 `EXPLAIN`으로 계획을 본다.
- 기본 작업은 조회다. 필요한 컬럼과 LIMIT를 사용하고 대량 출력·민감 데이터 조회를 피한다.
- 서비스 설정에 읽기 전용(`default_transaction_read_only`)·실행 시간 제한(`statement_timeout`) 기본값이 걸려 있을 수 있다. 쓰기 거부나 시간 초과가 나면 임의로 해제하지 않는다.
- DDL/DML은 사용자가 해당 변경을 요청한 경우에만 `BEGIN READ WRITE; ... COMMIT;`으로 수행한다. 읽기 전용 기본값은 세션 설정일 뿐 쓰기를 강제로 막지 않는다.
- 연결 실패 시 사용자에게 로컬 설정·네트워크·DB 권한 확인을 요청한다. 설정 파일을 대신 읽지 않는다.

## 에셋 저장

에셋 수집 스킬(`.claude/skills/asset-collect`)이 받아 둔 결과물 폴더의 이미지를 로컬 관리자 API(`core-admin`)로 등록한다. 저장소 루트에서 실행한다.

```sh
./imstargg-tools/bin/asset-store <결과물 폴더> --type PLAYER_ICON --dry-run
./imstargg-tools/bin/asset-store <결과물 폴더> --type BRAWLER_PRESTIGE_BADGE --dry-run
./imstargg-tools/bin/asset-store <결과물 폴더> --type PLAYER_ICON
```

- 결과물 폴더는 메인 체크아웃 루트의 `.assets/{날짜}-{slug}/` 다. 그 안의 `manifest.json` 을 읽는다.
- `--type` 은 꼭 적는다. 여러 번 줄 수 있다. 적은 유형의 항목만 올리고 나머지는 유형별 개수로 보고한다.
- 이미 등록된 id 는 건너뛴다. 그래서 다시 실행해도 안전하다.
- `BRAWLER_PRESTIGE_BADGE`는 `GET /brawler-prestige-badges`에서 등록된 `(brawlStarsId, badgeTier)`를 읽어 같은 조합만 건너뛴다. 미등록 조합은 원본 PNG를 `PUT /brawler-prestige-badges/{brawlStarsId}/{badgeTier}`로 보낸다. `--overwrite`를 명시하면 이 요청에 `?overwrite=true`를 붙인다.
- 배지 파일이 손상됐으면 dry-run에서도 `failed`에 표시된다. 목록을 조회한 뒤 다른 작업이 같은 배지를 먼저 등록해 PUT이 204를 반환하면 `skippedRegistered`에 집계한다. 등록·교체 성공 응답은 200이다.
- 한 항목이 실패해도 끝까지 간다. 결과는 JSON 으로 나온다(`summary`, `uploaded`, `skippedRegistered`, `skippedOtherTypes`, `failed`). `summary` 는 유형별 개수와 합계 바이트다(`uploaded`, `bytes`, `skippedRegistered`, `failed`). `--dry-run` 에서 `uploaded` 는 올릴 것이다. 종료 코드는 0 성공, 1 실패한 항목이 있음, 2 실행할 수 없음이다.
- 관리자의 응답이 등록 목록의 모양이 아니면 올리지 않고 종료 코드 2 로 멈춘다. 그 주소에 다른 서버가 떠 있지 않은지 본다.
- 관리자 주소의 기본값은 `http://localhost:8080` 이다. 다르면 `--admin` 으로 준다. 도구는 시작할 때 대상 주소를 표준 오류에 적는다.

지킬 것:

- **어디에 올라가는지 먼저 확인한다.** 올라가는 곳은 그 관리자가 띄워진 프로필의 스토리지와 DB 다. 운영 프로필로 띄운 관리자라면 운영에 쓴다. 어느 프로필인지 모르면 사용자에게 묻는다.
- **올리기 전에 `--dry-run` 결과를 사용자에게 보이고 확인받는다.** `summary` 의 올릴 개수, 합계 바이트, 건너뛰는 것, 실패와 `skippedOtherTypes` 를 보인다. 묶음은 항목이 많으니 목록 대신 `summary` 를 보인다. 확인 없이 `--dry-run` 을 빼지 않는다.
- **크기를 정하지 않은 유형은 적지 않는다.** 초상화·가젯·스타파워·하이퍼차지·기어·버피의 팬 키트 원본은 운영 중인 이미지보다 크다. 사용자가 그 유형을 올리라고 하기 전에는 `--type` 에 넣지 않는다. 플레이어 아이콘(`PLAYER_ICON`)과 클럽 배지(`CLUB_BADGE`)는 받은 그대로 올린다.
- **`--overwrite` 는 사용자가 덮어쓰라고 한 때만 쓴다.** 확장자가 달라지면 옛 파일이 지워지고, 사이트가 새 주소를 내려 주기까지 최대 5분 동안 그 이미지가 깨져 보일 수 있다. 확장자가 같으면 같은 주소의 파일이 바뀌므로, CDN 과 브라우저의 캐시가 끝날 때까지 옛 그림이 보일 수 있다.
- 올린 뒤에는 `GET <관리자>/images/unregistered?type=PLAYER_ICON`(또는 `CLUB_BADGE`)으로 남은 미등록 id 를 본다. 사이트에는 최대 5분 뒤에 보인다.
- 브롤러 프레스티지 배지의 남은 단계는 `GET <관리자>/brawler-prestige-badges/unregistered`의 `missing`에서 확인한다.
- 관리자를 띄우거나 내리는 일, 운영 프로필의 접속정보를 다루는 일은 사용자가 한다.
