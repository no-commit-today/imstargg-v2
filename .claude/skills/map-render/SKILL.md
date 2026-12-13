---
name: map-render
description: 브롤스타즈 맵 이미지를 게임 데이터의 배치·테마와 게임의 타일 그림으로 그려 WebP로 만든다. 서비스 맵 이미지 생성·갱신, 새 이벤트와 새 게임 버전의 맵, 추정해서 그린 요소의 검토와 승인, 게임 화면과의 대조, 운영 이미지 교체와 되돌리기에 사용한다.
---

# 브롤스타즈 맵 제작

## 1. 개요

이벤트 ID로 게임 데이터의 배치와 테마를 찾고, 게임의 타일 그림(`level.sc`)을 게임 미리보기와 같은 방식으로 합성해 무손실 WebP를 만든다. 배치·테마·그림은 모두 한 버전의 게임 데이터에서 온다. 데이터의 출처와 형식은 [sources.md](references/sources.md)에 있다.

- 한 칸은 20px이다. 격자 크기마다 여백이 정해져 있어 같은 크기의 맵은 이미지 크기와 경기장 위치가 같다. 21×33은 541×781이고 경기장은 왼쪽 위 (61, 63)에서 420×660이다. 값은 `references/output-format.json`에 있다.
- 경기장 밖과 여백은 투명하다. 섬 맵의 바다는 불투명하다. 경기장 밖에 걸친 그림자가 있어 이미지의 투명도는 경기장 윤곽이 아니다.
- 데이터에 없는 것(그림을 놓는 자리, 이어지는 타일의 모양, 그리는 순서)은 규칙으로 정했다. 규칙마다 근거의 등급이 있고 `references/rules.json`에 적혀 있다. 근거가 없는 규칙에 걸린 맵은 사용자가 승인하기 전에는 올리지 못한다.
- 게임 데이터에 아직 없는 이벤트는 그리지 않는다. 데이터가 나올 때까지 그림 없이 둔다.
- 게임 그림, 해독 결과, 게임 화면, 그린 이미지는 커밋하지 않는다. 메인 체크아웃의 `.assets/`에 두고, 커밋하는 것은 숫자·이름·규칙·승인뿐이다.

리포 루트에서 실행한다. 아래 명령은 이 변수들을 쓴다. 워크트리에서도 메인 체크아웃의 `.assets`를 가리킨다. 변수는 같은 셸에서만 남으므로, 명령마다 새 셸이면 앞에 다시 적는다.

```sh
S=.claude/skills/map-render/scripts
REFS=.claude/skills/map-render/references
ASSETS="$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/.assets"
RUNS="$ASSETS/map-render-runs"
```

## 2. 환경 점검

Python 3.14 이상, macOS의 `sips`, Node.js 22 이상, sharp가 있어야 한다. sharp는 `imstargg-admin-frontend/node_modules`의 것을 쓴다. 워크트리에 그 폴더가 없으면 메인 체크아웃의 것을 링크한다. 다른 도구는 받거나 실행하지 않는다.

```sh
(cd "$S" && python3 -B -c 'import environment; print(environment.check_environment())')
```

빠진 것이 있으면 한 번에 모두 알려 준다. `make_maps.py`도 시작할 때 같은 점검을 하고 버전을 매니페스트에 적는다. 빈 자리는 점검하지 않으니 사용자가 본다. 716개를 한 번 그린 폴더가 약 331MB다.

## 3. 데이터 받기

**게임 데이터.** 공개 리포의 커밋 하나를 고정해 받는다. 저장 자리는 `.assets/map-render-data/{버전}-{커밋 앞 7자}/`이고 명령이 그 경로를 출력한다. 화면 대조가 이 자리에서 찾으므로 `--out`으로 바꾸지 않는다. 있는 폴더에는 다시 받지 않는다.

```sh
python3 -B "$S/get_data.py" --version 70.648 --commit 437af4bf141583719a77f4fc83d8763154191484
DATA="$ASSETS/map-render-data/70.648-437af4b"
```

**등록된 이벤트 목록과 운영 이미지.** 운영 프로필(`prod`)로 띄운 `core-admin`에서 받는다. 관리자를 띄우는 일은 사용자가 한다. GET만 보낸다. 운영의 것인지는 `registered.json`의 `imageUrl`이 `https://cdn.imstargg.com/`으로 시작하는지로 본다.

```sh
# 받을 때마다 새 폴더로 정한다
REG="$ASSETS/2026-11-26-map-live"
python3 -B "$S/registered.py" --out "$REG" --data "$DATA"
INV="$REG/inventory.json"
```

- `inventory.json`은 `[{"id": 15000007, "modeId": 0, "mapName": "Hard Rock Mine"}, …]`이고, `registered.json`과 `event/map/{id}.webp`는 지금 운영 이미지다. 이름이 없는 이벤트는 목록에 없다.
- `--data`를 꼭 준다. 관리자 API는 모드를 이름으로만 알려 주는데 BRAWL HOCKEY, SAMURAI SMASH, SHADOW SMASH는 두 모드가 같은 이름을 쓴다. 게임 데이터가 있어야 어느 모드인지 정해진다.
- 모드를 정하지 못했거나 모드가 없는 이벤트는 `modeId`가 null이고 id를 알려 준다. null인 행이 하나라도 있으면 `make_maps.py`는 전체를 거절한다(`--id`로 다른 맵을 골라도 같다). 목록의 사본에서 그 행을 빼고 그린 뒤 사용자에게 알린다. 모드를 짐작해 채우지 않는다. 뺀 맵은 5절의 "뺀 맵"을 따른다.
- 받지 못한 이미지가 있으면 id를 알리고 종료 코드 2로 끝난다. 그 폴더로는 검토 페이지를 만들 수 없다. 다시 받는다.

## 4. 해독과 기대값

`level.sc`는 버전마다 한 번 해독한다. 결과는 `.assets/map-render-cache/level/{level.sc의 sha256}/`의 `library.json`, `atlas.ktx`, `atlas.png`, `report.json`이다. 명령은 그 폴더를 표준 오류로 출력한다.

```sh
# 멈추면 LEVEL 에 경로 대신 까닭이 들어간다
LEVEL="$(python3 -B "$S/decode_level.py" "$DATA/level.sc" 2>&1)"; echo "$LEVEL"
```

해독한 수, 라이브러리의 해시, 아틀라스의 화소 해시, 빈 이름 목록이 `references/decode-expected.json`과 다르면 멈추고 다른 값을 적는다. 같은 파일인데 다르면 해독기나 `sips`가 바뀐 것이다. 기대값을 고치지 말고 까닭을 찾는다. 캐시가 있어도 해독은 매번 다시 돌아 결과를 캐시와 견준다. 해독기를 고쳤으면 캐시를 지우지 않아도 다음 해독이 새 결과를 기대값과 견주고, 통과할 때만 캐시를 바꾼다. 기대값과 다른 해독은 캐시를 건드리지 않으므로, 그 보고서는 `--print-report`로 본다. `sips`는 텍스처가 바뀌었거나 `atlas.png`가 없거나 틀릴 때만 다시 돈다.

새 버전이면 기대값이 없어 멈춘다. 이때는 다음 순서로 한다.

1. `python3 -B "$S/decode_level.py" "$DATA/level.sc" --print-report`로 보고서를 본다.
2. 앞 버전의 값과 견준다. 빈 이름이 늘었으면 그 이름을 쓰는 테마가 있는지 본다. 모르는 형식이라고 멈추면 기대값으로 넘기지 말고 해독기를 고친다.
3. `decode-expected.json`에 `sha256`을 키로 `gameVersion`, `counts`, `emptyNames`, `atlas`, `librarySha256`을 더해 커밋한다. 앞 버전의 항목은 지우지 않는다. 화면 대조가 옛 버전의 데이터로도 그린다.
4. 다시 해독해 통과하는지 본다.

## 5. 그리기

```sh
python3 -B "$S/make_maps.py" --inventory "$INV" --data "$DATA" --out "$RUNS/2026-11-26-full"
```

| 선택 | 뜻 |
|---|---|
| `--id ID` | 그 이벤트만 그린다(여러 번 줄 수 있다). 목록에 있는 id여야 한다. 활성 이벤트 장면은 만들지 않는다 |
| `--previous MANIFEST` | 앞 실행과 견준다. 마지막으로 받아들인(달라진 맵을 사용자가 훑어본) **전체** 실행의 `manifest.json`을 준다. `--id` 실행을 주면 나머지 맵이 새 맵으로 시작해 바뀐 것을 놓친다 |
| `--diff-threshold N` | `--previous`와 꼭 함께 준다. 칸의 평균 차이가 이 값(0 이상 255 미만)을 넘으면 바뀐 맵이다 |
| `--rebase ID` | 이 맵의 지금 모습을 받아들여 앞 기준과 견주지 않는다(여러 번 줄 수 있다). 데이터의 `Map` 키가 바뀌어 막혔거나 전용 그림이 기본 그림으로 바뀐 맵에만, 사용자가 받아들인 뒤 쓴다. `--previous`가 있어야 하고 이번 실행의 id여야 한다 |
| `--skip-regression` | 게임 화면과 견주지 않는다. 이 실행의 맵은 올릴 수 없다 |

`--out`은 새 폴더다. 같은 내용이면 다시 돌려도 되지만, 다른 내용이 있으면 덮지 않고 멈춘다. 이번에 다시 그리는 맵의 앞 그림이 `--previous`의 실행 폴더에서 없어졌으면 실행 전체가 멈춘다. 물려받을 앞 그림이 없으면 그 맵만 `kept-image-missing`으로 막힌다. 그 폴더의 그림은 지우지 않는다.

종료 코드 0은 실데이터 검사가 통과했고, 화면 대조가 통과했거나 `--skip-regression`으로 건너뛰었다는 뜻이다. 맵이 모두 준비됐다는 뜻이 아니다. 1은 검사가 실패했거나(실행 폴더는 남는다) 입력이 잘못됐다는 뜻이다(폴더가 없다). 표준 출력 한 줄에 상태별 수가 나온다.

**실데이터 검사**는 넷을 본다. 장면의 이름이 모두 라이브러리에 있는지, 그림이 없어 막힌 맵(`missing-art`)이 없는지(앞 이미지를 물려받은 비활성 맵은 뺀다), 규칙 표의 이름이 모두 라이브러리에 있는지, 여백을 넘은 맵(`overflow-beyond-format`)이 없는지다. **하나라도 걸리면 그 실행의 맵은 하나도 올릴 수 없다.** 까닭은 `manifest.json`의 `checks.liveData.failures`에 있다. 원인을 고쳐 다시 그리거나, 그 맵을 뺀 목록으로 다시 그린다(빠진 맵은 사용자에게 알린다). 규칙 표의 이름이 없어졌으면 규칙을 고쳐야 풀린다.

**뺀 맵.** 목록에서 뺀 맵은 그 실행의 매니페스트에 없다. 그 실행을 다음 `--previous`로 쓰면 뺀 맵은 앞 기준과 앞 그림 없이 새 맵으로 시작해 `map-key-changed`·`fallback_regressed`가 걸리지 않는다. 다시 넣을 때는 빠지기 전의 실행을 `--previous`로 쓴다. `--id` 없이 그린 실행은 앞 매니페스트에 있고 이번 목록에 없는 id를 표준 오류에 적고 요약의 `missingFromInventory`에 남긴다.

| 상태 | 뜻 | 다음 |
|---|---|---|
| `ready` | 막는 원인이 없거나 모두 승인됨 | 업로드할 수 있다 |
| `review` | 승인되지 않은 막는 원인이 있음 | 6절 |
| `blocked` | 승인으로 풀 수 없음. 그림이 없다. 까닭은 항목의 `blocked` | 아래 |
| `waiting-data` | 등록됐지만 이 버전의 데이터에 없음 | 다음 버전을 기다린다 |

`blocked`의 까닭은 서비스와 데이터의 모드·맵 이름이 다름(`mode-mismatch`, `map-name-mismatch`), 모르는 모드(`unknown-mode`), 타일의 기능이 바뀜(`changed-tile`), 앞 기준과 `Map` 키가 다름(`map-key-changed`), 없는 그림(`missing-art`), 여백을 넘는 그림(`overflow-beyond-format`), 그리지 못하는 글상자(`text-field`), 깨진 입력(`input-error`), 렌더 오류(`render-error`. 형식에 없는 격자 크기도 여기에 든다), 물려받을 앞 이미지가 없음(`kept-image-missing`. `waiting-data`인 맵에도 붙는다)이다. 서비스 등록이 틀렸는지, 데이터가 바뀌었는지 먼저 가린다.

실행 폴더의 모양은 다음과 같다.

| 경로 | 내용 |
|---|---|
| `manifest.json` | 맵마다 상태·원인·이미지 정보, 원인 묶음, 두 검사의 결과, 데이터·규칙·승인의 해시 |
| `event/map/{id}.webp` | `ready` 이미지 |
| `review/event/map/{id}.webp` | `review` 이미지 |
| `kept/event/map/{id}.webp` | 데이터에 없는 맵과, 행·그림이 사라져 그릴 수 없는 비활성 맵의 앞 이미지(요약의 `kept`). `--previous`가 있을 때만 |
| `scenes/{id}.json` | 그린 이름·자리·순서와 걸린 원인 |
| `alternatives/{원인}/{id}.json` | 후보 대신 고를 수 있던 방법으로 만든 장면 |
| `baseline/{id}.json` | 앞 실행에서 받아들인 장면을 이어받은 것. `ready`인 맵이 다음 실행에서 견줄 장면은 `scenes/{id}.json`이고, 어느 쪽인지는 항목의 `baseline`에 있다 |
| `active-scenes/{id}.json` | 등록 여부와 상관없이 활성인 모든 이벤트의 장면(전체 실행에만) |
| `screen-scenes/{버전}/{id}.json` | 게임 화면이 있는 맵의 장면 |

**폴더 정리.** 전체 실행은 몇 분 걸리고 폴더 하나가 약 331MB다. 다음 실행이 `--previous`로 쓸 마지막 전체 실행은 남긴다(그 안의 그림과 장면을 읽는다). 다른 실행 폴더는 사용자에게 묻고 지운다. 올린 실행의 폴더를 지울 때도 `manifest.json`은 남긴다. 승인이 풀린 운영 이미지를 찾을 때 쓴다(8절).

**시험판.** 테마 하나의 요소를 한 장으로 보려면 시험판을 그린다. 지형 기호를 하나씩, 앞뒤로 겹쳐서, 3×3 덩어리로 놓은 21×33 판이다. 등록하지 않는다. 막힌 까닭이 있으면 적고 종료 코드 1로 끝난다(막힌 요소를 뺀 그림은 남는다). 섬 테마의 바다는 나오지 않는다.

```sh
python3 -B "$S/board.py" --data "$DATA" --level "$LEVEL" --theme Hub \
  --out "$RUNS/board-hub/scene.json" --webp "$RUNS/board-hub/board.webp"
```

### 아직 등록되지 않은 새 이벤트

1. 행을 만든다. `id`·`modeId`·영어 이름은 게임 데이터에서 온다. 한국어 이름은 같은 커밋의 `{버전}/localization/kr.csv`에서 그 이벤트의 `TID`(`locations.csv`의 `TID` 열)로 찾는다([sources.md](references/sources.md)). 이름을 번역해서 채우지 않는다.

   ```sh
   (cd "$S" && python3 -B -c 'import json, sys; from pathlib import Path; from layout import GameData; from scene import event_from_data; data = GameData(Path(sys.argv[1])); print(json.dumps([event_from_data(data, int(i)) for i in sys.argv[2:]], ensure_ascii=False, indent=1))' "$DATA" 15001394 15001383)
   ```

2. 등록 목록의 사본에 그 행들을 더한 `inventory.json`을 만들고 그린다. 처음 볼 때는 `--id`로 그 이벤트만 그려도 된다.
3. 6절대로 검토한다. 갤러리 맨 앞의 "등록 전 이벤트"에 나온다.
4. 사용자가 시키면 `core-admin`에 이벤트를 등록한다(관리자 화면의 이벤트 관리에서 해도 된다): `POST /events`, 본문 `{"brawlStarsId": …, "modeBrawlStarsId": …, "mapName": "영어 이름", "mapNames": {"KOREAN": "…", "ENGLISH": "…"}}`. 목록의 `modeId` 값을 요청의 `modeBrawlStarsId`에 넣는다. 먼저 `GET /event-modes`에 그 모드가 있는지 본다. 없는 모드의 id를 보내면 모드 없는 이벤트로 저장되므로, 모드부터 등록한다. 등록 직후 `GET /events`에서 해당 이벤트의 `modeBrawlStarsName`이 위 모드의 `brawlStarsName`과 일치하는지 확인한다. 이미 등록된 id는 다시 만들 수 없고 이름만 `PUT /events/{id}/messages`로 고친다.
5. 8절로 이미지를 올린다. 등록되지 않은 id는 업로드가 거절한다.

게임에 나온 이벤트만 등록하고 올린다.

## 6. 원인 검토와 승인

맵을 그릴 때 규칙이 이름이나 자리를 정한 칸이 있으면 그 규칙이 원인으로 걸린다. 고를 수 있는 그림이 모두 같은 울타리·변형은 걸리지 않는다. 막는지는 등급과, 맵의 내용에 따라 걸리는 원인(요소)인지 렌더러 전체의 규칙(전역)인지가 정한다.

| 등급 | 뜻 | 요소 원인 | 전역 원인 |
|---|---|---|---|
| 확인 | 그 세트·모드의 게임 화면으로 맞춤 | 막지 않음 | 막지 않음 |
| 추론 | 근거가 있지만 범위가 좁음 | 막지 않음 | 승인 필요 |
| 추론(화면 없음) | 화면 근거가 하나도 없음 | 승인 필요 | 승인 필요 |
| 모름 | 근거 없음. 규칙 표의 후보(승인 전까지 그리는 방법)로 그림 | 승인 필요 | 승인 필요 |

전역 원인은 렌더러 전체의 규칙이라 걸린 맵이 많고, 사소한 것(`minor`)은 적기만 하고 막지 않는다.

```sh
node "$S/review_sheets.cjs" --run "$RUNS/2026-11-26-full" --registered "$REG" \
  --out "$RUNS/2026-11-26-full-review" --library "$LEVEL/library.json" --atlas "$LEVEL/atlas.png"
```

| 선택 | 뜻 |
|---|---|
| `--changed-only` | `--previous`로 그린 실행에서 바뀐 맵과 앞 그림이 없는 맵만 보인다 |
| `--no-full` | 원본 이미지의 사본(`full/`)과 링크를 뺀다. 페이지가 작아진다 |
| `--screens FILE` | 화면 목록. 안 주면 `references/screens.json` |
| `--assets DIR` | 화면 파일이 있는 자리. 안 주면 메인 체크아웃의 `.assets` |

`--out`은 빈 폴더여야 한다. 나오는 것은 `index.html`(인터넷 없이 열린다), `img/`, `full/`, `approvals-draft.json`, `screenshot-requests.json`(다음에 찍으면 좋은 게임 화면), `summary.json`이다. 페이지 머리에 규칙이나 승인 파일이 실행 뒤에 바뀌었다고 나오면 다시 그린다. 여백 형식과 스킬 코드가 바뀐 것은 페이지에 나오지 않으니, 올리기 전에 8절의 `--dry-run`으로 본다.

1. 페이지를 먼저 직접 열어 본다. 화면 대조 절과, 타일 세트마다 맵 하나를 본다.
2. 사용자에게 페이지를 보인다. 순서는 전역 원인, 원인 묶음, 화면 대조, 갤러리, 막힌 맵, 촬영 요청이다. 카드는 후보 그림과 대안 그림을 나란히 보이고, "이것만"은 이 카드만 승인하면 풀리는 맵의 수다.
3. 사용자가 승인한 카드의 항목을 `approvals-draft.json`에서 `references/approvals.json`의 `approvals`로 옮긴다. `approvedOn`의 null을 승인한 날짜 `"YYYY-MM-DD"`로 바꾸고 다른 값은 고치지 않는다. 지문이 결정과 맞지 않으면 읽을 때 거절된다. 원인과 묶음이 같아도 결정이 다르면 다른 카드다(예: 금고의 그림 이름이 다른 두 카드). 기호를 그리지 않는(결정이 `"draw": "none"`인) 카드만 기호마다 항목이 있어 한 카드에 지문이 여럿이므로, 원인과 묶음이 같은 항목을 모두 옮긴다. 나머지 카드는 카드에 보이는 결정과 같은 항목 하나만 옮긴다.
4. 파일을 확인하고 커밋한다.

   ```sh
   (cd "$S" && python3 -B -c 'from approvals import load_approvals; print(len(load_approvals()[0]))')
   ```

5. 새 `--out`으로 다시 그린다(예: `$RUNS/2026-11-26-approved`). 검토한 실행을 `--previous`·`--diff-threshold`·`--rebase`와 함께 그렸으면 같은 값을 그대로 주고 `--out`만 바꾼다. 빠뜨리면 바뀐 `Map` 키와 `fallback_regressed`가 걸리지 않은 채 `ready`가 된다. 실행은 그릴 때 쓴 승인 파일·규칙 표·여백 형식의 해시와 스킬 코드의 git 트리를 적어 두고, 업로드는 그것들이 이 스킬이 있는 체크아웃의 HEAD와 같고 커밋하지 않은 고침이 없을 때만 된다. 그래서 스킬 폴더의 고침(승인 파일, 이 문서 포함)을 모두 커밋한 뒤에 그리고, 그린 뒤에 스킬 폴더에 무엇이든 커밋하면 다시 그린다.
6. 다시 그린 실행을 검토한 실행과 id별 `sha256`으로 견준다. 그림이 달라진 맵은 사용자가 본 그림이 아니므로 다시 보인 뒤 올린다.

   ```sh
   python3 -B - "$RUNS/2026-11-26-full/manifest.json" "$RUNS/2026-11-26-approved/manifest.json" <<'PY'
   import json, sys
   reviewed, approved = ({item["id"]: item for item in json.load(open(path))["items"]} for path in sys.argv[1:3])
   for id, item in sorted(approved.items()):
       before = reviewed.get(id)
       if item["status"] == "ready" and (before is None or before.get("sha256") != item.get("sha256")):
           print(id, before and before["status"], item["status"])
   PY
   ```

승인 키는 원인, 묶음(세트·모드·변 등), 지문(고른 이름·자리 같은 결정 값의 해시)이다. 버전이 바뀌어도 지문이 같으면 승인이 이어진다. 원인에 걸린 결정(이름·자리·그리는 방법)이 바뀔 때만 지문이 바뀌어 승인이 풀린다. 합성 코드만 바뀌면 승인은 그대로이므로 다시 그려 달라진 맵을 보인다. 처음 보는 묶음 값은 승인되지 않은 것으로 시작한다. 묶음의 단위는 `rules.json`의 `unit`이다. 단위가 세트·모드인 원인은 새 세트나 새 모드를 다시 검토하지만, 변·요소·기호·전체인 원인(예: 물의 왼쪽 변, 로프, 회복 발판)은 한 번 승인하면 새 세트에도 이어진다. 새 버전에서는 이런 원인이 걸린 새 세트의 맵을 갤러리에서 따로 본다. 사용자가 후보를 받아들이지 않으면 규칙(`scene.py`, `rules.json`)을 고친다.

## 7. 게임 화면이 왔을 때

사용자가 준 화면만 쓴다. 어떤 화면이 도움이 되는지는 검토 페이지의 촬영 요청에 있다. 옛 버전의 데이터와 화면은 지우지 않는다. 다시 얻을 수 없고 화면 대조가 계속 쓴다. 리포 밖에도 백업한다([sources.md](references/sources.md)의 보관 원칙).

**1단계. 화면 정보를 적는다.** 파일을 `.assets/` 아래에 두고 `references/screens.json`에 항목을 더한다. 번호는 겹치지 않게 준다.

```json
{"screen": 28, "file": "2026-12-01-screens/28.png", "sha256": "…", "capturedOn": "2026-12-01",
 "gameVersion": "71.1", "resolution": [2556, 1179], "lossless": true,
 "data": {"version": "71.1", "commit": "40자리 커밋"}, "event": 15000000,
 "calib": {"ox": 591.6, "oy": 268.2, "px": 23.2, "py": 23.2}, "baseline": null}
```

`file`은 `.assets` 기준 경로, `gameVersion`은 설정 화면의 버전이다. 무손실 PNG가 아니면 `lossless`를 false로 적고 보조로만 본다. `calib`는 (0, 0) 칸의 왼쪽 위 화소와 한 칸의 화소 수다. `event`와 `calib`는 2단계에서 채운다. 그 게임 버전의 공개 데이터가 아직 없으면 `data`·`event`·`calib`를 null로 두고 3단계처럼 보류한다. 손실 화면에는 기준값을 적지 않는다(적으면 무손실 화면과 똑같이 업로드 조건이 된다). 화면 목록은 `test_make_maps.py`가 고정하므로 항목을 더할 때 함께 고친다.

**2단계. 이벤트를 맞춘다.** 맵 이름만으로는 이름과 테마가 같은 다른 행을 가를 수 없다. `DATA`와 `LEVEL`은 화면의 게임 버전의 것이다. 먼저 화면의 맵 이름으로 후보 이벤트 하나를 골라 그 장면을 만들고(`--id`), `match`로 다른 격자가 더 맞지 않는지 본다.

```sh
mkdir -p "$RUNS/screen-28"
python3 -B "$S/scene.py" scene --data "$DATA" --library "$LEVEL/library.json" --id 15000000 --out "$RUNS/screen-28/15000000.json"
node "$S/screens.cjs" calibrate --screen 2026-12-01-screens/28.png --scene "$RUNS/screen-28/15000000.json" --library "$LEVEL/library.json" > "$RUNS/screen-28/calib.json"
python3 -B "$S/layout.py" grids --data "$DATA" --out "$RUNS/screen-28/grids.json"
node "$S/screens.cjs" match --screen 2026-12-01-screens/28.png --grids "$RUNS/screen-28/grids.json" \
  --calib "$RUNS/screen-28/calib.json" --w 21 --h 33 --bg 68,70,154
```

- `calibrate`는 점수가 무손실 1, 손실(`--lossy`) 5를 넘으면 값을 출력하고도 종료 코드 1로 끝난다. 그 값은 쓰지 않는다. 섬 맵과 손실 화면은 스스로 맞지 않을 수 있다. 같은 해상도·같은 격자 크기의 화면이 `screens.json`에 있으면 스스로 맞더라도 그 `calib`를 쓴다(화면 15는 자기 값이라 빼고 본다).
- `--calib`에는 파일이나 JSON 글자를 준다. `screens.json`에 옮길 때는 `ox`·`oy`·`px`·`py`만 넣고 `score`는 뺀다. `--bg`는 밝은 바닥색 r,g,b다. 후보 장면의 `palette[0].bg`를 주고, 후보가 틀렸을 수 있으면 화면의 빈 바닥 칸에서 밝은 쪽 색을 읽는다. `--tol`은 허용 차이(기본 3)다.
- `match`는 크기가 같은 모든 격자를 견줘 점수가 낮은 8개를 낸다. 1위가 유일하고 2위와의 차이(`gap`)가 큰지 본다. 맞은 화면도 점수가 0이 아닐 수 있다. 동점이면 바닥색이 같은 이벤트(`sameFloor`)가 앞에 온다. 격자가 같고 모드가 다른 행은 4단계의 대조로 가른다. 가른 행, 같은 `TID`·모드의 다른 행(`locations.csv`에서 찾는다), 끝내 가르지 못한 행과 각각의 비활성(`disabled`) 여부는 늘 커밋 메시지에 적는다. 다음 화면을 맞출 때 쓴다.

**3단계. 같은 버전으로 그린다.** 화면의 게임 버전과 같은 버전의 데이터로만 견준다. 업데이트 뒤의 화면을 옛 데이터와 견주면 테마 차이를 규칙 오류로 잘못 본다. 데이터가 없거나 기준값이 없는 화면은 실패가 아니라 보류(`held`)로 남고, 화면 파일이나 데이터 폴더가 없어지면 실패다. 한 버전의 화면들은 같은 커밋을 쓴다.

**4단계. 대조한다.** `--scenes`는 `{이벤트 id}.json`이 있는 폴더다. `make_maps.py`가 만든 `screen-scenes/{버전}`을 써도 된다.

```sh
node "$S/screens.cjs" regress --screens "$REFS/screens.json" --scenes "$RUNS/screen-28" \
  --library "$LEVEL/library.json" --atlas "$LEVEL/atlas.png" --version 71.1 --only 28 > "$RUNS/screen-28/candidate.json"
```

- 합격 기준은 셋이다. 맵 평균이 기준값보다 0.05 넘게, 목표물 칸이 2 넘게, 어느 칸이든 0.5 넘게 나빠지면 실패다. 목표물 칸이 생기거나 사라져도 실패다. 종료 코드는 통과 0, 실패 1, 잘못된 사용 2다.
- 기준값이 없는 새 화면은 잰 값만 나오고 그 화면의 `passed`는 null이다. 견준 화면이 하나도 없어 종료 코드는 1이다.
- 재는 것은 경기장 칸뿐이다. 경기장 밖으로 넘친 그림은 이 대조로 가를 수 없다.
- 걸린 원인을 가르려면 대안으로 한 번 더 돌린다. 장면형 대안은 `scene.py scene --alternative 원인`으로 다른 폴더(먼저 만든다. `scene.py`는 폴더를 만들지 않는다)에 같은 파일 이름의 장면을 만들어 `--scenes`로 주고, 렌더형 대안(`blend8`, `clip_right`, `clip_bottom`, `ct_clamp`)은 `regress --alternative 원인`을 준다. 어느 쪽인지는 `rules.json`의 `alternative`에 있다.
- 결과를 각각 `candidate.json`과 `alternative.json`으로 두고(위 명령의 `--scenes`나 `--alternative`만 바꿔 `> "$RUNS/screen-28/alternative.json"`), 두 결과의 `cells`를 **걸린 칸끼리만** 견준다. 대안 장면은 걸리지 않은 칸도 대안으로 그린다. 렌더형 원인의 칸은 장면이 아니라 매니페스트 항목의 `hits`에 있다. 칸이 없는 원인(`order_same_row`, `order_obj_tile`)은 아래 조각이 아무것도 내지 않으니 모든 칸을 견준다.

```sh
python3 -B - "$RUNS/screen-28/15000000.json" "$RUNS/screen-28/candidate.json" "$RUNS/screen-28/alternative.json" 28 water_edge_lr <<'PY'
import json, sys
scene, candidate, alternative = (json.load(open(path)) for path in sys.argv[1:4])
for hit in scene["hits"]:
    if hit["cause"] == sys.argv[5]:
        for x, y in hit["cells"]:
            print(x, y, *(reply["screens"][sys.argv[4]]["cells"][y][x] for reply in (candidate, alternative)))
PY
```

**5단계. 규칙 표를 고친다.** 화면이 고른 쪽으로 `rules.json`의 등급을 올리고 근거에 화면 번호를 적는다. 후보와 달랐으면 규칙을 고친다. 그러면 그 원인의 승인이 풀리므로 걸린 맵을 다시 그려 검토한다. 등급은 `test_rules.py`가 고정하므로 함께 고친다. 규칙을 고쳤으면 2단계의 `scene.py scene`으로 장면을 **다시 만들고** 4단계를 다시 돌린다(`regress`는 폴더의 장면을 읽기만 한다. 옛 장면이나 대안 장면의 폴더로 기준값을 적으면 틀린 값이 조용히 남는다). 마지막에 기준값을 적는다. `screens.json`과 `screens-cells.json`이 함께 바뀌고, 잴 수 없는 화면이 있으면 쓰지 않는다. 기존 화면의 기준값은 까닭을 안 뒤에만 다시 적는다. `rules.json`, `screens.json`, `screens-cells.json`과 테스트를 함께 커밋한다.

```sh
node "$S/screens.cjs" regress --screens "$REFS/screens.json" --scenes "$RUNS/screen-28" \
  --library "$LEVEL/library.json" --atlas "$LEVEL/atlas.png" --version 71.1 --only 28 --write-baseline
```

## 8. 업로드와 되돌리기

운영 이미지를 바꾸는 일이다. **사용자가 승인한 id만, 사용자가 시킬 때만** 올린다. 처음 올리기 전에 게임 그림을 쓰는 것이 팬 콘텐츠 정책에 맞는지 사용자가 판단했는지 확인한다([sources.md](references/sources.md)). `core-admin`은 운영 프로필(`prod`)로 떠 있어야 한다. 사본의 이미지 주소가 `https://cdn.imstargg.com/`이 아니면 아무것도 보내지 않는다.

1. 승인한 id를 한 줄에 하나씩 `$RUNS/ids.txt`에 적는다. 갤러리에서 사용자가 뺀 맵은 넣지 않는다. 준비된 id는 다음으로 본다.

   ```sh
   python3 -B -c 'import json, sys; print(*[item["id"] for item in json.load(open(sys.argv[1]))["items"] if item["status"] == "ready"], sep="\n")' "$RUNS/2026-11-26-approved/manifest.json"
   ```

2. 계획을 확인한다. 네트워크를 쓰지 않으므로 등록 여부는 보지 않는다.

   ```sh
   python3 -B "$S/upload_maps.py" upload --manifest "$RUNS/2026-11-26-approved/manifest.json" --approved "$RUNS/ids.txt" --dry-run
   ```

3. 사용자가 시키면 `--dry-run`을 빼고 올린다. 주소는 `--admin`(기본 `http://localhost:8080`)이다. 먼저 운영 이미지 전체의 사본을 `.assets/map-upload/{날짜-시각}/`에 받고, 맵마다 올린 뒤 CDN에서 다시 받아 확인한다.

   이미지 주소는 늘 `event/map/{id}.webp`이고 CloudFront는 쿼리를 캐시 키에 넣지 않는다. 그래서 캐시가 앞 그림을 들고 있으면 올린 뒤에도 앞 그림이 나와 확인이 실패하고, 맵마다 세 번 다시 받느라 오래 걸린다. 사용자가 CDN 확인 없이 올리라고 하면 `--no-cdn-check`를 준다. 관리자의 응답을 결과로 적는다.

**전부 거절하는 경우.** 하나라도 걸리면 종료 코드 2로 끝난다. 사본을 받는 사이에 스킬이 커밋되면 첫 전송 직전에 다시 견줘 아무것도 보내지 않는다. 승인 목록·맵·실행의 까닭은 한 번에 모두 적고, 파일·사본·이벤트는 처음 걸린 종류에서 멈춘다.

| 무엇 | 거절하는 경우 |
|---|---|
| 승인 목록 | 비었음, 숫자가 아닌 줄, 같은 id가 두 번 |
| 맵 | 매니페스트에 없거나 두 번 있음, `ready`가 아님, 이미지가 없거나 자리가 다름, `blocked`·`blockingHits`가 비어 있지 않음 |
| 실행 | 승인 파일·규칙 표·여백 형식이 커밋된 것과 다름, 스킬 코드가 HEAD와 다르거나 커밋하지 않은 고침이 있음, 실데이터 검사나 화면 대조가 통과하지 않았거나 건너뜀, 게임 버전이 없음 |
| 파일 | 없음, 매니페스트의 sha256과 다름, 심볼릭 링크 |
| 사본 | 빈 자리가 1GB보다 적음, 이미지를 하나라도 받지 못함, 운영의 것이 아님, 받는 동안 승인 파일·규칙 표·여백 형식·스킬 코드가 바뀜 |
| 이벤트 | 등록되지 않았거나 서비스에 맵 이름이 없음 |

**기록.** `.assets/map-upload/log.jsonl`에 맵마다 시작 줄과 결과 줄을 쓴다(건너뛴 맵은 결과 줄만. 필드는 `action`, `id`, `sha256`, `run`, `gameVersion`, `approvalsCommit`, `snapshot`, `at`, `result`). 지우거나 고치지 않는다. 되돌리기가 이 기록을 읽는다.

| `result`의 앞부분 | 뜻 | 다음 |
|---|---|---|
| `started` 뿐 | 실행이 끊겼다. 올라갔는지 모른다 | 같은 목록으로 다시 올린다. 이미 올라갔으면 건너뛴다 |
| `ok` | 올리고 CDN에서 확인했다 | 없음 |
| `ok: CDN not checked` | 관리자가 성공으로 답했다. CDN은 보지 않았다(`--no-cdn-check`) | 없음 |
| `skipped: already in production` | 운영에 이미 그 그림이 있어 보내지 않았다 | 없음 |
| `failed: not sent` | 보내지 않았다 | 까닭을 고치고 그 id만 다시 올린다 |
| `failed: sent, CDN has new image` | 응답은 실패인데 운영에 새 그림이 있다 | 다시 돌리면 건너뛴다 |
| `failed: sent, CDN has old image` | 보냈지만 운영은 아직 앞 그림이다. 캐시가 늦은 것일 수 있다 | 잠시 뒤 다시 올린다 |
| `failed: sent, CDN unknown` | 보냈고 운영의 그림을 확인하지 못했다 | CDN을 확인하고 다시 올린다 |

하나가 실패해도 나머지를 계속하고, 끝에 실패한 id를 적고 종료 코드 2로 끝난다. 기록을 쓰지 못하거나 Ctrl-C로 멈추면 거기서 끝난다.

**되돌리기.** 사본에 있는 그림을 다시 올린다. 되돌릴 id만 새 파일에 적는다. 업로드의 승인 목록 파일을 주면 그 목록이 모두 되돌아간다. `--dry-run`은 네트워크 없이 기록과 사본만으로 보낼 그림과 거절 까닭을 보이고 끝난다.

```sh
grep '"id": 15000007,' "$ASSETS/map-upload/log.jsonl"
printf '15000007\n' > "$RUNS/rollback-ids.txt"
python3 -B "$S/upload_maps.py" rollback --snapshot "$ASSETS/map-upload/20261126-193000" --ids "$RUNS/rollback-ids.txt" --dry-run
```

사용자가 시키면 `--dry-run`을 빼고 되돌린다.

- `--snapshot`에는 없애려는 그림(`sha256`)이 **처음** 나오는 `upload` 줄의 `snapshot`을 준다. 다시 올린 실행의 사본에는 새 그림이 이미 들어 있을 수 있다.
- id마다 거절하는 경우: "이전 이미지 없음"(그때 그림이 없던 이벤트이거나 사본에 없는 이벤트), 사본이 그 그림을 받지 못함, "사본 파일 없음"·"사본 파일이 기록과 다름"(사본의 그림 파일이 없거나 기록과 다름), "사본이 새 그림과 같음"(마지막에 올린 것과 같음), "이미 그 그림"(이미 되돌렸음). `--dry-run`도 같은 거절을 본다. 나머지 id는 계속하고 종료 코드는 2다. 빈 목록, 같은 id가 두 번, 운영의 것이 아닌 사본이면 아무것도 보내지 않는다.
- 사본이 운영의 것인지는 보지만 `--admin`이 운영인지는 보지 않는다. 3절처럼 `registered.py`로 받아 `imageUrl`을 먼저 확인한다.
- 되돌리기는 지금 운영 이미지를 받아 두지 않는다. 그사이 관리자 화면에서 바꾼 그림이 있으면 덮는다.
- 되돌린 id는 업로드의 승인 목록(`ids.txt`)에서 뺀다. 빼지 않으면 다시 올릴 때 같은 그림이 다시 올라간다.
- 그림이 없던 이벤트(새 이벤트)의 첫 그림은 되돌릴 수 없다. 관리자 API에 이미지를 지우는 기능이 없다. 원본 크기로 확인한 뒤 올린다.

**승인이 풀린 운영 이미지.** 규칙을 고쳐 승인이 풀렸거나 그림이 바뀐 맵의 앞 그림은 운영에 그대로 남는다. 기록에서 마지막으로 운영에 있다고 확인된(`ok`, `skipped`, `failed: sent, CDN has new image`) 그림 가운데 새 실행에서 `ready`가 아니거나 `sha256`이 다른 것을 찾아 사용자에게 알리고, 되돌리거나 새 그림을 올릴지 묻는다. 되돌리기로 떠난 id는 빠진다.

```sh
python3 -B - "$ASSETS/map-upload/log.jsonl" "$RUNS/2026-12-01-approved/manifest.json" <<'PY'
import json, sys
last = {}
for number, line in enumerate(open(sys.argv[1]), 1):
    try:
        row = json.loads(line)
    except ValueError:
        print(f"log line {number} is cut off; skipped", file=sys.stderr)
        continue
    result = row.get("result") or ""
    if row["action"] == "upload" and result.startswith(("ok", "skipped", "failed: sent, CDN has new image")):
        last[row["id"]] = row["sha256"]
    elif row["action"] == "rollback" and result.startswith("ok"):
        last.pop(row["id"], None)
items = {item["id"]: item for item in json.load(open(sys.argv[2]))["items"]}
for id, sha in sorted(last.items()):
    item = items.get(id)
    if item is None or item["status"] != "ready" or item.get("sha256") != sha:
        print(id, item and item["status"])
PY
```

**사본 정리.** 사본 하나가 716장에 약 53MB다. 사본을 받은 뒤 거절되거나 실패한 실행도 사본을 남긴다. 지우는 도구는 없다. `log.jsonl`의 `snapshot`에 나오지 않는 폴더는 보낸 것이 없는 실행의 사본이라 되돌리는 데 쓰지 않는다. 기록에 나오는 사본은 사용자가 그때로 되돌릴 일이 없다고 정한 것만 지운다. 지우기 전에 사용자에게 묻는다.

## 9. 게임 데이터가 바뀌었을 때

1. 새 커밋을 받고 해독한다(3·4절). 앞 버전의 데이터 폴더는 남긴다.
2. 등록 목록을 새 데이터로 다시 받는다(`registered.py --data`).
3. 전체를 다시 그린다. 기대값이나 규칙을 고쳤으면 먼저 커밋한다. CSV에서 장면이 읽는 열이 빠지면 열 이름을 알리고 실행 전체가 멈춘다. 그 열을 읽는 규칙을 고친다. 아틀라스가 다시 배치되면 같은 그림도 값이 조금 달라지므로 어느 맵이 달라졌는지는 그려 봐야 안다. 문턱은 `--diff-threshold 0`으로 먼저 그려 매니페스트의 `change.maxCellDiff` 분포를 보고 정한 뒤 새 폴더에 다시 그린다.

   ```sh
   python3 -B "$S/make_maps.py" --inventory "$INV" --data "$DATA" --out "$RUNS/2026-12-01-full" \
     --previous "$RUNS/2026-11-26-approved/manifest.json" --diff-threshold 0
   ```

4. 막히거나 검토로 바뀐 맵을 본다. 바뀐 `Map` 키(`map-key-changed`)와 전용 그림이 기본 그림으로 바뀐 칸(`fallback_regressed`)은 사용자가 받아들이면 `--rebase`로 다시 그린다. 새 기호, 새 모드, 새 합성 방식은 막히거나 모름 원인으로 나온다. 조용히 넘기지 않는다.
5. 여백을 넘는 그림(`overflow-beyond-format`)이나 형식에 없는 격자 크기가 나오면 멈춘다. 여백을 넘는 그림과 없는 그림(`missing-art`)은 5절의 실데이터 검사에 걸려 그 실행을 하나도 올릴 수 없다. 여백을 바꾸면 그 크기의 맵을 모두 다시 올려야 하므로 따로 승인받는다. 새 값은 다른 파일에 만들어 견준다. 바꿀 때는 `--version`에 지금 커밋된 번호보다 큰 번호를 준다(아래 예시의 2는 지금이 1일 때다). `--version`을 주지 않으면 `--out` 파일의 번호를 그대로 쓰고(파일이 없으면 1), 파일보다 낮은 번호는 크기가 같아도 거절한다. 크기가 다른 형식은 더 큰 번호로만 덮어쓴다. 형식 테스트도 함께 본다.

   ```sh
   python3 -B "$S/scene.py" placeables --data "$DATA" --library "$LEVEL/library.json" --out "$RUNS/placeables.json"
   node "$S/output_format.cjs" --library "$LEVEL/library.json" --placeables "$RUNS/placeables.json" --out "$RUNS/output-format.json" --version 2
   ```

6. `--changed-only`로 검토 페이지를 만들고, 새로 막힌 원인을 승인받고(6절), 사용자가 고른 맵만 올린다(8절).
7. 이 실행을 받아들였으면 다음 `--previous`로 쓴다. 고친 규칙·기대값·형식은 커밋한 뒤 다시 그려야 올릴 수 있다(6절 5단계). 막힌 맵이 남은 실행을 `--previous`로 쓰면 그 맵의 기준 장면은 이어지지만 앞 그림은 이어지지 않는다. 그 맵의 행·세트가 다음 버전에서 사라지면 물려줄 그림이 없으므로, 막히기 전의 실행을 `--previous`로 쓴다.

비활성 맵의 행·격자·세트가 사라지면 다시 그리지 않고 앞 이미지를 `kept/`에 남긴다. 활성 맵이면 막힌다.

## 10. 테스트

리포 루트에서 둘 다 돌린다. 규칙이나 합성을 고쳤으면 `make_maps.py`를 `--id` 몇 개로 돌려 화면 대조도 통과하는지 본다.

```sh
node --test .claude/skills/map-render/tests/*.test.cjs
(cd .claude/skills/map-render/scripts && python3 -B -m unittest)
```

`test_live_data.py`는 70.648 데이터가 있어야 통과한다. 없으면 건너뛰지 않고 받을 경로를 알리며 실패한다.
