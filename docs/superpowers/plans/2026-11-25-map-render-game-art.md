# 맵 이미지를 게임 그림으로 그리기 (map-render 개편) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** map-render 스킬이 한 버전의 게임 데이터(CSV·`level.sc`)만으로 맵마다 게임 미리보기와 같은 합성을 해 칸당 20px 무손실 WebP를 만들고, 근거가 없는 요소는 원인별 승인을 거친 맵만 올리게 한다.

**Architecture:** Python이 데이터를 받고(`get_data.py`), `level.sc`를 라이브러리 JSON과 아틀라스 PNG로 해독해 캐시하고(`sc2.py`, `decode_level.py`), 이벤트마다 장면을 만든다(`layout.py`, `scene.py`). 장면에는 그릴 이름·행렬·순서·바닥과 원인이 들어간다. Node가 장면을 곱해진 알파 캔버스에 합성해 WebP와 렌더 사실을 낸다(`compose.cjs`, `render.cjs`). `make_maps.py`가 둘을 묶어 승인 상태·실데이터 검사·화면 회귀를 매니페스트에 적는다. `review_sheets.cjs`가 원인별 검토 페이지를 만들고, `upload_maps.py`가 승인된 맵만 올린다.

**Tech Stack:** Python 3.14 표준 라이브러리(`unittest`, `compression.zstd`), macOS `sips`, Node.js(`node:test`), sharp 0.34.5(`imstargg-admin-frontend/node_modules`, `scripts/sharp.cjs`로 부름).

**Spec:** `docs/superpowers/specs/2026-11-25-map-render-game-art-design.md`

## Global Constraints

- 스킬 폴더는 `.claude/skills/map-render/`다. 이 계획의 `scripts/`, `tests/`, `references/`는 그 폴더 기준이다. 작업 자리는 워크트리 `/Users/choyoungrae/Projects/imstargg-v2/.claude/worktrees/map-render-theme`의 브랜치 `feature/map-render-base-theme`다.
- 출처는 `tailsjs/brawl-stars-assets` 커밋 `437af4bf141583719a77f4fc83d8763154191484`, 버전 폴더 `70.648`이다. 받는 파일은 다음과 같다.
  - `csv_logic/`의 `locations`·`maps`·`location_themes`·`tiles`·`game_mode_variations`·`map_spawn_points`(.csv)
  - `sc/level.sc`, `fingerprint.json`
  - `localization/texts.csv`, `localization/texts_patch.csv`: 서비스 맵 이름을 대조하는 데 쓴다. 6개 표에는 TID만 있기 때문이다(내 판단).
- 도구는 Python 3.14 이상 표준 라이브러리, macOS `sips`, Node와 sharp만 쓴다. 다른 외부 도구는 받거나 실행하지 않는다. 받은 데이터는 경로로만 넘긴다. 데이터 폴더를 현재 폴더로 두고 인터프리터를 실행하지 않는다.
- 게임 그림, 해독한 라이브러리, 아틀라스, 게임 화면, 렌더 결과는 리포에 커밋하지 않는다. 캐시와 산출물은 메인 체크아웃 `/Users/choyoungrae/Projects/imstargg-v2/.assets/` 아래에 둔다. 워크트리에서는 `environment.assets_root()`로 그 자리를 찾는다. 커밋하는 것은 숫자·이름·규칙뿐이다(해독 수, 화소 해시, 기준값, 규칙 표, 승인).
- 1칸 = 20단위 = 20px이다. 출력은 곧은 알파 RGBA8의 무손실 WebP다. 경기장 밖(J)과 여백은 투명하고, ob 바다 `[31, 151, 223]`은 불투명하다.
- 바닥의 밝은 칸은 `MapPreviewBGColor`다. x+y가 짝수인 칸은 `round(BG×242/255)`다.
- 합성 식. 텍셀 T는 곱해진 RGBA(0..255)다.
  - `a = T.a/255·mul.a`, `src = (T.rgb·mul.rgb + add.rgb·T.a/255)·mul.a`
  - 섞기 0: `C = src + C(1−a)`, `A = a + A(1−a)`
  - 섞기 3: `C = src(1−A) + C(1−a) + src·C/255`, `A = a + A(1−a)`
  - 섞기 8: `C = C + src`, `A = min(1, A+a)`
  - 프래그먼트를 255×a로 자르지 않는다. 매 연산 뒤 캔버스 색만 0..255로 자른다.
- 등급은 네 가지다. JSON 값과 업로드 영향은 다음과 같다.
  - `confirmed`(확인)·`inferred`(추론): 막지 않는다.
  - `inferred-no-screen`(추론(화면 없음))·`unknown`(모름): 요소 층에서 승인 전까지 막는다.
  - 층 `global`은 등급과 상관없이 승인 전까지 막는다. 층 `minor`는 막지 않는다.
- 매니페스트 상태는 `ready`·`review`·`blocked`·`waiting-data` 네 가지다.
- 운영 업로드는 사용자가 승인한 id만, 사용자가 시킬 때만 한다. 이 계획의 어느 태스크도 업로드를 실행하지 않는다.
- 코드의 주석과 오류 문구는 지금 스킬처럼 영어로 쓴다. `SKILL.md`, 검토 페이지, 규칙 표의 설명 문장은 한국어로 쓴다.
- 테스트는 리포 루트에서 돌린다: `node --test .claude/skills/map-render/tests/*.test.cjs`와 `(cd .claude/skills/map-render/scripts && python3 -B -m unittest)`.
- 커밋 메시지는 지금 이력처럼 `feat(skills): …`·`fix(skills): …`·`test(skills): …`·`docs(skills): …` 꼴의 한국어 제목에 본문을 붙이고, 끝에 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`를 쓴다.
- 커밋 시각: 평일 09:00~18:00(KST)에 커밋하면 `GIT_AUTHOR_DATE`와 `GIT_COMMITTER_DATE`를 같은 값으로 준다. 그 값은 같은 날 08:00 이전이고, 앞 커밋보다 늦고, 지금보다 이르다.
- 푸시·PR·머지는 하지 않는다.
- 구현 서브에이전트는 `.md` 파일을 쓸 수 없다. Task 15의 `SKILL.md`와 `references/sources.md`는 본문을 응답으로 돌려주고, 컨트롤러가 쓰고 커밋한다.
- 근거 파일(아래 표)은 출발점이지 요구사항이 아니다. 이 계획이나 설계와 근거가 어긋나거나, 계획에 적은 값이 실데이터와 다르면 고치지 않는다. 멈추고 잰 값을 보고한다.
- 명령에 쓰는 실데이터 경로(Task 2·4가 만든 뒤):
  - `DATA=/Users/choyoungrae/Projects/imstargg-v2/.assets/map-render-data/70.648-437af4b`
  - `LEVEL=/Users/choyoungrae/Projects/imstargg-v2/.assets/map-render-cache/level/2204078833ee9f1fb80e0f4dfb846824d4ce8bafe716620bbc4444cb487ea2da`
  - `RUNS=/Users/choyoungrae/Projects/imstargg-v2/.assets/map-render-runs`
  - `INV=/Users/choyoungrae/Projects/imstargg-v2/.assets/2026-11-24-map-audit/inventory-716.json`
  - 셸은 zsh다. 경로 하나를 변수에 담는 것은 괜찮지만, 명령과 인자를 변수 하나에 담지 않는다.
- `make_maps.py`의 `--out`은 이미 있는 폴더에 다른 내용을 덮어쓰지 않는다. 다시 돌릴 때는 새 이름을 준다.

### 근거 파일 (메인 체크아웃 `.assets/` 아래, 커밋하지 않음)

| 이름 | 경로 | 쓰는 태스크 |
|---|---|---|
| 시제품 해독기 | `2026-11-25-game-data-followup/core/tools/core/sc2lib.py` | 3 |
| 시제품 장면 | `2026-11-25-game-data-followup/core/tools/core/scene.py` | 8, 9 |
| 시제품 합성과 그 경계 | `2026-11-25-game-data-followup/core/tools/core/core.cjs`, `core/core-api.txt` | 7 |
| 원인 판정기(원인별 조건) | `2026-11-25-game-data-followup/buckets/tools/classify.py` | 8, 9 |
| 규칙 표 원본 | `2026-11-25-game-data-followup/buckets/rules.json` | 5 |
| 회귀 도구, 보정, 시제품 수치 | `2026-11-25-game-data-followup/core/tools/regress.cjs`, `core/data/calibration.json`, `core/data/summary-table.txt` | 12 |
| 화면 맞춤 도구 | `2026-11-25-game-data-followup/anomaly/tools/scan_all.py`, `classify.cjs` | 12 |
| 무손실 게임 화면 | `2026-11-24-map-audit/screens2/15.png` ~ `27.png` | 12 |
| 손실 게임 화면 5(농구) | `2026-11-24-map-audit/screens/5.webp` | 9 |
| 등록 맵 목록 | `2026-11-24-map-audit/inventory-716.json` | 4, 11, 16 |
| 운영 이미지 사본 | `2026-11-24-map-live/`(`registered.json`, `event/map/*.webp`) | 16 |
| level.sc(70.648) | `2026-11-25-level-sc/raw/level.sc`, sha256 `2204078833ee9f1fb80e0f4dfb846824d4ce8bafe716620bbc4444cb487ea2da` | 3, 4 |

## Review Focus

1. 등록 id의 `locations` 행이 `maps.csv`에 없는 `Map` 키를 가리킨다. 그 맵만 `blocked`(`input-error`, 키 이름 포함)로 두고 나머지는 계속 그려야 한다. → Task 11 `test_missing_map_key_blocks_only_that_map`
2. 테마 열(골대·공·젬 구멍·금고)이 라이브러리에 없는 이름을 가리킨다. 그 맵은 `blocked`(`missing-art`, 열 이름과 값 포함)이고 그림이 없어야 하며, 실데이터 검사도 실패로 적혀야 한다. → Task 9 `test_theme_column_naming_a_missing_export_blocks_the_map`, Task 11 `test_missing_art_fails_live_checks`
3. 다음 버전의 그림이 커밋한 여백보다 넘친다. 렌더러는 잘라 그리지 않고 그 맵을 오류로 돌려줘야 한다. `make_maps`는 그 맵을 `blocked`(`overflow-beyond-format`)로 두고 실데이터 검사를 실패로 적는다. → Task 10 `overflow beyond the committed margin is an error, not a clip`, Task 11 `test_render_overflow_fails_live_checks`
4. 승인 파일을 고치고 커밋하지 않았다. 업로드는 그 까닭을 알리고 아무것도 올리지 않아야 한다. → Task 14 `test_uncommitted_approvals_refuse_the_upload`
5. 워크트리에서 돌렸는데 메인 체크아웃 `.assets`에 캐시가 없다. 실데이터 테스트와 `make_maps`는 건너뛰지 않고, 그 경로를 적어 실패해야 한다. → Task 4 `test_missing_live_cache_fails_with_the_path`, Task 11 `test_missing_level_sc_fails_the_run`

---

## 파일 구조

| 파일 | 처분 | 맡는 일 |
|---|---|---|
| 리포 루트 `.gitignore` | 고침 | `.assets/` 추가 |
| `scripts/environment.py` | 새로 | `.assets` 자리, 데이터·캐시 경로, 실행 환경 점검 |
| `scripts/get_data.py` | 고침 | 파일 받기와 출처 기록 |
| `scripts/sc2.py` | 새로 | `level.sc` 해독(flatbuffer, 멈춤 조건, KTX 꺼내기, 빈 이름) |
| `scripts/decode_level.py` | 새로 | 해독 캐시, sips 변환, 기대값 대조 |
| `scripts/atlas.cjs` | 새로 | 아틀라스 PNG 화소 읽기(ICC 무시)와 화소 해시 |
| `scripts/rules.py`, `references/rules.json` | 새로 | 규칙 표(원인·등급·층·묶음 단위·후보·대안) |
| `scripts/approvals.py`, `references/approvals.json` | 새로 | 지문, 승인 파일, 맵 상태 계산 |
| `scripts/layout.py` | 고침 | 격자·모드·테마 판독. 가운데 앵커를 지우고, 이벤트 행 함수를 하나로 두고, 영역·이름·비활성을 더함 |
| `scripts/scene.py` | 새로 | 장면 만들기, 원인 수집, 놓을 수 있는 이름 목록 |
| `scripts/compose.cjs` | 새로 | 합성 핵심 |
| `scripts/output_format.cjs`, `references/output-format.json` | 새로 | 격자 크기별 여백·이미지 크기·경기장 사각형 |
| `scripts/render.cjs` | 바꿈 | 장면 묶음 → WebP와 렌더 사실 |
| `scripts/make_maps.py` | 다시 씀 | 전체 흐름, 상태, 매니페스트, 실데이터 검사, 화면 회귀, 직전 실행과 비교 |
| `scripts/screens.cjs`, `references/screens.json` | 새로 | 화면 보정·회귀·이벤트 맞춤, 화면별 기준값 |
| `scripts/review_sheets.cjs` | 다시 씀 | 전역·원인별 검토 페이지, 갤러리, 승인 초안 |
| `scripts/upload_maps.py` | 고침 | 업로드 막기, 운영 사본, 기록, 되돌리기 |
| `scripts/registered.py` | 함수 꺼냄 | `snapshot(admin, out)`을 업로드가 부른다 |
| `scripts/board.py` | 고침 | 시험판을 장면으로 |
| `scripts/fixtures.py` | 새로 | 테스트용 CSV·flatbuffer·level.sc·라이브러리 색인 만들기 |
| `references/decode-expected.json` | 새로 | level.sc sha256별 해독 수, 빈 이름, 아틀라스 화소 해시 |
| `SKILL.md`, `references/sources.md` | 다시 씀 | 새 흐름 |
| `scripts/{materials,tiles,tilesets,appearance,field,compare,screenshot}.cjs`, 그 테스트, `references/center-anchors.json`, `references/screenshot.md` | 지움 | 직접 그린 SVG와 스크린샷 판독 |

`field.cjs`는 설계 표에서 "바꿈"이지만 남는 역할이 없어서 지운다. 경기장 밖 판정은 장면으로, 여백은 출력 형식으로 간다(내 판단).

### 캐시와 산출물 자리 (`assets_root()` 아래)

- `map-render-data/{version}-{commit[:7]}/`: 받은 파일과 `provenance.json`
- `map-render-cache/level/{level.sc sha256}/`: `library.json`, `atlas.ktx`, `atlas.png`, `report.json`
- `map-render-runs/{이름}/`: `make_maps.py --out`의 권장 자리
- `map-upload/{YYYYMMDD-HHMMSS}/`: 업로드 직전 운영 사본. 업로드 기록은 `map-upload/log.jsonl`

### 고정하는 교환 형식

**장면 JSON**(Python → Node, 실행 폴더의 `scenes/{id}.json`):

```json
{"id": 15001209, "name": "…", "map": "…", "mode": "GemGrab", "theme": "…", "prefix": "katanakingdom_",
 "w": 21, "h": 33, "rows": ["…"],
 "palette": [{"theme": "…", "prefix": "katanakingdom_", "bg": [0, 0, 0], "dark": [0, 0, 0]}],
 "ocean": [31, 151, 223],
 "floor": ["0000…"],
 "items": [{"name": "katanakingdom_wall1_mid_1", "m": [1, 0, 0, 1, 40, 60], "kind": "tile", "x": 2, "y": 3, "code": "M", "how": "own"}],
 "hits": [{"cause": "water_edge_lr", "group": "left", "decision": {"outside": "same"}, "fingerprint": "0123456789abcdef", "cells": [[0, 5]]}],
 "blocked": [],
 "names": ["…정렬한 고유 이름…"]}
```

- `name`: 표시 이름, `data.display_name(id)`다. 없으면 null이다. 등록 밖 활성 맵의 촬영 요청 목록(Task 13)이 쓴다.
- `floor`: h개의 문자열이고 칸마다 한 글자다. `'0'`~`'4'`는 그 번호 `palette`의 체커, `'o'`는 ob 바다, `'x'`는 투명이다.
- `palette[0]`은 이벤트 테마이고 1~4는 대형 쇼다운 영역의 `TileTheme{k}`다. 영역이 없으면 길이가 1이다.
- `items`의 순서가 그리기 순서다.
  - `kind`는 `tile`·`conn`·`track`·`rope`·`custom`·`object`·`goal`·`ocean` 중 하나다.
  - `ocean` 항목은 이름이 `"__ocean__"`이고 `fill: [31, 151, 223]`을 가진다.
  - `frame`은 있으면 그 프레임, 없으면 0이다.
  - `how`는 지형 이름을 고른 경로다: `own`(세트 전용), `set-mid`(같은 세트 mid_1), `unprefixed`, `unprefixed-mid`, `nearest`(물의 빠진 접미어).
- `hits`는 (cause, group, fingerprint)마다 하나로 모으고 칸을 `cells`에 쌓는다. 칸이 없는 원인(전역 원인 등)은 `cells: []`다.
- `names`는 `fill`이 있는 항목(`__ocean__`)을 빼고 만든다. 렌더러의 이름 검사와 `make_maps`의 실데이터 검사도 `fill`이 있는 항목을 건너뛴다.

**렌더 작업과 응답**(`render.cjs`, 한 줄에 JSON 하나):

```json
{"scene": "/abs/scenes/1.json", "output": "/abs/work/1.webp", "previous": "/abs/prev/event/map/1.webp"}
{"id": 1, "output": "/abs/work/1.webp", "width": 0, "height": 0, "field": [0, 0, 420, 660],
 "overflow": {"left": 0, "top": 33, "right": 3, "bottom": 7},
 "beyondRight": [12], "beyondBottom": [], "blend8": [], "ctOverflow": [40, 41], "textFields": [],
 "maxCellDiff": null}
```

- 오류면 `{"id", "output", "error": "…"}`만 돌려준다.
- `overflow`는 격자 밖으로 나간 단위 수(=화소 수)다.
- `beyondRight`·`beyondBottom`은 그쪽 격자 변을 넘은 항목의 번호다.
- `ctOverflow`는 `src > 255·a`인 화소를 낸 항목의 번호다.
- `maxCellDiff`는 `previous`가 있을 때, 경기장 칸별 평균 차의 최댓값이다.

**지문**(`approvals.decision_fingerprint`):

```python
sha256(json.dumps({"cause": c, "group": g, "decision": d}, sort_keys=True,
                  separators=(",", ":"), ensure_ascii=False).encode()).hexdigest()[:16]
```

**결정(decision)을 만드는 원칙.** 결정은 그 원인의 규칙이 실제로 고른 값이다. 칸 좌표는 넣지 않는다.
- 그림을 고르는 원인이면 고른 이름, 위치 이동, 프레임을 넣는다. 예: `heist_safe` → `{"name": "minicity_heist_safe", "offset": [0, 0], "frame": 0}`, `teleport_de` → `{"code": "d", "name": "teleport_2", "offset": [20, 20]}`, `water_missing_suffix` → `{"missing": "c24", "use": "katanakingdom_water_tile_c4_1"}`, `multiframe` → `{"name": "bouncer_tile_mid_1", "frame": 6}`.
- 규칙을 고르는 원인이면 규칙 값을 넣는다. 예: `water_edge_lr` → `{"outside": "same"}`, `J_enclosed` → `{"enclosedJ": "transparent"}`, `order_same_row` → `{"order": "west-to-east"}`, `order_obj_tile` → `{"objects": "after-tiles"}`, `clip_bottom` → `{"clip": "none"}`.
- 그리지 않는 원인은 `{"draw": "none", …}`에 그 기호를 넣는다. 예: `ctf` → `{"draw": "none", "codes": ["8"]}`.

**묶음(group) 값.** 규칙 표의 `unit`에 따라 정한다.
- `tileSet`: 그 칸의 세트 접두어. 접두어가 없으면 `"default"`다.
- `mode`: 모드 이름.
- `side`: `"left"`·`"right"`·`"top"`·`"bottom"`. `edge_unlisted`는 `"{기호}:{변}"`이다.
- `element`: 원인마다 정한 요소 값. 텔레포트는 그 글자, 골대는 골대 그림 이름이다.
- `map`: 이벤트 id 문자열.
- `symbol`: 그 기호. `unknown_symbol`은 `"{모드}:{기호}"`다.
- `rule`·`design`: `"*"`.

---

### Task 1: 실행 환경과 `.assets` 자리

**Files:**
- Create: `scripts/environment.py`, `scripts/test_environment.py`
- Modify: 리포 루트 `.gitignore`(`### Claude Code ###` 묶음 끝에 `.assets/` 한 줄)

**Interfaces:**
- Produces:
  - `assets_root(start: Path | None = None) -> Path`: `git -C <start> rev-parse --path-format=absolute --git-common-dir`의 부모 폴더(메인 체크아웃)에 `.assets`를 붙인 경로다. `start` 기본값은 이 파일의 폴더다. git 저장소가 아니면 `RuntimeError`.
  - `data_dir(version: str, commit: str) -> Path` = `assets_root() / "map-render-data" / f"{version}-{commit[:7]}"`
  - `cache_dir() -> Path` = `assets_root() / "map-render-cache"`
  - `check_environment(run=subprocess.run, which=shutil.which, version_info=sys.version_info) -> dict`: `{"python", "sips", "node", "sharp"}` 버전 문자열을 돌려준다. 실패한 항목을 모두 모아 `EnvironmentError` 하나로 낸다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```python
class EnvironmentTest(unittest.TestCase):
    def test_assets_root_from_a_worktree_is_the_main_checkout(self):
        # 임시 폴더: git init main → 빈 커밋 → git -C main worktree add ../wt
        self.assertEqual(assets_root(worktree), main.resolve() / ".assets")

    def test_outside_git_is_an_error(self):
        with self.assertRaises(RuntimeError):
            assets_root(Path(self.plain_tempdir))

    def test_every_missing_tool_is_reported_together(self):
        with self.assertRaises(EnvironmentError) as caught:
            check_environment(run=run_without_node, which=lambda name: None, version_info=(3, 13, 0))
        for part in ("Python 3.14", "sips", "node"):
            self.assertIn(part, str(caught.exception))

    def test_versions_are_recorded(self):
        info = check_environment(run=fake_run, which=lambda name: f"/usr/bin/{name}", version_info=(3, 14, 8))
        self.assertEqual(info, {"python": "3.14.8", "sips": "sips-316", "node": "v24.18.0", "sharp": "0.34.5"})
```

`fake_run`은 argv에 따라 stdout을 준다. `sips --version` → `sips-316`, `node --version` → `v24.18.0`, sharp 버전 조회 → `0.34.5`. `run_without_node`는 node 호출에 `FileNotFoundError`를 낸다.

- [ ] **Step 2: 실패를 확인한다**

Run: `cd .claude/skills/map-render/scripts && python3 -B -m unittest test_environment -v`
Expected: FAIL, `ModuleNotFoundError: No module named 'environment'`

- [ ] **Step 3: `environment.py`를 구현한다**

sharp 버전은 `scripts/sharp.cjs`와 같은 방식으로 찾는다. `node -e`로 `require.resolve('sharp/package.json', {paths: [<imstargg-admin-frontend>, <scripts>]})`의 `version`을 출력한다. Python 점검은 `version_info >= (3, 14)`와 `import compression.zstd`를 함께 본다.

- [ ] **Step 4: 통과를 확인하고, `.gitignore`를 고친다**

Run: `cd .claude/skills/map-render/scripts && python3 -B -m unittest test_environment -v`
Expected: PASS(4개)

`.gitignore`에 `.assets/`를 더한 뒤 `git status --short`에 `.assets`가 보이지 않는지 본다. 실제 환경에서 `python3 -B -c "import environment; print(environment.check_environment())"`가 네 버전을 출력하는지도 본다.

- [ ] **Step 5: 커밋한다**

```bash
git add .gitignore .claude/skills/map-render/scripts/environment.py .claude/skills/map-render/scripts/test_environment.py
git commit -m "feat(skills): 맵 렌더 실행 환경과 .assets 자리를 찾는다"
```

---

### Task 2: 데이터 받기와 출처 기록

**Files:**
- Modify: `scripts/get_data.py`
- Create: `scripts/test_get_data.py`

**Interfaces:**
- Consumes: `environment.data_dir`
- Produces:
  - `FILES: tuple[tuple[str, str], ...]`: (받은 이름, 버전 폴더 아래 경로). `("locations.csv", "csv_logic/locations.csv")` 같은 CSV 6개, `("level.sc", "sc/level.sc")`, `("texts.csv", "localization/texts.csv")`, `("texts_patch.csv", "localization/texts_patch.csv")`.
  - `git_blob(data: bytes) -> str` = `sha1(b"blob %d\0" % len(data) + data)`
  - `fingerprint_match(data: bytes, sha1: str | None) -> str`: `"raw"`, `"crlf"`(앞에 CR이 없는 LF를 CRLF로 바꾼 바이트가 맞음), `"none"`, `"absent"`(sha1이 None)
  - `download(commit: str, version: str, out: Path, fetch=fetch_bytes) -> dict`: 모든 파일과 `provenance.json`을 쓰고 그 내용을 돌려준다.
  - `provenance.json` = `{"commit", "gameVersion", "fingerprintVersion", "files": [{"path": "maps.csv", "source": "70.648/csv_logic/maps.csv", "url", "blob", "sha256", "bytes", "fingerprint": "crlf"}, …]}`. `fingerprint.json` 자신의 항목은 `"fingerprint": "self"`다.
  - CLI: `--version`, `--commit`, `--out`(기본값 `environment.data_dir(version, commit)`)

`fingerprint.json`의 형식은 `{"files": [{"file": "csv_logic/maps.csv", "size": …, "sha": "<sha1>"}, …], "sha": …, "version": "70.647.1"}`다(2026-11-25 확인). `"none"`이 하나라도 있으면 `ValueError`로 그 파일 이름을 모두 알리고 아무것도 남기지 않는다. 지금처럼 임시 폴더에 받은 뒤 이름을 바꾼다. `"absent"`는 기록만 하고 허용한다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```python
def test_git_blob_matches_git(self):
    self.assertEqual(git_blob(b"hello\n"), "ce013625030ba8dba906f756967f9e9ca394464a")

def test_lf_files_match_a_crlf_fingerprint(self):
    data = b"a,b\nc,d\n"
    self.assertEqual(fingerprint_match(data, hashlib.sha1(data.replace(b"\n", b"\r\n")).hexdigest()), "crlf")
    self.assertEqual(fingerprint_match(data, hashlib.sha1(data).hexdigest()), "raw")
    self.assertEqual(fingerprint_match(data, "0" * 40), "none")
    self.assertEqual(fingerprint_match(data, None), "absent")

def test_download_records_every_file(self):
    provenance = download(COMMIT, "70.648", out, fetch=fake_fetch)   # 9개 파일 + fingerprint.json
    self.assertEqual(len(provenance["files"]), 10)
    level = next(f for f in provenance["files"] if f["path"] == "level.sc")
    self.assertEqual((level["source"], level["fingerprint"]), ("70.648/sc/level.sc", "raw"))
    self.assertEqual(next(f for f in provenance["files"] if f["path"] == "maps.csv")["fingerprint"], "crlf")
    self.assertEqual(json.loads((out / "provenance.json").read_text()), provenance)

def test_a_file_that_differs_from_the_fingerprint_writes_nothing(self):
    with self.assertRaisesRegex(ValueError, "level.sc"):
        download(COMMIT, "70.648", out, fetch=fake_fetch_with_wrong_level)
    self.assertFalse(out.exists())

def test_existing_out_is_refused(self): ...
```

- [ ] **Step 2: 실패를 확인한다**

Run: `cd .claude/skills/map-render/scripts && python3 -B -m unittest test_get_data -v`
Expected: FAIL(`git_blob` 없음)

- [ ] **Step 3: `get_data.py`를 고친다**

`fingerprint.json`을 먼저 받고, 각 파일을 받을 때 sha256·blob·fingerprint 일치를 함께 계산한다. 이름에 버전·커밋 형식을 검사하는 지금 코드는 남긴다.

- [ ] **Step 4: 통과를 확인한다**

Run: `cd .claude/skills/map-render/scripts && python3 -B -m unittest test_get_data -v`
Expected: PASS

- [ ] **Step 5: 실데이터를 받아 대조한다**

Run: `python3 -B .claude/skills/map-render/scripts/get_data.py --version 70.648 --commit 437af4bf141583719a77f4fc83d8763154191484`

Expected:
- `level.sc`의 sha256이 `2204078833ee9f1fb80e0f4dfb846824d4ce8bafe716620bbc4444cb487ea2da`다.
- CSV 6개의 sha256이 `.assets/2026-11-23-map-render-study/provenance.json`의 값과 같다.
- fingerprint는 `maps`·`locations`·`game_mode_variations`이 `crlf`, `level.sc`가 `raw`다.

다른 값이 나오면 멈추고 보고한다.

- [ ] **Step 6: 커밋한다**

```bash
git add .claude/skills/map-render/scripts/get_data.py .claude/skills/map-render/scripts/test_get_data.py
git commit -m "feat(skills): 맵 데이터와 함께 level.sc·fingerprint·영어 문구를 받고 출처를 남긴다"
```

---

### Task 3: level.sc 해독기

**Files:**
- Create: `scripts/sc2.py`, `scripts/fixtures.py`(flatbuffer·level.sc·KTX 만들기), `scripts/test_sc2.py`

**Interfaces:**
- Produces:
  - `class DecodeError(ValueError)`
  - `read_level(raw: bytes) -> tuple[dict, list[bytes]]`: 라이브러리와 텍스처 세트의 KTX 파일들을 돌려준다.
  - `ktx_size(ktx: bytes) -> tuple[int, int]`: KTX 1.1 머리의 pixelWidth(36바이트째)와 pixelHeight(40바이트째), 리틀엔디언 uint32. KTX가 아니면 `DecodeError`.
  - `pick_atlas(ktx_files: list[bytes]) -> bytes`: 가장 넓은 것을 고른다.
  - `empty_exports(library: dict) -> list[str]`: 어느 프레임에서도 그리기 명령에 닿지 않는 내보내기 이름을 정렬해 돌려준다.
  - `export_frames(library: dict) -> dict[str, int]`: 이름 → 루트 무비클립의 프레임 수(`len(counts)`). 모양이면 1.
  - `fixtures.Builder`: `table(fields: dict[int, tuple]) -> int`, `finish(root: int) -> bytes`. 필드 꼴은 `("u8"|"u16"|"u32", 값)`, `("ref", 표)`, `("vec", "H"|"I"|"B", 값들)`, `("structs", 형식, 튜플들)`, `("tables", [표])`, `("strings", [문자열])`, `("bytes", b"")`. 
  - `fixtures.level_sc(*, shapes, movies, exports, banks, ktx_files, text_fields=(), header=None, movie_extra=None) -> bytes`
  - `fixtures.ktx(width: int, height: int) -> bytes`: 이미지 없이 64바이트 머리만 있는 KTX 1.1

라이브러리 dict는 시제품 `core-api.txt`의 "(a)" 형식을 따른다. JSON 키는 문자열이다.

```text
{"version": 5, "sha256": "<raw sha256>",
 "header": {translation_precision, scale_precision, shape_count, movie_clips_count, texture_count, text_fields_count, resources_offset},
 "stats": {"shapes", "movies", "exports", "blend": {"0", "3", "8"}, "vertices": {"4", "5", "6", "8"}, "banks": [{"full", "half", "colors"}]},
 "fe": [...], "banks": [{"matrices": [[a,b,c,d,tx,ty]], "colors": [[rm,gm,bm,am,ra,ga,ba]]}],
 "exports": {name: id}, "shapes": {"id": [{"tex", "v": [[x,y,u,v]]}]},
 "movies": {"id": {"children", "blend", "counts", "feo", "bank"}}, "textFields": [id]}
```

읽는 규칙(시제품 `sc2lib.py`에서 바꾸는 점 포함):
- 버전은 2바이트째의 리틀엔디언 uint32이고 5여야 한다. 5가 아니면 `DecodeError("SC2 v5 only …")`. 57.325 이하의 SC1도 여기서 멈춘다.
- 생략된 스칼라 필드는 0이다. 모양 id, 무비클립 id, 은행 번호 모두 그렇다. 시제품의 `scalar(…, default=None)`이 모양 id 0을 잃은 원인이다.
- 반쪽 행렬은 머리 정밀도 `{2: 20, 3: 1024}`로 나눈다. 그 밖의 정밀도 값은 `DecodeError`.
- 무비클립의 아는 필드: 0 id, 1 내보내기 이름, 2 프레임률, 3 프레임 수, 4 플래그, 5 자식, 6 자식 이름, 7 자식 섞기, 8 프레임, 9 프레임 요소 오프셋, 10 은행 번호, 12 짧은 프레임. 다른 필드가 있으면 `DecodeError`. 필드 4가 1이 아니어도 `DecodeError`다. 뜻을 모르기 때문이다(내 판단).
- 멈춤 조건(설계 1절):
  - 머리의 `texture_count`가 1이 아니다.
  - 명령의 텍스처 번호가 `texture_count` 이상이다.
  - Modifiers 벡터가 비어 있지 않다.
  - 프레임이 있는데 프레임 요소 오프셋이 없거나 `0xFFFFFFFF`다(압축 프레임).
  - 섞기 값이 0·3·8 밖이다.
- 텍스처 세트: Textures 루트 필드 0에 표가 하나 있다. 그 표의 필드 0과 1이 텍스처 데이터 표이고, 각 표의 필드 4가 KTX 1.1 파일을 담은 바이트 벡터다.
- 글상자: TextFields 루트의 필드 0은 표가 아니라 40바이트 구조체의 벡터다. 각 구조체의 첫 uint16(LE)이 글상자 id다. `fixtures.level_sc(text_fields=…)`도 `("structs", …)` 꼴의 40바이트 구조체로 만든다.

70.648 실측(2026-11-25, 참고용):
- 머리 필드 0~5와 8~11이 있다.
- 무비클립 필드 0~9가 있다. 1은 3479개, 6은 4개, 4는 모두 1이다.
- 필드 0이 생략된 모양이 정확히 하나 있다.
- 은행은 필드 1·2만 있다(전체 행렬 없음).
- Modifiers는 비었고, 글상자 3개(id 5704, 5705, 5707), 텍스처 1개다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```python
def test_omitted_shape_id_is_shape_zero(self):
    library, _ = read_level(level_sc(shapes=[{"id": None, "commands": [SQUARE]}], movies=[{"id": 1, "children": [0], "counts": [1]}], exports={"tile": 1}, ...))
    self.assertIn("0", library["shapes"])

def test_version_is_read_little_endian(self):
    raw = bytearray(level_sc(...)); raw[2:6] = (5).to_bytes(4, "big")
    with self.assertRaisesRegex(DecodeError, "SC2 v5"):
        read_level(bytes(raw))

def test_half_matrices_use_the_header_precision(self):
    library, _ = read_level(level_sc(banks=[{"half": [(1024, 0, 0, 1024, 40, -20)], "colors": []}], header={"translation_precision": 2, "scale_precision": 3}, ...))
    self.assertEqual(library["banks"][0]["matrices"][0], [1.0, 0.0, 0.0, 1.0, 2.0, -1.0])

def test_blending_frames_and_bank_are_read(self):
    movie = library["movies"]["1"]
    self.assertEqual((movie["blend"], movie["counts"], movie["bank"]), ([0, 3], [2, 1], 0))

def test_stop_conditions(self):
    cases = {"two textures": {"header": {"texture_count": 2}}, "texture index": {...}, "modifier": {...},
             "compressed frames": {...}, "blend 5": {...},
             "movie field 11": {"movie_extra": {11: ("u32", 1)}}, "movie flag 0": {"movie_extra": {4: ("u8", 0)}}}
    for label, change in cases.items():
        with self.subTest(label), self.assertRaises(DecodeError):
            read_level(level_sc(**(BASE | change)))

def test_empty_exports_look_at_every_frame(self):
    # A: 프레임 0은 비었고 프레임 1에 모양이 있다. B: 명령 0개인 모양에만 닿는다.
    self.assertEqual(empty_exports(library), ["B"])

def test_text_fields_are_listed(self): ...

def test_widest_ktx_is_the_atlas(self):
    self.assertEqual(ktx_size(pick_atlas([ktx(512, 887), ktx(1024, 1774)])), (1024, 1774))
```

- [ ] **Step 2: 실패를 확인한다**

Run: `cd .claude/skills/map-render/scripts && python3 -B -m unittest test_sc2 -v`
Expected: FAIL(`sc2` 없음)

- [ ] **Step 3: `sc2.py`와 `fixtures.py`를 구현한다**

`sc2lib.py`의 `T` 읽기와 `load` 흐름을 출발점으로 쓴다. 파일 구조는 다음과 같다.
- `b"SC"` + 버전 + 머리 크기(LE uint32) + 머리 flatbuffer + zstd 본문
- 본문 = DataStorage(앞 4바이트가 크기) + `resources_offset`부터 6개의 (크기 + flatbuffer). 순서는 ExportNames, TextFields, Shapes, MovieClips, Modifiers, Textures다.

`Builder`는 이 구조를 그대로 만들 수 있어야 한다.

`empty_exports`는 무비클립의 모든 프레임 요소를 합쳐 모양에 닿는지 재귀로 본다. 명령이 0개인 모양과 글상자는 닿지 않은 것으로 센다.

- [ ] **Step 4: 통과를 확인한다**

Run: `cd .claude/skills/map-render/scripts && python3 -B -m unittest test_sc2 -v`
Expected: PASS

- [ ] **Step 5: 커밋한다**

```bash
git add .claude/skills/map-render/scripts/sc2.py .claude/skills/map-render/scripts/fixtures.py .claude/skills/map-render/scripts/test_sc2.py
git commit -m "feat(skills): level.sc 를 생략된 값과 멈춤 조건까지 읽는 해독기를 둔다"
```

---

### Task 4: 해독 캐시와 기대값

**Files:**
- Create: `scripts/decode_level.py`, `scripts/atlas.cjs`, `references/decode-expected.json`, `scripts/test_decode_level.py`, `scripts/test_live_data.py`

**Interfaces:**
- Consumes: `sc2.read_level`, `sc2.pick_atlas`, `sc2.ktx_size`, `sc2.empty_exports`, `environment.cache_dir`, `environment.data_dir`
- Produces:
  - `atlas.cjs`
    - `atlasPixels(sharp, path) -> Promise<{width, height, data}>`: `sharp(path, {ignoreIcc: true}).ensureAlpha().raw()`. sips가 붙이는 색 프로필을 무시한다.
    - `rgbaSha256(data) -> string`
    - CLI `node scripts/atlas.cjs <png>`가 `{"width", "height", "rgbaSha256"}`를 출력한다.
  - `decode_level.decode(level_sc: Path, cache: Path, expected: dict, sips=run_sips, atlas_info=node_atlas_info) -> dict`
    - `{"sha256", "dir", "library", "atlas", "report"}`를 돌려준다. `dir`·`library`·`atlas`는 `Path`다.
    - 캐시 폴더는 `cache / <sha256>`이고 `library.json`, `atlas.ktx`, `atlas.png`, `report.json`을 둔다.
  - `report` = `{"sha256", "counts": {"shapes", "movies", "exports", "blend", "vertices", "banks"}, "emptyNames", "textFields", "atlas": {"width", "height", "rgbaSha256"}, "sips"}`
  - `load_expected(path=REFERENCES / "decode-expected.json") -> dict`
  - CLI `python3 -B scripts/decode_level.py <level.sc> [--print-report]`
  - `test_live_data.live_path(*parts) -> Path`: 70.648 데이터 폴더 안의 경로를 돌려준다. 없으면 `AssertionError("Live data cache missing: <path>. Download it with get_data.py.")`를 낸다. `skipTest`는 쓰지 않는다.

`decode`의 동작:
- 캐시의 `report.json`이 기대값과 같으면 해독도 sips도 하지 않는다.
- sips 명령은 `sips -s format png atlas.ktx --out atlas.png`다.
- `expected`에 그 sha256이 없으면 `report.json`을 써 두고 `DecodeError`를 낸다. 문구: `No decode expectations for level.sc <sha>; review <dir>/report.json and add it to references/decode-expected.json`
- 수, 빈 이름, 아틀라스가 하나라도 다르면 다른 키마다 기대값과 실제값을 적어 `DecodeError`를 낸다.

`decode-expected.json`:

```json
{"2204078833ee9f1fb80e0f4dfb846824d4ce8bafe716620bbc4444cb487ea2da": {
  "gameVersion": "70.648",
  "counts": {"shapes": 1931, "movies": 3486, "exports": 3479,
             "blend": {"0": 3622, "3": 1432, "8": 13},
             "vertices": {"4": 1929, "6": 18, "8": 14, "5": 2},
             "banks": [{"full": 0, "half": 1182, "colors": 232}]},
  "emptyNames": ["katanakingdomnn_water_tile_c124_1"],
  "atlas": {"width": 1024, "height": 1774, "rgbaSha256": "<Step 4에서 잰 값>"}}}
```

- [ ] **Step 1: 실패하는 테스트를 쓴다**

`test_decode_level.py`는 fixtures의 작은 level.sc, 가짜 `sips`(호출 수를 셈), 가짜 `atlas_info`를 쓴다.
- `test_unknown_level_writes_the_report_and_stops`
- `test_counts_mismatch_names_each_key`: 기대 `shapes` 2, 실제 1 → 문구에 `shapes`와 두 값이 들어간다.
- `test_new_empty_name_stops`
- `test_atlas_hash_mismatch_stops`
- `test_cache_hit_does_not_call_sips`: 두 번째 호출에서 sips 호출 수가 그대로다.

`test_live_data.py`:

```python
LIVE_VERSION, LIVE_COMMIT = "70.648", "437af4bf141583719a77f4fc83d8763154191484"

class LiveDecodeTest(unittest.TestCase):
    def test_70_648_decodes_to_the_committed_expectations(self):
        result = decode(live_path("level.sc"), environment.cache_dir() / "level", load_expected())
        expected = load_expected()[result["sha256"]]
        self.assertEqual(result["report"]["counts"], expected["counts"])
        self.assertEqual(result["report"]["emptyNames"], expected["emptyNames"])

    def test_missing_live_cache_fails_with_the_path(self):
        with mock.patch.object(environment, "data_dir", return_value=Path("/nonexistent/x")):
            with self.assertRaises(AssertionError) as caught:
                live_path("level.sc")
        self.assertIn("/nonexistent/x", str(caught.exception))
```

- [ ] **Step 2: 실패를 확인한다**

Run: `cd .claude/skills/map-render/scripts && python3 -B -m unittest test_decode_level test_live_data -v`
Expected: FAIL(`decode_level` 없음)

- [ ] **Step 3: `decode_level.py`와 `atlas.cjs`를 구현한다**

`node_atlas_info(png)`는 `node scripts/atlas.cjs <png>`를 실행해 JSON을 읽는다. sips 버전은 `environment.check_environment`와 같은 방식으로 읽는다.

- [ ] **Step 4: 실데이터로 기대값을 채운다**

Run: `python3 -B .claude/skills/map-render/scripts/decode_level.py "$DATA/level.sc" --print-report`

Expected:
- report의 `counts`·`emptyNames`가 위 블록과 같고, 글상자 id가 5704, 5705, 5707이다. 다르면 멈추고 보고한다.
- 아틀라스가 1024×1774다.
- `rgbaSha256`를 기대값 파일에 적는다.

- [ ] **Step 5: 통과를 확인한다**

Run: `cd .claude/skills/map-render/scripts && python3 -B -m unittest test_decode_level test_live_data -v`
Expected: PASS

- [ ] **Step 6: 커밋한다**

```bash
git add .claude/skills/map-render/scripts/decode_level.py .claude/skills/map-render/scripts/atlas.cjs .claude/skills/map-render/references/decode-expected.json .claude/skills/map-render/scripts/test_decode_level.py .claude/skills/map-render/scripts/test_live_data.py
git commit -m "feat(skills): level.sc 해독을 캐시하고 커밋한 기대값과 견준다"
```

---

### Task 5: 규칙 표와 승인 모형

**Files:**
- Create: `references/rules.json`, `references/approvals.json`, `scripts/rules.py`, `scripts/approvals.py`, `scripts/test_rules.py`, `scripts/test_approvals.py`

**Interfaces:**
- Produces:
  - `rules.REFERENCES: Path` = 스킬의 `references/`
  - `rules.load_rules(path=REFERENCES / "rules.json") -> dict[str, dict]`: 원인 id → 규칙. 형식이 틀리면 `ValueError("<cause>: <field> …")`.
  - `rules.blocks(rule: dict) -> bool` = `tier == "global" or (tier == "element" and grade in ("unknown", "inferred-no-screen"))`
  - `approvals.decision_fingerprint(cause: str, group: str, decision: dict) -> str`(위 "지문")
  - `approvals.hit_key(hit: dict) -> str` = `f"{cause}|{group}|{fingerprint}"`
  - `approvals.load_approvals(path=REFERENCES / "approvals.json") -> tuple[set[str], str]`: 키 집합과 파일 바이트의 sha256. 항목의 `fingerprint`가 `decision_fingerprint(cause, group, decision)`와 다르면 `ValueError`(손으로 고친 항목).
  - `approvals.map_status(blocked: list, hits: list[dict], rules: dict, approved: set[str]) -> tuple[str, list[str]]`: `("blocked" | "review" | "ready", 승인되지 않은 막는 키들)`. `waiting-data`는 부르는 쪽이 정한다.

`rules.json` 형식:

```json
{"version": 1, "about": "…",
 "confirmed": {"water_edge_top": "물 위 변의 지도 밖 = 같은 칸 (화면 16)", "…": "…"},
 "causes": {
  "water_edge_lr": {"label": "물이 맵 좌우 변에 닿는 칸", "grade": "unknown", "tier": "element", "unit": "side",
                    "candidate": "지도 밖 = 같은 칸", "basis": "…", "resolveBy": "…",
                    "names": [], "alternative": {"scene": "water_edge_lr"}}}}
```

- `grade`: `confirmed`·`inferred`·`inferred-no-screen`·`unknown`
- `tier`: `element`·`global`·`minor`
- `unit`: `tileSet`·`mode`·`side`·`element`·`map`·`rule`·`symbol`·`design`
- `names`: 후보가 그리는 고정 이름(테마에 따라 바뀌지 않는 이름). Task 11이 라이브러리에 있는지 본다.
- `alternative`: `null`, `{"scene": <원인 id>}`, `{"render": <원인 id>}` 중 하나

규칙 표 원본(근거 파일)의 `causes` 73개를 옮긴다. 옮기는 방법은 다음과 같다.
- 필드와 값 바꾸기: `verdict` → `grade`(`추론` → `inferred`, `모름` → `unknown`), `tier`의 `structural` → `global`, `resolveUnit` → `unit`. `confidence`는 버린다.
- `verified`는 `confirmed`로 옮긴다.

옮긴 뒤 설계의 "규칙 표에 반영할 것"과 이 계획의 판단을 적용한다.
1. `water_edge_tlr`를 `water_edge_lr`로 바꾼다. 위 변은 화면 16으로 확인됐으므로 `confirmed.water_edge_top`에 둔다.
2. `goal_5v5`: `confirmed`. 화면 19·20, Goal2(파랑) 왼쪽 (260,420), Goal1(빨강) 오른쪽 (920,420).
3. `order_obj_tile`: `inferred`(화면 20), 층은 `global`. `ob_sea`: `inferred`, basis에 "화면 19의 행 순서"를 적는다.
4. `J_enclosed`의 후보는 "투명(가장자리 J와 같음)"이다.
5. `track_end`를 지운다. `payload`의 후보는 "트랙을 '1'/'2' 쪽 절반으로 나눠 `payload_track_{straight,corner}_{blue,red}`, 끝 칸은 `default_track_end_cap`"이고, `names`에 그 이름들을 넣는다.
6. `multiframe`의 후보는 설계 2절의 프레임 선택이다. `heist_safe`와 `multiframe`의 후보 문장에 "프레임 0은 근거 없는 선택"을 적는다.
7. `inferred-no-screen`으로 바꾼다: `tile3d:w`, `tile3d:z`, `tile3d:x`, `tile3d:v`, `rope_rule`, `healing`, `blend8`.
8. `ct_clamp`와 `clip_right`의 층을 `element`로 바꾼다.
9. `ctf`와 `mode_obj`의 후보는 "그리지 않음"이다.
10. `frame_17x33`의 층을 `minor`로 바꾼다. 설계 4절이 "21×33 틀을 J 행도 자르지 않고 유지한다"로 정했기 때문이다(내 판단).
11. 새 원인을 더한다. 모두 층은 `element`다.
    - `unknown_symbol`: `unknown`, 단위 `symbol`, 후보 그리지 않음
    - `unknown_metadata`: `unknown`, 단위 `map`, 후보 무시
    - `fallback_regressed`: `unknown`, 단위 `tileSet`. 직전 버전에 전용 그림이던 칸이 대체로 바뀐 경우다.
    - `edge_unlisted`: `unknown`, 단위 `side`. 규칙 표에 변 원인이 없는 이어지는 타일(S, q)이 변에 닿는 경우다.
    - `D_prefixed_other`: `inferred`, 단위 `tileSet`. 화면이 없는 접두어 세트의 D다.
12. 화소 비교로 만든 수치(`vclass`)와 그에 기댄 문장을 지운다.
13. 후보 문장을 계획의 실제 동작에 맞춘다. 원본의 다른 문장은 그 원인의 대안 설명으로 옮긴다.
    - `ct_clamp`: "프래그먼트를 255·a로 자르지 않고 매 연산 뒤 캔버스 색만 0..255로 자름(화면 19·20의 넘치는 화소 약 4,100개가 이쪽으로 맞음)". 원본의 "풀기→c·mul+add→자르기→다시 곱하기"는 대안 설명이다.
    - `water_missing_suffix`: "같은 세트의 가장 가까운 접미어(모서리 숫자를 왼쪽부터 뺌: c24→c4→c2 …, 그다음 변 부분, 그다음 mid)"
    - `Q`: "그리지 않음", `names: []`
    - `spawn_pve`: "'1'은 팀 고리, '2'는 그리지 않음"(내 판단. 보스 아이콘의 위치 근거가 없다)
    - `healing`: "`healing_tile`을 다음 칸 ((x+1)·20, (y+1)·20)에, 2×2(텔레포트와 같은 꼴, 근거 없는 선택)"(내 판단)
    - `rope_rule`: `names`에 `rope_fence_pole`, `rope_fence_horizontal`, `rope_fence_vertical`
14. `confirmed.basket`을 더한다: "농구 21×33은 모드가 테마 열을 이긴다. `basketball_line_blue` (0,330), `basketball_hoop_blue` (20,330), `icon_hud_basketball` (200,330), `basketball_hoop_red` (400,330), `basketball_line_red` (420,330), 화면 5". 지울 `center-anchors.json`의 농구 정보를 이것으로 옮긴 것으로 한다. 5대5 가운데 공은 `ball_5v5` 원인에 있다.

대안이 있는 원인:
- scene: `water_edge_lr`, `fence_edge_tb`, `fence_edge_isolated`, `J_enclosed`, `order_same_row`, `order_obj_tile`, `teleport_de`, `fence_mid_vs_bot`, `no8:GemGrab`, `no8:Bounty`, `no8:BrawlBall`
- render: `clip_right`, `clip_bottom`, `ct_clamp`, `blend8`
- 나머지는 `null`이다.

`approvals.json`은 `{"version": 1, "approvals": []}`이다. 항목 형식: `{"cause", "group", "fingerprint", "decision", "approvedOn": "YYYY-MM-DD"}`.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```python
class ApprovalsTest(unittest.TestCase):
    def test_fingerprint_ignores_key_order_and_follows_the_decision(self):
        a = decision_fingerprint("heist_safe", "Heist", {"name": "heist_safe", "offset": [0, 0], "frame": 0})
        b = decision_fingerprint("heist_safe", "Heist", {"frame": 0, "offset": [0, 0], "name": "heist_safe"})
        self.assertEqual((a, len(a)), (b, 16))
        self.assertNotEqual(a, decision_fingerprint("heist_safe", "Heist", {"name": "minicity_heist_safe", "offset": [0, 0], "frame": 0}))
        self.assertNotEqual(a, decision_fingerprint("heist_safe", "Heist5v5", {"name": "heist_safe", "offset": [0, 0], "frame": 0}))

    def test_status_table(self):
        rules = {"u": {"grade": "unknown", "tier": "element"}, "n": {"grade": "inferred-no-screen", "tier": "element"},
                 "i": {"grade": "inferred", "tier": "element"}, "g": {"grade": "inferred", "tier": "global"},
                 "m": {"grade": "unknown", "tier": "minor"}}
        def hit(cause, group="*", decision=None):
            return {"cause": cause, "group": group, "fingerprint": decision_fingerprint(cause, group, decision or {})}
        cases = [
            ([], [], set(), "ready"),
            ([], [hit("i"), hit("m")], set(), "ready"),
            ([], [hit("u")], set(), "review"),
            ([], [hit("n")], {hit_key(hit("n"))}, "ready"),
            ([], [hit("g")], set(), "review"),
            ([{"kind": "mode-mismatch"}], [hit("i")], set(), "blocked"),
            ([], [hit("u", "left")], {hit_key(hit("u", "right"))}, "review"),                        # 처음 보는 묶음
            ([], [hit("u", decision={"v": 2})], {hit_key(hit("u", decision={"v": 1}))}, "review"),  # 지문이 바뀜
        ]
        for blocked, hits, approved, status in cases:
            with self.subTest(status=status, hits=hits):
                self.assertEqual(map_status(blocked, hits, rules, approved)[0], status)

    def test_a_hand_edited_fingerprint_is_refused(self): ...
```

`test_rules.py`:
- `test_committed_rules_validate`: 실제 파일을 읽고, 원인이 70개 이상이고 값이 모두 허용 값이다.
- `test_spec_changes_are_in_the_table`: 위 1~14가 실제 파일에 들어 있다(원인마다 한 줄씩 단언. 13의 후보 문장과 14의 `confirmed.basket` 포함).
- `test_blocks_truth_table`
- `test_invalid_grade_names_the_cause`
- `test_committed_approvals_validate`

- [ ] **Step 2: 실패를 확인한다**

Run: `cd .claude/skills/map-render/scripts && python3 -B -m unittest test_rules test_approvals -v`
Expected: FAIL

- [ ] **Step 3: 규칙 표를 옮기고 `rules.py`·`approvals.py`를 구현한다**

- [ ] **Step 4: 통과를 확인한다**

Run: `cd .claude/skills/map-render/scripts && python3 -B -m unittest test_rules test_approvals -v`
Expected: PASS

- [ ] **Step 5: 커밋한다**

```bash
git add .claude/skills/map-render/references/rules.json .claude/skills/map-render/references/approvals.json .claude/skills/map-render/scripts/rules.py .claude/skills/map-render/scripts/approvals.py .claude/skills/map-render/scripts/test_rules.py .claude/skills/map-render/scripts/test_approvals.py
git commit -m "feat(skills): 원인 규칙 표와 원인·묶음·지문 단위의 승인을 둔다"
```

---

### Task 6: layout.py 정리

**Files:**
- Modify: `scripts/layout.py`, `scripts/test_layout.py`, `scripts/fixtures.py`
- Delete: `references/center-anchors.json`

**Interfaces:**
- Produces:
  - `event_rows(csv_directory: Path) -> dict[int, dict]`: `locations.csv`에서 Name이 빈 행을 빼고 차례로 `15000000 + n`을 붙인다. 이벤트 id를 구하는 곳은 여기 하나뿐이다.
  - `GameData`에 더하는 것:
    - `themes: dict[str, dict]`: `location_themes.csv`의 행 그대로, Name을 키로
    - `tile_models: dict[str, str]`: `TERRAIN`의 각 기호 → 그 Name 행의 `BaseExportName`
    - `texts: dict[str, str]`: TID → EN. `texts_patch.csv`가 `texts.csv`를 이긴다. 두 파일이 없으면 빈 dict다(단위 테스트 데이터용).
    - `zone_grid(map_key: str) -> list[str] | None` = `maps[f"{map_key}_TileThemeData"]`
    - `display_name(event_id: int) -> str | None`: TID의 EN 문구
    - `disabled(event_id: int) -> bool`: `Disabled` 칸을 대소문자 무시로 `"true"`와 비교
  - `layout()` 결과에 `location`(그 행 전체, `TileTheme1`~`4` 포함)을 더한다.
  - CLI `python3 -B scripts/layout.py grids --data DIR --out grids.json` → `{"<Map 키>": {"rows": [...], "events": [{"id", "theme", "mode", "disabled", "bg": [r, g, b]}]}}`. `bg`는 그 테마의 `MapPreviewBGColor`다(Task 12가 동점을 바닥색으로 가른다). `_TileThemeData` 키는 뺀다.
  - `fixtures.write_tables(directory, *, maps, locations, themes=None, tiles=None, variations=None, spawns=(), metadata=None, texts=None) -> Path`와 `fixtures.game_data(directory, **kw) -> GameData`. 지금 `LayoutTest.fixture`를 여기로 옮긴다. `locations`와 `themes`는 열 이름 → 값 dict의 목록이다. `themes`의 열은 `Name`, `TileSetPrefix`와 `location_themes.csv`의 `MapPreview*` 열 전부(BGColor 3개, SkyColor 3개, GemGrabSpawnHoleExportName, BallExportName, Goal1ExportName, Goal2ExportName, SafeExportName, CNOverrides)다. dict에 없는 열은 빈 문자열로 채운다. `locations`도 `Name`, `Disabled`, `TID`, `LocationTheme`, `GameModeVariation`, `Map`, `TileTheme1`~`4`를 같은 방식으로 채운다. `tiles` 기본값은 `TERRAIN`의 모든 기호다. 기능 플래그는 `TRUE_TILE_FLAGS`·`TILE_VALUES`에서 만들어 `changed-tile`이 나지 않게 한다. `BaseExportName`은 시험용 이름으로 둔다: `M→wall1`, `X→wall2`, `T→themed`, `Y→crate`, `C→barrel`, `F→bush`, `B→fragile`, `I→indestructible`, `W→water_tile`, `N→fence_tile`, `E→indestructible_fence_tile`, `o→bouncer_tile`, `S→snow_tile`, `q→ice_tile`.

지우는 것: `CENTER_SOURCES`, `center_anchors`를 읽는 코드, `check_objectives`, `assign_objective_teams`, `missing-objective` 이슈, basket-side와 5대5 preview-anchor 객체. 목표물이 있는지는 이제 장면의 원인(`no8:*`, `goal_*`, `payload`, `ctf`)이 다룬다. 스폰 수 검사는 그림과 관계없어 버린다(내 판단).

남기는 이슈: `unknown-mode`, `mode-mismatch`, `changed-tile`, `unknown-tile`, `unknown-metadata`, `unverified-objective`. Task 8·9가 이들을 `blocked`나 원인으로 옮긴다. `check_objectives`를 지우면 PaintBall의 `unverified-objective`(칠하기 영역 c)는 더 나오지 않는다. 남는 `unverified-objective`는 `add_marker`의 Takedown '8'과 RoboRumble '5'뿐이다.

- [ ] **Step 1: 테스트를 고친다**

지우는 테스트:
- `test_implicit_center_has_evidence_and_unlocated_baskets_need_review`
- `test_two_team_objectives_use_separate_spawn_sides`
- `test_5v5_preview_anchor_is_grid_specific_and_never_overrides_a_ball`
- `test_reviewed_basket_court_has_markings_and_retains_moving_hoop_uncertainty`
- `test_required_team_anchors_do_not_cancel_each_other_out`
- 그 밖에 `missing-objective`를 단언하는 줄
- `test_unverified_paint_regions_remain_in_metadata_without_coloring_the_ground`의 `unverified-objective` 개수 단언 줄. 메타데이터와 `unknown-metadata` 단언은 남긴다.

새 테스트:
- `test_event_rows_skip_blank_names`: Name `["A", "", "B"]` → `{15000000: A, 15000001: B}`
- `test_zone_grid_reads_the_tile_theme_data_entry`
- `test_display_name_prefers_the_patch`
- `test_disabled_ignores_case`: `"true"`, `"TRUE"`, `""` → True, True, False
- `test_grids_dump_lists_events_per_map`: 이벤트마다 `disabled`와 `bg`가 있다
- `test_center_anchor_file_is_not_read`: `references/center-anchors.json`이 없어도 `GameData`가 만들어진다.

- [ ] **Step 2: 실패를 확인한다**

Run: `cd .claude/skills/map-render/scripts && python3 -B -m unittest test_layout -v`
Expected: 새 테스트가 FAIL

- [ ] **Step 3: `layout.py`와 `fixtures.py`를 고치고 `center-anchors.json`을 지운다**

`texts.csv` 형식은 `"TID","EN"` 머리 다음에 `"string","string"` 타입 행이 온다(2026-11-25 확인). `table()`로 그대로 읽힌다.

- [ ] **Step 4: 통과를 확인한다**

Run: `cd .claude/skills/map-render/scripts && python3 -B -m unittest -v`
Expected: PASS. 옛 `make_maps` 테스트도 통과해야 한다. `missing-objective`에 기대던 단언이 있으면 이 태스크에서 함께 지운다.

- [ ] **Step 5: 커밋한다**

```bash
git add -A .claude/skills/map-render/scripts/layout.py .claude/skills/map-render/scripts/test_layout.py .claude/skills/map-render/scripts/fixtures.py .claude/skills/map-render/scripts/test_make_maps.py .claude/skills/map-render/references/center-anchors.json
git commit -m "refactor(skills): 격자 판독에서 가운데 앵커와 목표물 수 검사를 빼고 영역·이름·비활성을 읽는다"
```

---

### Task 7: 합성 핵심 compose.cjs

**Files:**
- Create: `scripts/compose.cjs`, `tests/compose.test.cjs`

**Interfaces:**
- Consumes: `atlas.cjs`의 `atlasPixels`, `rgbaSha256`
- Produces (CommonJS):
  - `loadLibrary(path) -> L`: JSON에 `_cache: Map`을 붙인다.
  - `loadAtlas(sharp, path, expectedSha256 = null) -> Promise<{w, h, data}>`: 해시가 다르면 throw.
  - `flatten(L, name, frame = 0) -> cmd[] | null`
    - `cmd = {tex, v: [[x, y, u, v]], mul: [r, g, b, a], add: [r, g, b], blend: 0 | 3 | 8}`. `mul`은 0..1, `add`는 0..255.
    - 반환 배열에 `textFields` 속성(건너뛴 글상자 자식 수)을 붙인다.
    - 모든 무비클립이 `frame mod 그 클립의 프레임 수`를 쓴다.
    - 모양도 무비클립도 글상자도 아닌 자식 id는 `Error("Unknown child id …")`다.
  - `bounds(cmds, m) -> [x0, y0, x1, y1]`(단위)
  - `newCanvas(W, H) -> {W, H, data: Float32Array}`
  - `render(L, atlas, scene, {canvas, ox, oy, unitX = 20, unitY = 20, floor = true, alternative = null}) -> {canvas, items}`
    - `items[i] = {blend8: bool, ctOverflowPx: number, textFields: number, bounds: [x0, y0, x1, y1] | null}`. `scene.items[i]`와 짝을 이룬다.
    - `alternative`는 `null`, `"clip_right"`(x > w·20 단위를 그리지 않음), `"clip_bottom"`(y > h·20), `"ct_clamp"`(프래그먼트 rgb를 255·a로 자름), `"blend8"`(섞기 8을 0으로) 중 하나다.
  - `toRGBA8(canvas) -> Buffer`, `toRGB8(canvas, bg) -> Buffer`, `canvasFromRGB(rgb, W, H, x0, y0, CW, CH) -> canvas`

시제품 `core.cjs`를 옮기되 틀린 변형 옵션은 모두 버린다: `sample`, `alpha`, `ct`, `strip`, `blend`, `clamp`, `shadow`, `frameMode`, `cmdFilter`, `only`, `skip`, `overflowMask`, `autoMargin`. 바꾸는 점은 다음과 같다.
- **채우기 규칙:** 위·왼쪽 규칙이다. 화소 중심이 변 위에 정확히 놓이면, 그 변이 위 변(가로 변이고 안쪽이 아래)이거나 왼쪽 변(안쪽이 오른쪽)일 때만 칠한다. 삼각형의 방향에 맞춰 정규화한 변 함수로 구현한다. 그러면 띠가 공유하는 대각선도 화소를 정확히 한 번만 칠한다.
- **바닥:** 숫자는 `palette[k]`의 체커, `'o'`는 바다, `'x'`는 칠하지 않음이다. 바닥 경계는 시제품처럼 화소 중심이 든 칸으로 정한다.
- `fill` 항목은 시제품처럼 바닥이 켜져 있을 때 그 칸을 불투명하게 칠한다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

작은 아틀라스(Uint8Array RGBA)와 라이브러리 객체를 테스트 안에서 만든다. 수치는 허용 오차 1e-3으로 본다.

```js
test('blend formulas on an opaque floor', () => {
  // 캔버스 C=(200,100,50) A=1, 텍셀 곱해진 (60,30,0,102) → a=0.4, src=(60,30,0)
  // 섞기 0 → (180, 90, 30, 1); 섞기 3 → (167.0588, 71.7647, 30, 1); 섞기 8 → (255, 130, 50, 1)
});
test('a shadow over transparency stays as alpha 0.2 black', () => { /* 텍셀 (0,0,0,51), 섞기 3, 빈 캔버스 → rgb 0, A 0.2 */ });
test('colour transform multiplies then adds, scaled by alpha', () => { /* T=(100,0,0,255), mul (0.5,1,1,0.5), add (20,0,0) → C.r 35, A 0.5 */ });
test('fragments are not clamped to 255·a', () => { /* T=(51,0,0,51), add (255,0,0), 빈 캔버스 → C.r 102, A 0.2, items[0].ctOverflowPx > 0 */ });
test('canvas channels clamp to 0..255 after each operation', () => { /* 섞기 8 경우의 r 255 */ });
test('a six-point command draws as a strip', () => { /* (i, i+1, i+2) 삼각형 4개의 덮인 화소 수 */ });
test('top-left fill rule draws shared edges once', () => {
  // 꼭짓점이 화소 중심에 놓인 띠 (0.5,0.5),(3.5,0.5),(0.5,3.5),(3.5,3.5)
  // → 덮인 화소는 x 0..2, y 0..2의 9개이고 각 화소를 정확히 한 번 칠한다(공유 대각선 위 (2,1)·(1,2) 포함)
});
test('floor checker uses round(BG×242/255) on even cells', () => { /* bg (100,50,0) → (0,0) (95,47,0), (1,0) (100,50,0), 'x'는 A 0 */ });
test('an ocean fill covers the shadow of the row above', () => {});
test('flatten composes matrices parent×child and one colour layer', () => {});
test('a child blend of 0 inherits the parent blend', () => {});
test('frames use t mod each clip frame count', () => {});
test('unknown child id throws, a text field child is skipped and counted', () => {});
test('toRGBA8 unpremultiplies with rounding and leaves alpha 0 black', () => {});
test('loadAtlas refuses a pixel hash that differs', async () => { /* sharp로 임시 PNG를 써서 */ });
test('each alternative switches exactly its rule', () => { /* clip_right, clip_bottom, ct_clamp, blend8 */ });
```

- [ ] **Step 2: 실패를 확인한다**

Run: `node --test .claude/skills/map-render/tests/compose.test.cjs`
Expected: FAIL(`compose.cjs` 없음)

- [ ] **Step 3: `compose.cjs`를 구현한다**

- [ ] **Step 4: 통과를 확인한다**

Run: `node --test .claude/skills/map-render/tests/compose.test.cjs`
Expected: PASS

- [ ] **Step 5: 커밋한다**

```bash
git add .claude/skills/map-render/scripts/compose.cjs .claude/skills/map-render/tests/compose.test.cjs
git commit -m "feat(skills): 게임 미리보기의 섞기와 위·왼쪽 채우기로 합성하는 핵심을 둔다"
```

---

### Task 8: 장면 — 지형·바닥·경기장 밖

**Files:**
- Create: `scripts/scene.py`, `scripts/test_scene.py`
- Modify: `scripts/fixtures.py`(`library_index`)

**Interfaces:**
- Consumes: `layout.GameData`, `rules.load_rules`, `approvals.decision_fingerprint`, `sc2.export_frames`, `sc2.empty_exports`
- Produces:
  - 라이브러리 색인 `index = {"names": set[str], "frames": dict[str, int], "empty": set[str], "tinted": set[str]}`
    - `tinted`: 착색 물 세트의 접두어다. `{p}water_tile_mid_1`을 그리는 경로에 RGB가 항등이 아닌 색 변환이 있는 접두어 `p`를 모은다. `ob_tinted`를 이것으로 판정한다(classify의 `water_tinted` 대신).
  - `library_index(library: dict) -> dict`(scene.py)와 `fixtures.library_index(names, frames=None, empty=(), tinted=())`
  - `build_scene(event: dict, data: GameData, index: dict, *, previous: dict | None = None, alternative: str | None = None) -> dict`
    - `event`는 등록 목록의 행 `{"id", "modeId", "mapName"}`이다.
    - 이벤트 행이나 그 `Map`이 없으면 `KeyError`를 낸다. 부르는 쪽이 `waiting-data`인지 `blocked`인지 정한다.
    - `previous`는 직전 실행의 같은 id 장면이다.
  - `build_from_layout(layout: dict, data: GameData, index: dict, *, event: dict | None = None, previous=None, alternative=None) -> dict`: `build_scene`과 `board.py`가 함께 쓴다.
  - `add_hit(scene: dict, cause: str, group: str, decision: dict, cell: tuple[int, int] | None = None) -> None`
  - `FRAMES: dict[str, int]` = `{"bouncer_tile_mid_1": 6, "iceisland_fragile_mid_1": 5, "snowtel_fragile_mid_1": 0}`. snowtel 값은 Task 12가 잰다. 이 이름이 70.648 라이브러리에 없으면 멈추고 보고한다.

**blocked:**
- layout 이슈 `unknown-mode`, `mode-mismatch`, `changed-tile`
- `map-name-mismatch`: `normalize(data.display_name(id)) != normalize(event["mapName"])`일 때다. `normalize`는 casefold 후 영숫자만 남긴다. TID에 EN 문구가 없어도 여기에 넣는다.
- `map-key-changed`: `previous`가 있고 `previous["map"] != layout["map"]`일 때
- `missing-art`: 고른 이름이 색인에 없을 때. reason에 기호·좌표·이름을 넣는다.

**지형 규칙.** 이 표가 기준이다. 원인을 거는 조건은 `classify.py`의 같은 원인 줄(대략 180~340줄)을 옮기되, 이 표와 다르면 표를 따른다. 칸의 세트 접두어 `P(x, y)`는 영역이 있으면 그 영역 테마의 접두어다.

| 기호 | 그림 | 원인 |
|---|---|---|
| 이름 있는 지형 M X T Y C F R B I o 등 | `P+Base+"_mid_1"`, 없으면 `Base+"_mid_1"` | 접두어 세트가 무접두 그림을 쓰면 `fallback:{N,T,B,a,Y,C}`. tropicalisland_의 Y·C는 `fallback:YC-tropical`, 그 밖은 `fallback:other`. W·I·o의 무접두 대체는 확인이라 걸지 않는다 |
| W N E S q | 시제품 `blob`, 지도 밖 = 같은 칸 | 아래 "이어지는 타일" |
| D | 그리지 않음 | 접두어 없는 세트는 `D_default`. 화면 있는 5세트(iceisland_, puzzleworld_, snowtel_, loveswamp_, tropicalisland_)는 걸지 않는다. Mortuary 계열·Mine·MineTrainTracks 테마는 `D_cn_unscreened`, 그 밖의 접두어 세트는 `D_prefixed_other` |
| È É Ê Ë V | 그리지 않음 | ob 칸이면 `ob_sea`, 아니면 `empty_art`(classify 그대로) |
| J | 칠하지 않음(`floor` `'x'`). 둘러싸인 J도 같다 | 둘러싸인 J 칸마다 `J_enclosed` |
| w z x v | `speedup_tile`, `slowdown_tile`, `poison_tile`, `damage_tile` | `tile3d:{w,z,x,v}` |
| a | 조각마다 `{P}rope_fence_{조각}`. 칸마다 `pole`, 오른쪽 이웃이 a면 `horizontal`, 위 이웃이 a면 `vertical`도 놓는다(`rope_fence_pole_horizontal` 같은 이름은 없다). 세트에 그 조각이 없으면 조각 단위로 무접두 `rope_fence_{조각}`을 쓴다(예: candystand_의 horizontal·vertical) | `rope_rule`. 무접두 조각을 쓰면 `fallback:a` |
| b(페이로드 모드 밖) | `default_track_straight`·`corner`를 시제품 `ROT`로 돌림 | hub_ 밖이면 `track_nonhub` |
| ob 칸 | 행 순서에 `__ocean__` fill 항목을 넣고 그 위에 E만 | `ob_sea`(맵마다 한 번). 착색 물 세트면 `ob_tinted`, 섬 테마가 아니면 `ob_nonisland` |
| 세트에서 고른 이름이 `index["empty"]`에 있음 | 그리지 않음 | `empty_art` |

**이어지는 타일:**
- 물(W)
  - 접미어가 세트에 없으면 "가장 가까운 접미어"를 고르고 `how="nearest"`로 둔다. `water_missing_suffix`, 결정 `{"missing": 접미어, "use": 이름}`.
  - 가까운 순서: 모서리 숫자를 왼쪽부터 하나씩 뺀다(`c24` → `c4` → `c2`). 그다음 둘씩 빼고, 그다음 변 부분만 쓰고, 마지막에 `mid`다.
  - x == 0과 x == w−1인 칸은 `water_edge_lr`, 묶음 `left`·`right`, 결정 `{"outside": "same"}`. 위·아래 변은 확인이라 걸지 않는다.
- 울타리(N·E)
  - classify의 조건을 옮긴다: `fence_blob`, `fence_missing_mid`(같은 세트 mid_1), `fence_mid_vs_bot`, `fence_variant_bot`, `fence_edge_lr`, `fence_edge_tb`(묶음 `top`·`bottom`), `fence_edge_isolated`
  - classify의 `cls_of` 비교(화소 묶음 비교, 설계가 쓰지 말라고 한 vclass 자료)는 "고른 이름(세트+접미어+번호)이 다르면 갈림"으로 바꾼다. 설계 5절의 "원인이 걸렸다 = 그 규칙이 이름을 정한 칸"이다. classify의 `conn_sets`·`mid_sets`는 색인 `names`에서 구한다. `voc`(E_midonly 판정)는 색인 `names`에서 `{sp}{base}_{접미어}_{n}` 꼴 이름의 접미어 집합으로 구한다.
  - classify 320~326줄의 일반 지형 "mid 변형" 분기도 같은 이름 기준으로 옮긴다. 세트에 `{P}{base}_mid_N`이 둘 이상 있는데 `mid_1`을 골랐으면 `fence_variant_bot`을 건다. 묶음은 접두어, 결정은 `{"base", "use": "mid_1", "variants": [정렬한 N들]}`이다. 이름 기준이라 시제품보다 걸리는 맵이 늘 수 있다. 설계 5절이 받아들인 대가다. Task 16이 원인별 맵 수를 보고한다.
  - E만 해당: `E_default_noart`, `E_midonly`, `E_typo_bot1`. 세트에 E 그림이 없으면 base를 `fence_tile`로 바꿔 같은 blob 접미어를 쓴다(`fence_tile_{suf}_1`, 없으면 `fence_tile_mid_1`). `how`는 `unprefixed`·`unprefixed-mid`이고 원인은 `E_default_noart`다. `blocked`가 되지 않는다.
- S·q가 변에 닿으면 `edge_unlisted`, 묶음 `"{기호}:{변}"`, 결정 `{"outside": "same"}`

**그 밖의 원인:**
- 대형 쇼다운: `LS_zone_map`(맵마다 한 번), `LS_zone_colour`(맵마다 한 번)
- `fallback_regressed`: `previous`에서 같은 (x, y, code)의 `how`가 `own`이었는데 지금은 아닐 때다. 결정 `{"code", "from": 직전 이름, "to": 지금 이름}`, 묶음은 접두어.
- 전역 `order_same_row`: 항목이 하나라도 있는 장면마다 한 번, 결정 `{"order": "west-to-east"}`
- 사소한 `checker_pm1`: 바닥이 있는 장면마다 한 번. `frame_17x33`: classify 조건 그대로.
- layout의 `unknown-tile`은 Task 9의 규칙(`mode_obj`, `box4_trio`, `sd6`, `respawn67_unscreened`, `spawn_*`, `Q`, '(' 등)이 다루지 않는 칸만 `unknown_symbol`이다. 묶음 `"{모드}:{기호}"`, 결정 `{"code", "mode", "draw": "none"}`이고 그리지 않는다. 이 태스크에서는 지형 기호만 다루고, 나머지는 Task 9가 그 규칙을 먼저 본 뒤 남은 것을 `unknown_symbol`로 둔다.

**대안(`alternative` 인자):**
- `water_edge_lr`: 좌우 변의 지도 밖을 다른 칸으로 본다.
- `fence_edge_tb`, `fence_edge_isolated`: 울타리의 해당 변을 다른 칸으로 본다.
- `J_enclosed`: 둘러싸인 J를 바닥 체커로 칠한다.
- `order_same_row`: 같은 행을 동→서로 그린다.
- `fence_mid_vs_bot`: 해당 칸에 `bot_1`을 쓴다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

`fixtures.game_data`와 `fixtures.library_index`로 작은 맵을 만든다.

```python
def test_names_use_the_set_then_the_unprefixed_art(self):
    scene = build(rows=["MY"], prefix="hub_", names={"hub_wall1_mid_1", "crate_mid_1"})
    self.assertEqual([(i["name"], i["how"]) for i in scene["items"]], [("hub_wall1_mid_1", "own"), ("crate_mid_1", "unprefixed")])
    self.assertIn(("fallback:Y", "Y"), {(h["cause"], h["group"]) for h in scene["hits"]})

def test_water_blob_treats_outside_as_the_same_cell(self):
    scene = build(rows=["WW.", "WW."], prefix="", names=WATER_NAMES)
    self.assertEqual(name_at(scene, 0, 0), "water_tile_mid_1")
    self.assertEqual(name_at(scene, 1, 0), "water_tile_right_1")

def test_water_on_the_left_and_right_edges_records_each_side(self): ...   # 묶음 {"left", "right"}, cells 좌표
def test_missing_water_suffix_uses_the_nearest(self): ...               # 세트에 c4만 → c24 칸이 c4, how "nearest"
def test_fence_missing_suffix_uses_the_set_mid(self): ...
def test_enclosed_j_is_transparent_and_recorded(self): ...               # floor 'x', J_enclosed 칸
def test_ob_cells_are_opaque_sea_in_row_order_with_only_E(self):
    # 메타데이터 ob: (1,0) 'M', (2,0) 'E' → 항목 순서: (0,0) 지형, (1,0) ocean, (2,0) ocean, (2,0) E. (1,0)의 M은 그리지 않는다
    # scene["names"]에 "__ocean__"이 없다
def test_rope_pieces_fall_back_one_by_one(self): ...                    # 세트에 pole만 → pole은 세트, horizontal·vertical은 무접두, fallback:a
def test_fence_bot_variants_hit_fence_variant_bot(self): ...            # 세트에 bot_1·bot_2 → bot 칸에 걸림, 묶음은 접두어
def test_fence_mid_fallback_next_to_bot_hits_fence_mid_vs_bot(self): ...
def test_fence_on_top_edge_records_fence_edge_tb_with_its_side(self): ...  # 묶음 "top"
def test_fence_on_left_edge_is_fence_edge_lr(self): ...
def test_isolated_edge_fence_is_fence_edge_isolated(self): ...
def test_E_set_with_only_mid_is_E_midonly(self): ...
def test_E_without_bot_1_is_E_typo_bot1(self): ...
def test_terrain_mid_variants_hit_fence_variant_bot(self): ...          # 세트에 wall1_mid_1·wall1_mid_2 → 결정 variants [1, 2]
def test_missing_solid_fence_art_uses_the_default_fence(self): ...      # 세트에 E 없음 → fence_tile_{suf}_1, how unprefixed, E_default_noart, blocked 없음
def test_tinted_water_sets_mark_ob_tinted(self): ...                    # index tinted={"p_"} → ob_tinted
def test_large_showdown_zones_use_their_theme_prefix_and_floor(self): ...  # palette 2개, floor 숫자, 칸별 접두어, LS_zone_map·LS_zone_colour
def test_unprefixed_d_is_not_drawn_and_recorded(self): ...
def test_3d_tiles_and_rope(self): ...
def test_regressed_fallback_is_unknown(self): ...
def test_order_same_row_is_recorded_on_every_scene_with_items(self): ...
def test_alternative_changes_only_its_rule(self): ...                   # subTest: water_edge_lr, fence_edge_tb, fence_edge_isolated, fence_mid_vs_bot, J_enclosed, order_same_row. 해당 칸만 다르다
def test_a_chosen_name_missing_from_the_library_blocks(self): ...
def test_service_name_mismatch_blocks(self): ...
def test_every_emitted_cause_is_in_the_rules_table(self): ...           # 위 픽스처들의 원인 ⊂ load_rules()
```

- [ ] **Step 2: 실패를 확인한다**

Run: `cd .claude/skills/map-render/scripts && python3 -B -m unittest test_scene -v`
Expected: FAIL(`scene` 없음)

- [ ] **Step 3: `scene.py`의 지형 부분을 구현한다**

시제품 `scene.py`의 `blob`, `pick_conn`, `ROT`, ob 처리를 출발점으로 쓴다. 시제품과 다른 점은 다섯이다.
- 둘러싸인 J는 투명이다.
- 원인을 모은다.
- 이름이 없으면 건너뛰지 않고 `blocked`에 넣는다.
- 세트에 E가 없으면 기본 울타리로 그린다(위).
- 로프는 조각 단위로 대체한다.

- [ ] **Step 4: 통과를 확인한다**

Run: `cd .claude/skills/map-render/scripts && python3 -B -m unittest test_scene -v`
Expected: PASS

- [ ] **Step 5: 커밋한다**

```bash
git add .claude/skills/map-render/scripts/scene.py .claude/skills/map-render/scripts/test_scene.py .claude/skills/map-render/scripts/fixtures.py
git commit -m "feat(skills): 게임 그림 이름으로 지형 장면을 만들고 원인을 모은다"
```

---

### Task 9: 장면 — 목표물·스폰·골대·모드와 놓을 수 있는 이름

**Files:**
- Modify: `scripts/scene.py`, `scripts/test_scene.py`, `scripts/fixtures.py`(필요한 테마·맵 픽스처)

**Interfaces:**
- Consumes: Task 8의 `build_from_layout`, `add_hit`, `FRAMES`
- Produces:
  - `event_from_data(data: GameData, event_id: int) -> dict`: 등록 밖 이벤트(화면 21의 15001389 등)의 `{"id", "modeId", "mapName"}`을 데이터로 만든다. `modeId`는 `game_mode_variations`의 `Variation`, `mapName`은 `display_name`이다.
  - `placeables(data: GameData, index: dict) -> dict` = `{"cell": [{"name", "m", "footprint": [fw, fh]}], "absolute": [{"name", "m", "sizes": [[w, h], …]}], "sizes": [[w, h], …]}`
    - `cell`: 모든 테마 행과 모든 기호에 대해 장면 규칙이 놓을 수 있는 이름이다. `m`은 기준 칸 원점에 대한 이동이고, `footprint`는 그 그림이 차지하는 칸 수다(텔레포트·점프대·회복 발판은 2×2).
    - `absolute`: 고정 단위 위치에 놓는 이름이다. 3대3 골대, 5대5 골대, 5대5 가운데 공, 농구 다섯 항목이 여기에 든다. `sizes`는 그 위치를 쓰는 모드의 `locations` 행들이 가리키는 격자 크기다. 70.648에서 5대5는 60×60, 농구는 21×33이다. Task 10은 absolute 넘침을 이 크기에만 적용한다.
    - 맵 가운데에 놓는 것은 `cell`로 둔다.
    - `sizes`: `maps.csv`의 모든 격자 크기(`_TileThemeData` 제외)
  - CLI
    - `python3 -B scripts/scene.py scene --data DIR --library LIB --id N --out scene.json`(`event_from_data`로)
    - `python3 -B scripts/scene.py placeables --data DIR --library LIB --out placeables.json`

**목표물과 표식.** 위치는 `m`의 (tx, ty) 단위다. 원인 조건은 `classify.py`의 같은 원인 줄(대략 340~510줄)을 옮긴다.

| 대상 | 그림 | (tx, ty) | 원인 |
|---|---|---|---|
| 두 팀 스폰(`TeamCount` 2, BigGame 제외) | '1'은 `icon_hud_spawn_team`, '2'는 `icon_hud_spawn_enemy` | (x·20, y·20) | 없음 |
| 쇼다운 스폰(Showdown, DuoShowdown) | `icon_hud_spawn_neutral`. Showdown은 '1', DuoShowdown은 '2'만 | (x·20, y·20) | 없음 |
| 트리오 쇼다운 스폰 | `icon_hud_spawn_neutral`을 '3'에만 | (x·20, y·20) | `spawn_trio` |
| 개인전 스폰(Takedown, Extraction, DeathmatchFFA, LoadedShowdown, LargeShowdown, LargeShowdownDuo) | `icon_hud_spawn_neutral`을 `TeamSize` 글자에만 | (x·20, y·20) | `spawn_ffa`(묶음 모드) |
| PvE 스폰(BigGame, BossFight, RoboRumble) | '1'은 `icon_hud_spawn_team`, '2'는 그리지 않음(보스 아이콘의 위치 근거가 없다, 내 판단) | (x·20, y·20) | `spawn_pve`, 결정 `{"draw": "none", "codes": ["2"]}` |
| 젬 구멍 '8'(GemGrab, GemGrab5v5) | 테마 `MapPreviewGemGrabSpawnHoleExportName`, 비었으면 `spawn_hole` | (x·20+10, y·20+10) | GemGrab5v5는 `gem_5v5` |
| 바운티 별 '8' | `icon_hud_bounty` | (x·20, y·20) | 없음 |
| 공·퍽 '8'(BrawlBall, BrawlBall5v5, AirHockey) | 테마 `MapPreviewBallExportName`, 비었으면 `icon_hud_brawl_ball` | (x·20, y·20) | 없음 |
| 5대5 가운데 공('8' 없는 BrawlBall5v5) | `icon_hud_brawl_ball` | (590, 590) | `ball_5v5` |
| 핫존 '8' | `icon_hotzone` | (x·20+10, y·20−2) | `hotzone` |
| 하이스트 금고 '8' | 테마 `MapPreviewSafeExportName`, 비었으면 `heist_safe`. 프레임 0 | (x·20, y·20) | `heist_safe`, 묶음 모드, 결정 `{"name", "offset": [0, 0], "frame": 0}` |
| '8' 없는 젬·바운티·볼 | 위의 그림을 맵 가운데 칸 (w//2, h//2)에 | 그 칸의 규칙대로 | `no8:GemGrab`·`no8:Bounty`·`no8:BrawlBall` |
| 발리 | `icon_hud_volleyball`을 가운데 칸에 | (cx·20, cy·20) | `volley` |
| 페인트볼 공 '8'(PaintBall) | 테마 `MapPreviewBallExportName` | (x·20, y·20) | `paintball_ball`(classify 430·431줄) |
| 그 밖의 모드의 '8'과 'g' '5' '<' '>' '+' '-' '9' '!' '?' | 그리지 않음 | | `mode_obj`, 묶음 모드(classify 436~438줄) |
| 텔레포트 c d e f | `teleport_1`·`teleport_2`·`teleport_3`·`teleport_4` | ((x+1)·20, (y+1)·20) | c·f는 `teleport_cf`, d·e는 `teleport_de`(묶음은 글자) |
| 점프대 K U H P L O G Z | `springboard_up`, `_top_right`, `_right`, `_bottom_right`, `_down`, `_bottom_left`, `_left`, `_top_left` | ((x+1)·20, (y+1)·20) | `springboard` |
| 회복 발판 y | `healing_tile`, footprint 2×2(텔레포트와 같은 꼴, 근거 없는 선택, 내 판단) | ((x+1)·20, (y+1)·20) | `healing`, 결정 `{"name": "healing_tile", "offset": [20, 20]}`. 추론(화면 없음)이라 승인 전까지 막힌다 |
| 3대3 골대(BrawlBall, AirHockey) | 테마 Goal1(빨강), Goal2(파랑) | (120, 40), (120, 600) | Goal1 이름에 `football`이 없으면 `goal_art_unscreened`(묶음은 `"{Goal1}/{Goal2}"`). 6·7 칸의 행 집합이 `[0, h−1]`이 아니면 `goal_pos_ambiguous`(묶음은 맵) |
| 5대5 골대(BrawlBall5v5) | Goal2(파랑), Goal1(빨강) | (260, 420), (920, 420) | 위치는 확인이다. 6·7 칸의 열 집합이 `[10, 49]`가 아니면 `goal_pos_ambiguous`(묶음은 맵) |
| 농구(BasketBrawl 21×33) | 모드가 테마 열을 이긴다. `basketball_line_blue`, `basketball_hoop_blue`, `icon_hud_basketball`, `basketball_hoop_red`, `basketball_line_red` | (0, 330), (20, 330), (200, 330), (400, 330), (420, 330). 모두 절대 단위 위치이고 21×33에서만 쓴다(classify 427줄, 화면 5) | 확인이라 걸지 않음. 21×33이 아닌 BasketBrawl은 `mode_obj` |
| 페이로드 b | 트랙을 경로 순서로 반으로 나눈다. '1' 스폰에 가까운 끝 쪽 절반은 `payload_track_{straight,corner}_blue`, 나머지는 `_red`. 끝 칸은 이웃 쪽으로 돌린 `default_track_end_cap`. 반이 정확히 갈리지 않으면 가운데 칸은 파랑. '8'(카트)은 그리지 않음 | 칸 | `payload`(묶음 모드), 결정에 `"cart": "none"`을 넣는다 |
| CTF | 그리지 않음 | | `ctf`, 결정 `{"draw": "none", "codes": […]}` |
| 모드 전용 표식(classify의 `mode_obj` 모드들, '(' 포함) | 그리지 않음 | | `mode_obj`, 묶음 모드 |
| 메타데이터 t·c | 그리지 않음. classify 460·461줄처럼 메타데이터 키에서 바로 건다 | | `meta_t`, `meta_c` |
| '3'·'4'·'6'·'7'과 Q | 그리지 않음(classify 376~392·454줄의 분기) | | `sd6`, `box4_trio`, `respawn67_unscreened`, `mode_obj`, `Q`(결정 `{"draw": "none", "codes": ["Q"]}`) |

- 페이로드의 경로 절반 규칙과 가운데 칸 처리는 내 판단이다.
- 원인의 우선순위: 위 표의 규칙이 다루는 (모드, 기호)나 메타데이터 키에는 `unknown_symbol`·`unknown_metadata`를 걸지 않는다. 한 칸에 막는 원인이 둘 생기지 않게 하기 위해서다.
- layout 이슈 옮기기:
  - 지형이 아니고 위 표의 어느 규칙에도 들지 않는 `unknown-tile` → `unknown_symbol`
  - 위 표가 다루지 않는 메타데이터 키의 `unknown-metadata` → `unknown_metadata`(묶음은 id 문자열)
  - `unverified-objective`: Takedown의 '8', RoboRumble의 '5'는 `mode_obj`. PaintBall의 c는 이슈로 오지 않는다(Task 6이 `check_objectives`를 지움). 표의 메타데이터 행이 `meta_c`를 직접 건다.
- 테마 열이 가리키는 이름이 색인에 없으면 `blocked` `missing-art`다. reason에 열 이름과 값을 넣는다. 쓰는 세트의 전용 이름이 하나도 없을 때도 멈춘다.
- 여러 프레임: `index["frames"][name] > 1`인 항목은 `frame = FRAMES.get(name, 0)`이고 `multiframe`을 건다. 묶음 `*`, 결정 `{"name", "frame"}`.
- 그리는 순서: 지형(행 우선) 뒤에 `object`를 행 우선으로 두고 골대(`goal`)를 맨 끝에 둔다. `tiles.csv`의 `SortOffset`은 쓰지 않는다. 전역 `order_obj_tile`은 object·goal이 있는 장면마다 한 번이다. 대안 `order_obj_tile`은 object를 행 순서 안에 섞는다.
- 대안 `teleport_de`는 d와 e의 그림을 바꾼다. 대안 `no8:*`는 그 목표물을 그리지 않는다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```python
def test_objective_positions(self):
    cases = [("GemGrab", "8", "hub_spawn_hole", (20 * 3 + 10, 20 * 4 + 10)), ("KingOfHill", "8", "icon_hotzone", (70, 78)),
             ("Bounty", "8", "icon_hud_bounty", (60, 80)), ("Heist", "8", "minicity_heist_safe", (60, 80))]
    for mode, code, name, (tx, ty) in cases:
        with self.subTest(mode):
            item = only_object(build(rows=grid_with(code, 3, 4), mode=mode, theme=THEME))
            self.assertEqual((item["name"], item["m"][4:]), (name, [tx, ty]))

def test_teleports_and_springboards_sit_on_the_next_cell(self):
    # 'c' (3,4) → teleport_1 (80, 100); 'P' (3,4) → springboard_bottom_right (80, 100)

def test_3v3_and_5v5_goals(self):
    # BrawlBall → 끝의 두 항목이 Goal1 (120,40), Goal2 (120,600). BrawlBall5v5 → Goal2 (260,420), Goal1 (920,420)

def test_5v5_without_8_has_a_centre_ball(self):   # (590, 590) icon_hud_brawl_ball, 원인 ball_5v5
def test_5v5_goal_columns_other_than_10_and_49_are_ambiguous(self): ...   # 6·7 열 [11, 48] → goal_pos_ambiguous
def test_basket_brawl_places_the_five_court_items(self):
    # 21×33 BasketBrawl → 이름과 m[4:]가 (basketball_line_blue, [0, 330]), (basketball_hoop_blue, [20, 330]),
    # (icon_hud_basketball, [200, 330]), (basketball_hoop_red, [400, 330]), (basketball_line_red, [420, 330])
def test_objects_follow_all_tiles_and_goals_come_last(self): ...
def test_showdown_draws_only_its_own_letter(self): ...  # "123": Showdown '1', DuoShowdown '2', TrioShowdown '3' + spawn_trio
def test_solo_and_pve_spawns(self): ...  # DeathmatchFFA(TeamSize 1) → '1'만 neutral + spawn_ffa; BossFight → '1' team, '2' 없음 + spawn_pve
def test_healing_pad_sits_on_the_next_cell(self): ...  # 'y' (3,4) → healing_tile (80, 100), 결정 offset [20, 20]
def test_rule_causes_win_over_unknown_symbol(self): ...  # Takedown '4', Arena 밖 '(', Deathmatch5v5 '6'·'7', TagTeam t → 각각 원인 하나만
def test_ctf_and_mode_objects_draw_nothing_and_are_recorded(self): ...
def test_unknown_symbol_is_not_drawn_and_is_recorded(self): ...  # 묶음 "GemGrab:~"
def test_theme_column_naming_a_missing_export_blocks_the_map(self):
    scene = build(rows=grid_with("8", 3, 4), mode="Heist", theme=THEME_WITH_SAFE("nonexistent_safe"))
    self.assertEqual(scene["blocked"][0]["kind"], "missing-art")
    self.assertIn("MapPreviewSafeExportName", scene["blocked"][0]["reason"])
    self.assertIn("nonexistent_safe", scene["blocked"][0]["reason"])
def test_multiframe_items_use_the_chosen_frame(self): ...  # frames {"bouncer_tile_mid_1": 20} → frame 6, 결정 {"name": …, "frame": 6}
def test_payload_halves_and_end_caps(self): ...
def test_placeables_cover_every_name_the_rules_can_place(self):
    # 여러 픽스처 장면의 이름 ⊂ placeables 이름. absolute에 (120,40), (120,600), (260,420), (920,420), (590,590)과
    # 농구 다섯 위치가 있고, 각 항목의 sizes가 그 모드의 격자 크기뿐이다(5대5 → [[60, 60]], 농구 → [[21, 33]])
```

- [ ] **Step 2: 실패를 확인한다**

Run: `cd .claude/skills/map-render/scripts && python3 -B -m unittest test_scene -v`
Expected: 새 테스트 FAIL

- [ ] **Step 3: 구현하고, 농구 표식을 화면 5와 견준다**

15000390의 장면을 `scene.py scene`으로 만든다. 렌더러는 아직 없으므로, 여백 120px의 빈 캔버스를 주고 `compose.render`를 부른 뒤 `toRGBA8`을 PNG로 저장하는 일회용 node 명령으로 본다. 화면 5(`2026-11-24-map-audit/screens/5.webp`)와 나란히 열어 다섯 항목의 위치가 맞는지 본다. 어긋나면 고치지 말고 멈추고, 어긋난 양을 보고한다.

- [ ] **Step 4: 통과를 확인한다**

Run: `cd .claude/skills/map-render/scripts && python3 -B -m unittest -v`
Expected: PASS

- [ ] **Step 5: 커밋한다**

```bash
git add .claude/skills/map-render/scripts/scene.py .claude/skills/map-render/scripts/test_scene.py .claude/skills/map-render/scripts/fixtures.py
git commit -m "feat(skills): 목표물·스폰·골대·모드 표식을 장면에 놓고 놓을 수 있는 이름을 낸다"
```

---

### Task 10: 출력 형식과 렌더러

**Files:**
- Create: `scripts/output_format.cjs`, `references/output-format.json`, `tests/output-format.test.cjs`
- Replace: `scripts/render.cjs`, `tests/render.test.cjs`
- Delete: `scripts/materials.cjs`, `scripts/tiles.cjs`, `scripts/tilesets.cjs`, `scripts/appearance.cjs`, `scripts/field.cjs`, `tests/materials.test.cjs`, `tests/object-art.test.cjs`, `tests/tilesets.test.cjs`, `tests/appearance.test.cjs`, `tests/field.test.cjs`

**Interfaces:**
- Consumes: `compose.cjs` 전부, Task 9의 `placeables` 출력
- Produces:
  - `computeFormat(L, placeables, version = 1) -> format`
  - `output-format.json` = `{"version": 1, "unit": 20, "sizes": {"21x33": {"margin": {"left", "top", "right", "bottom"}, "image": [W, H], "field": [left, top, w·20, h·20]}, …}}`
  - `fieldBox(format, w, h) -> {margin, image, field}`. 그 크기가 없으면 `Error("Output format v1 has no WxH")`.
  - CLI `node scripts/output_format.cjs --library L --placeables P --out references/output-format.json`
  - `renderJobs(sharp, jobs, {library, atlas, atlasSha256, format}) -> AsyncIterable<reply>`
  - CLI `node scripts/render.cjs --library L --atlas A --atlas-sha256 H --format F JOBS.json`: `JOBS.json`은 작업 객체의 JSON 배열 하나다. 응답을 한 줄씩(JSON Lines) 출력하고, 오류 응답이 있으면 모두 출력한 뒤 exit 1.

여백 규칙(설계 4절):
- 크기마다 각 변의 여백 = `ceil(max(0, cell 넘침의 최대, absolute 넘침의 최대))`
- cell 넘침: 그림 경계(`bounds(flatten(name), m)`)가 footprint 상자 `[0, fw·20] × [0, fh·20]` 밖으로 나간 양
- absolute 넘침: 그 항목의 `sizes`에 든 크기에서만, 그 격자 `[0, w·20] × [0, h·20]` 밖으로 나간 양. `sizes`에 없는 크기의 여백에는 들어가지 않는다.
- 여러 프레임 이름은 모든 프레임의 경계를 합친다.
- `image = [left + w·20 + right, top + h·20 + bottom]`, `field = [left, top, w·20, h·20]`

렌더러:
- 장면마다 `fieldBox`로 캔버스를 만들고 `ox = left`, `oy = top`으로 `compose.render`를 부른다.
- 항목 경계가 여백을 넘으면 그 맵은 오류다: `Item <i> (<name>) overflows the WxH format margin on <side> by <n> px`. 그림 파일을 만들지 않는다.
- 저장은 `sharp(toRGBA8(canvas), {raw: {width, height, channels: 4}}).webp({lossless: true})`다.
- 장면에 라이브러리에 없는 이름이 있으면 오류다. `fill`이 있는 항목(`__ocean__`)은 이 검사와 `flatten`을 건너뛴다.
- `previous`가 있으면 그 WebP를 읽어 경기장 칸마다 RGBA 평균 절대 차를 내고, 그 최댓값을 `maxCellDiff`로 돌려준다.
- 출력 형식 버전을 올리는 것(`output-format.json`의 여백이 바뀌는 커밋)은 그 크기의 맵을 모두 다시 올리게 되므로 사용자 승인을 받는 변경이다. 이 태스크의 첫 생성만 예외다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```js
test('margins take the worst cell and absolute overflow per size', () => {
  // 위로 5, 오른쪽으로 2 넘치는 칸 그림 + (120,40)에 놓여 위로 33 넘치는 골대
  // → 21x33 margin {left 0, top 33, right 2, bottom 0}, image [422, 693], field [0, 33, 420, 660]
});
test('an absolute item only widens the sizes it is placed in', () => {
  // (920,420)의 골대가 sizes [[60,60]]이면 21x33 여백은 그 골대가 없을 때와 같다
});
test('an unknown grid size is an error', () => {});
test('a scene with ocean fill items renders without a missing-name error', async () => {});
test('a job writes a lossless WebP of the format size and reports the field', async () => {
  // 다시 읽은 화소 = toRGBA8(canvas)
});
test('overflow beyond the committed margin is an error, not a clip', async () => {
  // 응답에 error, 출력 파일 없음
});
test('facts name the items beyond the right and bottom edges, blend 8 and colour overflow', async () => {});
test('identical previous output reports maxCellDiff 0, a changed one more', async () => {});
```

- [ ] **Step 2: 실패를 확인한다**

Run: `node --test .claude/skills/map-render/tests/output-format.test.cjs .claude/skills/map-render/tests/render.test.cjs`
Expected: FAIL

- [ ] **Step 3: 구현하고 옛 SVG 모듈과 그 테스트를 지운다**

옛 `make_maps.py`는 다음 태스크까지 남는다. 그 테스트는 `run_renderer`를 가짜로 바꾸므로 깨지지 않는다.

- [ ] **Step 4: 실데이터로 출력 형식을 만든다**

```bash
python3 -B .claude/skills/map-render/scripts/scene.py placeables --data "$DATA" --library "$LEVEL/library.json" --out "$RUNS/placeables-70.648.json"
node .claude/skills/map-render/scripts/output_format.cjs --library "$LEVEL/library.json" --placeables "$RUNS/placeables-70.648.json" --out .claude/skills/map-render/references/output-format.json
```

Expected:
- 모든 격자 크기가 들어 있다.
- 21×33의 여백이 시제품의 관측 넘침(위 33, 좌우 3, 아래 7) 이상이다. 농구 골대가 21×33의 좌우를 몇 화소(대략 왼쪽 6, 오른쪽 8) 넘치는 것은 정상이다.
- 크기마다 각 변의 여백을 정한 이름을 함께 출력한다. 그 크기에 놓일 수 없는 이름이 여백을 정했거나, 한 변의 여백이 100px 이상이면 커밋하지 않는다. 멈추고 그 이름과 값을 보고한다.
- 21×33과 60×60의 여백·이미지 크기를 보고서에 적는다.

- [ ] **Step 5: 통과를 확인한다**

Run: `node --test .claude/skills/map-render/tests/*.test.cjs && (cd .claude/skills/map-render/scripts && python3 -B -m unittest)`
Expected: PASS

- [ ] **Step 6: 커밋한다**

```bash
git add -A .claude/skills/map-render/scripts .claude/skills/map-render/tests .claude/skills/map-render/references/output-format.json
git commit -m "feat(skills): 격자 크기별 고정 여백으로 장면을 무손실 WebP로 그리는 렌더러로 바꾼다"
```

---

### Task 11: make_maps.py 흐름과 매니페스트

**Files:**
- Rewrite: `scripts/make_maps.py`, `scripts/test_make_maps.py`
- Delete: `scripts/screenshot.cjs`, `tests/screenshot.test.cjs`

**Interfaces:**
- Consumes: Tasks 1~10의 모든 공개 함수
- Produces:
  - CLI `python3 -B scripts/make_maps.py --inventory INV --data DIR --out OUT [--id N]… [--previous MANIFEST --diff-threshold T] [--skip-regression]`
    - `--id`가 등록 목록(`--inventory`)에 없으면 `ValueError`다(지금처럼). 등록 밖 이벤트는 화면 장면(Task 12)과 활성 장면(아래 5단계)으로만 다룬다.
    - `--previous`를 주면 `--diff-threshold`도 반드시 준다. 기본값은 없고, 빠지면 `ValueError`다. 값은 다음 버전에서 차이 분포를 보고 정한다(설계 8절).
  - `checked_data(directory: Path) -> tuple[GameData, dict]`
    - 폴더의 `provenance.json`을 읽고, `get_data.FILES`의 모든 파일과 sha256이 맞는지 본다.
    - fingerprint `"none"`이 있으면 `ValueError`다.
    - 파일이 없으면 그 경로를 적어 `ValueError`다.
  - `build(args, stage: Path, work: Path) -> dict`(요약)
  - `render_hits(scene: dict, reply: dict) -> list[dict]`
    - `beyondRight` → `clip_right`, 묶음 `*`, 결정 `{"clip": "none"}`
    - `beyondBottom` → `clip_bottom`, 결정 `{"clip": "none"}`
    - `ctOverflow` → `ct_clamp`, 결정 `{"fragmentClamp": "none"}`
    - `blend8` → `blend8`, 묶음은 그 장면의 접두어, 결정 `{"blend8": "additive"}`
    - `textFields`가 있으면 장면 `blocked`에 `text-field`를 넣는다.
  - `live_checks(scenes: dict, replies: dict, blocked: dict, rules: dict, index: dict) -> dict` = `{"passed": bool, "failures": [str]}`
    - 장면의 이름이 모두 라이브러리에 있다(`fill` 항목 제외).
    - `missing-art`로 막힌 맵이 0개다. 있으면 id·열 이름·값을 failures에 적는다. 막힌 맵은 장면 파일이 없어 첫 줄의 검사에 걸리지 않기 때문이다.
    - 규칙 표 `names`가 모두 라이브러리에 있다.
    - 여백을 넘은 맵이 0개다.
  - `compare_previous(scene: dict, previous_scene: dict | None, reply: dict, previous_item: dict | None, threshold: float) -> dict | None` = `{"names": bool, "theme": bool, "hits": bool, "maxCellDiff": float | None, "changed": bool}`. `changed = names or theme or hits or (maxCellDiff is not None and maxCellDiff > threshold)`이고, 문턱은 매니페스트의 `previous.diffThreshold`에 적는다.

흐름(차례대로):
1. `check_environment()`
2. `checked_data(--data)`
3. `decode(level.sc, cache_dir()/"level", load_expected())`. 실패하면 실행 전체가 실패한다.
4. `load_rules()`, `load_approvals()`
5. id마다 처리한다.
   - 이벤트 행이 없으면 `waiting-data`. `--previous`의 같은 id에 그림이 있으면 `kept/event/map/{id}.webp`로 복사하고 항목에 `kept`를 적는다.
   - 있으면 `build_scene`을 부른다. `KeyError`(Map 없음)나 입력 오류는 `blocked` `input-error`이고, reason에 키를 넣는다. 그 행이 비활성(`data.disabled(id)`)이고 Map이나 테마가 사라져 막혔으면, `--previous`의 같은 id 그림을 `kept/event/map/{id}.webp`로 복사하고 `summary.kept`에 센다(설계 8절 2단계).
   - `blocked`가 있으면 그리지 않는다.
   - 그 밖에는 `scenes/{id}.json`을 쓰고 작업을 만든다.
   - 장면형 대안이 있는 원인(규칙 표의 `alternative.scene`)이 걸린 맵이면, 그 원인마다 `build_scene(…, alternative=cause)`의 결과를 `alternatives/{cause}/{id}.json`에 쓴다. 매니페스트 `causes`의 그 키에 `alternatives: {id: 경로}`를 적는다. Task 13이 이 파일로 대안 그림을 그린다.
   - 활성 장면: 등록 여부와 상관없이, 비활성이 아닌 모든 이벤트 행(`event_rows`)을 `event_from_data`로 장면만 만들어 `active-scenes/{id}.json`에 쓴다. 그리지 않고, Task 13의 촬영 요청 목록이 원인 hits만 쓴다. `--id`를 주면 만들지 않는다.
6. `render.cjs`를 한 번 실행한다(아래 `run_renderer`). 오류 응답의 맵은 `blocked`다. 여백 넘침이면 `overflow-beyond-format`, 그 밖은 `render-error`다.
7. `render_hits`로 원인을 더하고, `map_status`로 상태를 정한다.
8. 그림을 옮긴다. `ready` → `event/map/{id}.webp`, `review` → `review/event/map/{id}.webp`.
9. `live_checks`
10. 화면 회귀: 이 태스크에서는 `{"passed": null, "skipped": true, "reason": "not run"}`을 적는다. Task 12가 실제로 돌린다.
11. `compare_previous`
12. 매니페스트를 쓰고 지금의 `publish`로 원자적으로 낸다.
13. exit 코드: 실데이터 검사가 실패하면 1, 아니면 0이다. `blocked`는 정상 결과다.

매니페스트:

```json
{"summary": {"ready": 0, "review": 0, "blocked": 0, "waiting-data": 0, "kept": 0},
 "provenance": {}, "environment": {}, "library": {"sha256": "…", "atlasRgbaSha256": "…"},
 "outputFormat": {"version": 1, "sha256": "…"}, "rules": {"sha256": "…"}, "approvals": {"sha256": "…"},
 "previous": {"manifest": "…", "diffThreshold": 0.0},
 "checks": {"liveData": {"passed": true, "failures": []}, "screenRegression": {"passed": null, "skipped": true}},
 "causes": {"<cause>|<group>|<fp>": {"cause": "", "group": "", "fingerprint": "", "decision": {}, "maps": [], "cells": 0, "approved": false, "blocks": true,
                                    "alternatives": {"<id>": "alternatives/<cause>/<id>.json"}}},
 "items": [{"id": 0, "name": "", "modeId": 0, "mode": "", "map": "", "theme": "", "prefix": "", "w": 0, "h": 0, "disabled": false,
            "status": "ready", "file": "event/map/1.webp", "scene": "scenes/1.json", "sha256": "", "bytes": 0, "width": 0, "height": 0,
            "field": [], "hits": [], "blockingHits": [], "blocked": [], "change": null, "kept": null}]}
```

`causes`의 `alternatives`는 장면형 대안이 없는 원인이면 `{}`다. `kept`는 직전 그림을 넘겨받은 항목이면 `"kept/event/map/<id>.webp"`, 아니면 null이다.

렌더러 호출: `run_renderer(jobs: list[dict], work: Path, *, library: Path, atlas: Path, atlas_sha256: str, format_path: Path) -> dict[str, dict]`. 값은 `decode()` 결과(`library`, `atlas`, `report["atlas"]["rgbaSha256"]`)와 `references/output-format.json`에서 온다. 작업 파일 `work/jobs.json`은 작업 객체의 JSON 배열 하나다. 응답은 stdout에 한 줄에 하나씩 온다(교환 형식).

- [ ] **Step 1: 실패하는 테스트를 쓴다**

`decode`와 `run_renderer`는 가짜로 바꾸고, 장면은 fixtures 데이터로 만든다.
- `test_statuses_follow_approvals`: 모름 원인이 있는 맵은 `review`, 승인하면 `ready`
- `test_an_id_outside_the_inventory_is_refused`
- `test_previous_requires_a_diff_threshold`
- `test_same_names_with_pixel_change_is_changed`: 이름·테마·원인이 같고 `maxCellDiff`가 문턱보다 크면 `changed`
- `test_missing_art_fails_live_checks`
- `test_scene_alternatives_are_written_for_hit_causes`
- `test_active_scenes_cover_every_active_event_and_skip_disabled`: 등록·등록 밖 활성 행이 모두 있고, 비활성 행은 없고, `--id` 실행에는 폴더가 없다
- `test_missing_event_row_is_waiting_data`
- `test_missing_map_key_blocks_only_that_map`: 두 맵 중 하나의 Map 키가 없다 → 그 맵만 `blocked` `input-error`, reason에 키가 있고, 다른 맵은 그려진다
- `test_mode_mismatch_is_blocked_without_an_image`
- `test_render_overflow_fails_live_checks`: 가짜 응답의 error에 `overflows` → `blocked` `overflow-beyond-format`, `liveData.passed` False, exit 1
- `test_missing_level_sc_fails_the_run`: `level.sc`가 없는 데이터 폴더 → `ValueError`에 그 경로
- `test_manifest_records_versions_and_hashes`
- `test_render_facts_become_causes`
- `test_previous_run_marks_changes_and_regressed_fallbacks`
- `test_a_vanished_inactive_map_keeps_its_previous_image`: 행이 사라진 경우와, 비활성 행의 Map 키가 사라진 경우를 subTest로
- `test_publish_refuses_a_different_existing_output`(지금 테스트를 옮김)
- `test_causes_summary_counts_maps_per_key`

- [ ] **Step 2: 실패를 확인한다**

Run: `cd .claude/skills/map-render/scripts && python3 -B -m unittest test_make_maps -v`
Expected: FAIL

- [ ] **Step 3: 구현하고 `screenshot.cjs`와 그 테스트를 지운다**

`--checks`, `--screenshots`와 Brawlify 확인 사유(`independent-check-needed`, `reference-conflict`, `screenshot-*`)는 모두 없앤다.

- [ ] **Step 4: 통과를 확인하고 실제로 몇 맵을 그린다**

Run: `node --test .claude/skills/map-render/tests/*.test.cjs && (cd .claude/skills/map-render/scripts && python3 -B -m unittest)`
Expected: PASS

Run: `python3 -B .claude/skills/map-render/scripts/make_maps.py --inventory "$INV" --data "$DATA" --id 15001274 --id 15000971 --id 15000919 --id 15000390 --out "$RUNS/task11-smoke"`

Expected:
- exit 0, `liveData.passed` true
- 앞의 세 WebP를 화면 24·19·20과 나란히 열어 방향·벽·목표물을 직접 확인하고, 다른 점을 보고서에 적는다. 15000390은 화면 5와 견준다.
- 15001209(화면 26)처럼 등록 밖인 화면 맵은 `scene.py scene`과 `render.cjs`로 따로 그려 본다.

- [ ] **Step 5: 커밋한다**

```bash
git add -A .claude/skills/map-render/scripts .claude/skills/map-render/tests
git commit -m "feat(skills): 장면·렌더·승인 상태·실데이터 검사를 묶은 맵 제작 흐름으로 바꾼다"
```

---

### Task 12: 화면 회귀

**Files:**
- Create: `scripts/screens.cjs`, `references/screens.json`, `tests/screens.test.cjs`
- Modify: `scripts/make_maps.py`, `scripts/test_make_maps.py`, `scripts/scene.py`(`FRAMES`의 snowtel, CLI `--alternative`), `scripts/test_scene.py`
- Delete: `scripts/compare.cjs`, `tests/comparison.test.cjs`

**Interfaces:**
- Consumes: `compose.cjs`, `scene.event_from_data`, `scene.build_scene`, `layout.py grids`
- Produces:
  - `calibrate(scene, L, screen, {lossy}) -> {ox, oy, px, py, score}`: `regress.cjs`의 `score`와 격자 탐색을 옮긴다. 순수 바닥 칸과 (11, 75, 190) 테두리 띠를 쓴다.
  - `regress(scene, L, atlas, screen, calib, alternative = null) -> {mapMean, cells, objective}`(direct 방법). `alternative`는 `compose.render`의 렌더형 대안이다.
    - 화면 화소로 만든 캔버스(경기장 + 넘침 + 2px)에 장면을 화면 배율로 바로 합성한다.
    - 칸 안쪽 화소의 3채널 평균 절대 오차를 `cells[y][x]`에 둔다.
    - `mapMean`은 `floor`가 `'x'`가 아닌 칸의 평균이다.
    - `objective`는 `object`·`goal` 항목의 기준 칸 `{"x,y": 오차}`다.
  - `judge(result, baseline) -> {passed, reasons}`
    - `mapMean > baseline.mapMean + 0.05`면 실패(같으면 통과)
    - 목표물 칸 하나라도 `result.objective[k] > baseline.objective[k] + 2`면 실패(같으면 통과)
    - `baseline.objective`에 없는 목표물 칸이 있으면 실패("new objective cell; re-baseline")
  - `--write-baseline`은 `regress`의 `mapMean`과 `objective`를 그대로 기준값으로 적는다.
  - `classifyCells(rgb, W, H, w, h, box, bg, tol) -> string[]`(`classify.cjs` 옮김), `scoreGrids(cells, grids) -> [{map, score, events}]`(`scan_all.py` 옮김)
  - CLI(모두 `--assets DIR`을 받는다. 기본값은 `git rev-parse --path-format=absolute --git-common-dir`의 부모 + `/.assets`로, `environment.assets_root`와 같은 규칙이다. `make_maps`는 `environment.assets_root()`를 명시해 넘긴다)
    - `node scripts/screens.cjs regress --screens references/screens.json --scenes DIR --library L --atlas A --version 70.648 [--write-baseline] [--alternative CAUSE] [--only N]` → `{"passed", "screens": {n: {"mapMean", "worst", "passed", "reasons", "cells"}}}`. `--version`은 `screens.json`의 `data.version`이 같은 화면만 고른다.
    - `calibrate --screen PNG --scene S --library L [--lossy]`
    - `match --screen PNG --grids G --calib JSON --w W --h H --bg r,g,b [--tol 3]` → 상위 8개와 1·2위 격차, 각 맵을 쓰는 이벤트(테마·바닥색·비활성)
  - `scene.py scene`에 `--alternative CAUSE`를 더한다(`build_scene`의 `alternative`로 넘김). 설계 6절 4단계의 "후보 그림과 대안 그림으로 견준다"를 이 둘로 한다. 후보 장면과 대안 장면(또는 렌더형 대안)으로 각각 `regress`를 돌리고, 장면 hits의 칸끼리 `cells`를 견준다.

`screens.json`:
- 항목 형식: `{"screen", "file"(assets_root 기준), "sha256", "capturedOn", "gameVersion": "70.648", "resolution": [2556, 1179], "lossless": true, "data": {"version": "70.648", "commit": "437af4bf141583719a77f4fc83d8763154191484"}, "event", "calib": {ox, oy, px, py}, "baseline": {"mapMean", "objective": {"x,y": 오차}}}`. 설계 6절 1단계의 화면 정보다. 15~27의 촬영 날짜를 모르면 파일 수정 시각의 날짜를 적고 보고서에 그렇게 적었다고 남긴다.
- `data`는 그 화면과 같은 버전의 공개 데이터다. 그 버전의 공개 데이터가 아직 없는 새 화면은 `"data": null`이고 보류한다(설계 6절 3단계).
- 15~27의 13장이다. 이벤트는 설계의 "화면과 이벤트(정정)"를 따른다.

| 화면 | 이벤트 | 화면 | 이벤트 |
|---|---|---|---|
| 15 | 15000953 | 22 | 15001332 |
| 16 | 15000950 | 23 | 15001275 |
| 17 | 15000947 | 24 | 15001274 |
| 18 | 15000944 | 25 | 15001246 |
| 19 | 15000971 | 26 | 15001209 |
| 20 | 15000919 | 27 | 15001171 |
| 21 | 15001389 | | |

보정값은 시제품이 쓴 묶음 가운데값을 격자 크기별로 그대로 쓴다.
- 60×60: `{"ox": 511.9351471901428, "oy": 262.0607381108022, "px": 12.886292626706028, "py": 12.885648134908234}`
- 21×33: `{"ox": 591.6254679216509, "oy": 268.15063789625935, "px": 23.197743069140884, "py": 23.187897435663636}`

둘 다 아닌 크기는 `calibrate`로 재서 적는다.

`make_maps.py` 연결:
- 화면을 `data`(버전·커밋)로 묶는다. 지금 `--data`의 버전과 같지 않아도 모든 묶음을 돈다. 데이터를 갱신해도 옛 화면이 회귀에서 빠지지 않게 하기 위해서다(설계 6절의 "옛 버전 입력과 화면은 지우지 않는다").
- 묶음마다 `environment.data_dir(version, commit)`을 `checked_data`로 읽고, 그 level.sc를 `decode`로 해독한다(캐시). 장면은 `event_from_data`로 만들어 결과 폴더의 `screen-scenes/{version}/{event}.json`에 둔다. `--skip-regression`이어도 만든다.
- 렌더 뒤 묶음마다 그 라이브러리·아틀라스로 `screens.cjs regress`를 실행한다.
- 결과를 `checks.screenRegression = {"passed", "screens", "held", "skipped": false}`로 적는다.
- `--skip-regression`이면 `{"passed": null, "skipped": true}`다.
- `held`: `data`가 null인 화면과 기준값이 없는 화면이다. 실패로 세지 않지만 목록에 남긴다.
- 그 버전의 데이터나 캐시가 없거나, 화면 파일이 없거나 sha256이 다르면 건너뛰지 않고 `passed: false`에 경로와 까닭을 적는다.
- 실제로 돈 화면이 0장이면 `passed`는 참이 될 수 없다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**
- `screens.test.cjs`
  - `judge passes at exactly +0.05 and +2 and fails just above them`(예: +0.051, +2.01)
  - `judge fails on a new objective cell`
  - `classifyCells marks floor, covered and mixed cells`
  - `scoreGrids ranks the matching grid first with its gap`
  - `regress on a synthetic screen equal to the render is 0`
  - `on a screen made from the alternative, the hit cells score lower with the alternative`
- `test_make_maps.py`
  - `test_regression_result_is_recorded`
  - `test_missing_screen_fails_not_skips`
  - `test_skip_flag_is_recorded`
  - `test_all_screens_held_is_not_a_pass`
  - `test_older_screen_uses_its_own_data_version`: `--data`가 다른 버전이어도 70.648 화면은 70.648 데이터로 장면을 만든다
- `test_scene.py`: `test_scene_cli_passes_the_alternative`

- [ ] **Step 2: 실패를 확인한다**

Run: `node --test .claude/skills/map-render/tests/screens.test.cjs && (cd .claude/skills/map-render/scripts && python3 -B -m unittest test_make_maps -v)`
Expected: FAIL

- [ ] **Step 3: 구현하고 `compare.cjs`와 그 테스트를 지운다**

- [ ] **Step 4: 화면 13장의 이벤트를 다시 맞춘다**

`layout.py grids`로 격자를 뽑고 화면마다 `screens.cjs match`를 실행한다.

Expected:
- 위 표의 이벤트가 1위(또는 격자·테마가 같은 동점)다.
- 16은 15000016과 동점이다.
- 15는 격자로는 Survival_6(15000033, DefaultShowdown, 비활성)과 동점 0이다. 바닥색으로 가른다(설계 6절 2단계). `match` 출력의 이벤트 중 테마 BG가 화면의 바닥색 (74,52,82)/(70,49,78)과 맞는 MortuaryShowdown의 15000953을 고른다.
- 화면마다 격차를 보고서에 적는다. 표와 다르면 멈추고 보고한다.

- [ ] **Step 5: snowtel 깨지는 장식의 프레임을 잰다**

화면 17(15000947)에서 `snowtel_fragile_mid_1`의 프레임 t를 0부터 프레임 수−1까지 바꿔 가며, 그 이름이 놓인 칸들의 평균 오차를 잰다. 가장 작은 t를 `FRAMES`에 적고 t별 표를 보고서에 남긴다. 이름이 라이브러리에 없으면 멈추고 보고한다(Task 8에서 이미 확인했다).

- [ ] **Step 6: 기준값을 쓰고 상한을 확인한다**

기준값이 아직 없으므로 회귀를 건너뛴 실행으로 화면 장면을 먼저 만들고, 기준값 없이 한 번 재 본다.

```bash
python3 -B .claude/skills/map-render/scripts/make_maps.py --inventory "$INV" --data "$DATA" --id 15001274 --skip-regression --out "$RUNS/task12-baseline"
node .claude/skills/map-render/scripts/screens.cjs regress --screens .claude/skills/map-render/references/screens.json --scenes "$RUNS/task12-baseline/screen-scenes/70.648" --library "$LEVEL/library.json" --atlas "$LEVEL/atlas.png" --version 70.648
```

Expected: 화면마다 잰 `mapMean`이 시제품 값(`summary-table.txt`의 direct)을 넘지 않는다. 모두 상한 안이면 같은 명령에 `--write-baseline`을 붙여 기준값을 쓴다.

| 화면 | 상한 | 화면 | 상한 |
|---|---|---|---|
| 16 | 0.188 | 23 | 0.161 |
| 19 | 0.106 | 25 | 0.139 |
| 20 | 0.068 | 26 | 0.127 |
| 22 | 0.203 | 27 | 0.138 |

- 24는 텔레포트를 그린 뒤 0.35 이하여야 한다.
- 15·17·18·21은 처음 재는 값이다. 0.35를 넘으면 원인을 밝힌다.
- 상한을 넘으면 기준값을 쓰지 않는다. 멈추고, 큰 칸과 그 칸의 원인을 보고한다. 위·왼쪽 채우기와 새로 그린 요소가 시제품과 다른 점이다.

- [ ] **Step 7: 통과를 확인한다**

Run: `node --test .claude/skills/map-render/tests/*.test.cjs && (cd .claude/skills/map-render/scripts && python3 -B -m unittest)`
Expected: PASS

Run: `python3 -B .claude/skills/map-render/scripts/make_maps.py --inventory "$INV" --data "$DATA" --id 15001274 --id 15000971 --id 15000919 --id 15000390 --out "$RUNS/task12-check"`
Expected: `screenRegression.passed` true, 13장 모두 `passed`(held 0)

- [ ] **Step 8: 커밋한다**

```bash
git add -A .claude/skills/map-render/scripts .claude/skills/map-render/tests .claude/skills/map-render/references/screens.json
git commit -m "feat(skills): 무손실 게임 화면 13장의 기준값으로 회귀를 돌리고 매니페스트에 남긴다"
```

---

### Task 13: 검토 페이지와 갤러리

**Files:**
- Rewrite: `scripts/review_sheets.cjs`, `tests/review-sheets.test.cjs`

**Interfaces:**
- Consumes: 매니페스트(Task 11·12), 실행 폴더의 `scenes/`·`alternatives/`·`active-scenes/`·`screen-scenes/`, `rules.json`, `screens.json`, `compose.cjs`, `output_format.fieldBox`
- Produces:
  - CLI `node scripts/review_sheets.cjs --run RUN --registered SNAPSHOT --out OUT --library L --atlas A [--screens references/screens.json] [--assets DIR] [--changed-only]`. `--assets`의 기본값은 `screens.cjs`와 같은 규칙이다.
  - 대안 그림: 장면형 대안은 매니페스트 `causes[키].alternatives`의 장면 파일을, 렌더형 대안은 원래 장면에 `compose.render`의 `alternative`를 주어 그린다.
  - `groupCauses(manifest, rules) -> card[]`
    - `card = {key, cause, group, fingerprint, decision, label, grade, tier, candidate, maps, onlyBlocker, cells, blocks, approved}`
    - 정렬: 전역 원인이 먼저, 그다음 맵 수가 많은 순
    - `onlyBlocker`: 이 카드만 승인하면 `ready`가 되는 맵
  - `representatives(card, scenes, screenIds, n = 3) -> number[]`: 걸린 칸이 많은 맵을 고르고, 화면이 있는 맵을 먼저 고른다.
  - `differingCells(baseCanvas, altCanvas, scene, threshold = 1.0) -> number`: 칸마다 곱해진 RGBA(알파는 ×255) 평균 절대 차가 문턱을 넘는 칸 수. 문턱 1.0은 내 판단이다.
  - `galleryGroups(manifest, registered, hashOf) -> {prefix: [{id, name, status, change}]}`. `change`는 `new`·`changed`·`same`이다.
  - `approvalsDraft(cards) -> {"approvals": [{cause, group, fingerprint, decision, approvedOn: null}]}`: 승인되지 않은 막는 카드만 담는다.
  - `screenshotRequests(cards, activeScenes) -> [{id, name, theme, mode, registered, covers}]`: 촬영 요청 목록이다(설계 6절 끝). 덮을 키는 등록 맵의 승인되지 않은 막는 키다. 후보는 `active-scenes/`의 모든 활성 이벤트다(등록 밖 포함). 남은 키를 가장 많이 덮는 맵을 하나씩 골라, 남은 키가 없거나 덮을 맵이 없을 때까지 반복한다. `covers`는 그 맵이 새로 덮는 키다. `active-scenes/`가 없는 실행(`--id`를 준 실행)이면 매니페스트의 활성 항목만 쓰고, 페이지에 그렇게 적는다.
  - `--changed-only`: 설계 8절 4단계용이다. 갤러리와 카드의 대표 맵을 `change.changed`가 참인 맵으로 줄인다.
  - 출력: `OUT/index.html`, `OUT/img/*.png`, `OUT/approvals-draft.json`, `OUT/screenshot-requests.json`, `OUT/summary.json`

페이지(한국어):
1. 머리: 상태별 맵 수. 막힌 맵 수를 세 가지로 센다(설계 5절 끝).
   - 요소 층 모름만
   - 요소 층 모름 + 추론(화면 없음)
   - 위 둘 + 전역
2. 전역 원인 카드
3. 원인 묶음 카드. 카드마다 다음을 보인다.
   - 이름, 등급, 후보, 결정 JSON
   - 걸린 맵 수, 그것만 걸린 맵 수, 화소로 갈리는 칸 수(대안이 없으면 "대안 없음")
   - 대표 맵 3장: 걸린 칸 상자 ±1칸을 20px 렌더에서 잘라 3배 최근접으로 키운 그림, 대안 그림(있을 때), 화면 조각(`screens.json`의 보정으로 자름, 있을 때)
4. 화면 대조: `screens.json`의 모든 화면마다, 그 맵의 렌더(매니페스트에 있으면 그 WebP, 없으면 `screen-scenes/`의 장면을 `compose`로 그린 것)를 화면 보정 조각과 나란히 둔다. 매니페스트 `screenRegression`의 `mapMean`과 기준값도 적는다. 등록 밖 화면 맵(21·22·23·25·26·27)도 여기서 보인다.
5. 타일 세트별 갤러리: 높이 240px의 축소 그림, id·이름·상태·운영과의 차이
6. `blocked` 목록과 까닭, `waiting-data` 목록

- [ ] **Step 1: 실패하는 테스트를 쓴다**
- `groupCauses puts global causes first and finds the only blocker`
- `approved cards are flagged and left out of the draft`
- `differingCells counts cells above the threshold`
- `every rendered map appears exactly once in the gallery with its change`
- `summary counts the three blocked definitions`
- `screenshot requests greedily cover unapproved keys with active maps only`
- `an unregistered active map that covers more keys is requested first`
- `changed-only keeps only changed maps`
- `every screen in screens.json appears side by side`
- `scene alternatives come from the manifest paths and render alternatives from compose`

- [ ] **Step 2: 실패를 확인한다**

Run: `node --test .claude/skills/map-render/tests/review-sheets.test.cjs`
Expected: FAIL

- [ ] **Step 3: 구현한다**

- [ ] **Step 4: 통과를 확인하고 Task 11의 실행 폴더로 페이지를 만든다**

Run: `node --test .claude/skills/map-render/tests/*.test.cjs`
Expected: PASS

Run: `node .claude/skills/map-render/scripts/review_sheets.cjs --run "$RUNS/task12-check" --registered /Users/choyoungrae/Projects/imstargg-v2/.assets/2026-11-24-map-live --out "$RUNS/task12-check-review" --library "$LEVEL/library.json" --atlas "$LEVEL/atlas.png" --screens .claude/skills/map-render/references/screens.json`

Expected: `index.html`이 열리고 카드·화면 대조·갤러리가 보인다. 직접 열어 확인한다.

- [ ] **Step 5: 커밋한다**

```bash
git add .claude/skills/map-render/scripts/review_sheets.cjs .claude/skills/map-render/tests/review-sheets.test.cjs
git commit -m "feat(skills): 전역·원인 묶음별 검토 페이지와 타일 세트 갤러리를 만든다"
```

---

### Task 14: 업로드 막기·운영 사본·기록·되돌리기

**Files:**
- Modify: `scripts/upload_maps.py`, `scripts/test_upload_maps.py`, `scripts/registered.py`, `scripts/test_registered.py`

**Interfaces:**
- Consumes: 매니페스트(Task 11·12), `environment.assets_root`, `approvals.load_approvals`
- Produces:
  - `registered.snapshot(admin: str, out: Path, fetch=fetch) -> dict` = `{"items", "images", "failed"}`. 지금 `main`이 하던 일(`inventory.json`, `registered.json`, `event/map/*.webp`)이고, `main`은 이것을 부른다.
  - `upload_maps.committed_sha(path: Path, run=subprocess.run) -> str`: `git show HEAD:<리포 상대 경로>` 바이트의 sha256
  - `upload_maps.plan_uploads(manifest: dict, approved: list[int], committed_approvals_sha: str) -> list[tuple[int, Path]]`. 거절할 것을 모두 모아 `ValueError`로 낸다.
    - id마다: 매니페스트에 없음, 중복, `status != "ready"`, 파일 없음
    - 전체에 한 번: `manifest["approvals"]["sha256"] != committed_approvals_sha`, `checks.liveData.passed`가 참이 아님, `checks.screenRegression.passed`가 참이 아님
    - `missing-tile-art` 검사는 지운다.
  - 하위 명령
    - `upload_maps.py upload --manifest M --approved IDS [--admin URL] [--dry-run]`: 계획 → 파일 있음·sha256 확인(지금 코드) → 운영 사본 `assets_root()/map-upload/<YYYYMMDD-HHMMSS>/`(`registered.snapshot`. 실패하면 아무것도 올리지 않고 멈춘다) → PUT → CDN 확인 → id마다 기록
    - `upload_maps.py rollback --snapshot DIR --ids IDS [--admin URL]`: 사본에 그림이 있는 id는 PUT하고 CDN을 확인하고 기록한다. 없는 id는 "이전 이미지 없음"으로 알리고 끝에 exit 2다.
  - 기록 `assets_root()/map-upload/log.jsonl`, 한 줄에 하나:
    - `{"action": "upload" | "rollback", "id", "sha256", "run": 매니페스트 폴더, "gameVersion", "approvalsCommit", "snapshot", "at": ISO 8601, "result": "ok" | "failed: …"}`
    - `approvalsCommit` = `git log -1 --format=%H -- <approvals.json>`

- [ ] **Step 1: 실패하는 테스트를 쓴다**
- `test_only_ready_maps_with_checks_and_committed_approvals_are_planned`
- `test_uncommitted_approvals_refuse_the_upload`: 매니페스트의 승인 sha와 커밋된 sha가 다르다 → `ValueError`에 `approvals`
- `test_checks_not_run_refuse`: `screenRegression.skipped`
- `test_snapshot_failure_uploads_nothing`: 가짜 snapshot이 예외 → PUT 호출 0번
- `test_each_upload_is_logged`
- `test_rollback_puts_back_the_saved_image_and_reports_missing_ones`
- 지금 테스트(중복·모르는 id, 파일 없음, 파일 바뀜, CDN 재시도)를 새 시그니처로 옮긴다.
- `test_registered.test_snapshot_writes_inventory_and_images`

- [ ] **Step 2: 실패를 확인한다**

Run: `cd .claude/skills/map-render/scripts && python3 -B -m unittest test_upload_maps test_registered -v`
Expected: FAIL

- [ ] **Step 3: 구현한다**

- [ ] **Step 4: 통과를 확인한다**

Run: `cd .claude/skills/map-render/scripts && python3 -B -m unittest -v`
Expected: PASS. 실제 업로드나 `--dry-run` 외의 네트워크 호출은 하지 않는다.

- [ ] **Step 5: 커밋한다**

```bash
git add .claude/skills/map-render/scripts/upload_maps.py .claude/skills/map-render/scripts/test_upload_maps.py .claude/skills/map-render/scripts/registered.py .claude/skills/map-render/scripts/test_registered.py
git commit -m "feat(skills): 승인·검사 기록이 맞는 맵만 운영 사본을 남긴 뒤 올리고 되돌릴 수 있게 한다"
```

---

### Task 15: 시험판, 남은 옛 파일, SKILL.md

**Files:**
- Modify: `scripts/board.py`, `scripts/test_board.py`
- Delete: `references/screenshot.md`(컨트롤러)
- Rewrite: `SKILL.md`, `references/sources.md`(구현자가 본문을 응답으로 돌려주고 컨트롤러가 쓴다)

**Interfaces:**
- Consumes: `scene.build_from_layout`, `make_maps.run_renderer`(Task 11), `render.cjs`
- Produces:
  - `board(theme: str, data: GameData) -> dict`: 그 테마를 붙인 layout 꼴의 입력. 격자는 21×33이다. 21×20은 출력 형식에 없는 크기라 렌더러가 거절하기 때문이다. 지금 21×20의 행을 위에 그대로 두고, 아래 13행은 `'.'`로 채운다.
  - CLI `python3 -B scripts/board.py --data DIR --level LEVEL_DIR --theme NAME --out scene.json [--webp out.webp]`. `LEVEL_DIR`은 해독 캐시 폴더(`$LEVEL`)이고 `library.json`, `atlas.png`, `report.json`(아틀라스 해시)을 거기서 읽는다. `--webp`가 있으면 Task 11의 `run_renderer`로 `render.cjs`를 부르고, 형식은 `references/output-format.json`이다.

`SKILL.md`(한국어):
- frontmatter의 description에서 "자체 SVG 타일"과 "스크린샷에서 판독"을 빼고, 게임 데이터와 게임 그림으로 그린다고 쓴다.
- 절은 다음 순서다.
  1. 개요: 칸당 20px, 경기장 밖 투명, 게임 그림은 커밋하지 않음
  2. 환경 점검(Python 3.14, sips, Node, sharp)
  3. 데이터 받기
  4. 해독과 기대값(새 버전이면 report를 보고 기대값 커밋)
  5. 그리기(명령, 상태 네 가지, 결과 폴더)
  6. 원인 검토와 승인(검토 페이지 → `approvals-draft.json`에서 사용자가 승인한 항목을 `approvals.json`으로 옮겨 커밋)
  7. 게임 화면이 왔을 때(설계 6절의 다섯 단계와 `screens.cjs match`·`calibrate`·`regress --write-baseline`, 옛 입력과 화면을 지우지 않고 리포 밖에도 백업할 것). 4단계는 후보 장면과 대안 장면(`scene.py scene --alternative`) 또는 렌더형 대안(`regress --alternative`)으로 각각 `regress`를 돌리고, 걸린 칸끼리 `cells`를 견준다. 새 화면은 `screens.json`에 `data`(그 버전의 데이터, 없으면 null)와 함께 더한다.
  8. 업로드와 되돌리기(운영 사본, 기록, 평일 18시 이후 규칙은 리포 규칙을 따름)
  9. 게임 데이터가 바뀌었을 때(설계 8절)
  10. 테스트

`references/sources.md`:
- 데이터 출처(커밋·버전·파일 목록, fingerprint 대조와 CRLF)
- level.sc 형식 메모(SC2 v5, KTX 1.1 ASTC 6×6, 정밀도, 70.648 실측 필드)
- 게임 화면의 보관 원칙
- 서비스에 게임 그림이 든 이미지를 쓰는 점: Supercell 팬 콘텐츠 정책 고지 확인 필요

- [ ] **Step 1: 실패하는 테스트를 쓴다**

`test_board_isolates_each_element_and_keeps_the_theme`을 고친다.
- 격자는 `(33, {21})`이고, 위 20행은 지금 테스트의 행과 같고 아래 13행은 모두 `'.'`다.
- 장면의 `prefix`가 테마의 `TileSetPrefix`다.
- 모든 항목 이름이 픽스처 색인에 있다.
- `references/output-format.json`을 읽으면 `sizes`에 `"21x33"` 키가 있다.

- [ ] **Step 2: 실패를 확인한다**

Run: `cd .claude/skills/map-render/scripts && python3 -B -m unittest test_board -v`
Expected: FAIL

- [ ] **Step 3: `board.py`를 고치고 문서 본문을 응답에 담는다**

- [ ] **Step 4: 통과와 남은 참조를 확인한다**

Run: `node --test .claude/skills/map-render/tests/*.test.cjs && (cd .claude/skills/map-render/scripts && python3 -B -m unittest)`
Expected: PASS

Run: `grep -rn --include='*.py' --include='*.cjs' --include='*.json' --exclude=test_layout.py "materials.cjs\|tiles.cjs\|center-anchors\|screenshot.cjs\|missing-tile-art\|independent-check-needed" .claude/skills/map-render`
Expected: 출력 없음. 코드와 JSON만 보고, `.md`는 Step 5에서 컨트롤러가 고친다. `test_layout.py`는 Task 6의 "앵커 파일을 읽지 않음" 테스트가 그 이름을 담을 수 있어 뺀다.

- [ ] **Step 5: 컨트롤러가 문서를 쓰고 커밋한다**

컨트롤러가 `SKILL.md`와 `references/sources.md`를 구현자의 본문으로 쓰고 `references/screenshot.md`를 지운다. 그다음 Step 4의 grep을 `--include` 없이(`--exclude=test_layout.py`는 그대로) 다시 돌려 출력이 없는지 보고 커밋한다.

```bash
git add -A .claude/skills/map-render
git commit -m "docs(skills): 게임 그림으로 그리는 맵 렌더 흐름을 스킬 문서로 다시 쓴다"
```

---

### Task 16: 등록 맵 716개 그리기와 검토 페이지

**Files:** 없음(산출물만, `.assets/`)

- [ ] **Step 1: 전부 그린다**

Run: `python3 -B .claude/skills/map-render/scripts/make_maps.py --inventory "$INV" --data "$DATA" --out "$RUNS/2026-11-game-art-v1"`

Expected:
- exit 0, `liveData.passed` true, `screenRegression.passed` true
- 상태별 수와 걸린 시간을 보고한다(시제품은 716개 157초).

- [ ] **Step 2: 검토 페이지를 만든다**

Run: `node .claude/skills/map-render/scripts/review_sheets.cjs --run "$RUNS/2026-11-game-art-v1" --registered /Users/choyoungrae/Projects/imstargg-v2/.assets/2026-11-24-map-live --out "$RUNS/2026-11-game-art-v1-review" --library "$LEVEL/library.json" --atlas "$LEVEL/atlas.png" --screens .claude/skills/map-render/references/screens.json`

Expected:
- `summary.json`의 세 가지 막힘 수를 설계 5절의 2026-11-25 분포와 견줘 보고한다. 요소 층 모름만 센 수는 약 470이다.
- `screenshot-requests.json`의 앞 10개를 보고한다.
- 구현자가 화면 대조 절과 타일 세트마다 대표 맵 하나를 직접 열어 보고, 화면마다 다른 점을 보고한다(설계 7절의 눈 확인).

- [ ] **Step 3: 끝낸다**

업로드하지 않는다. 컨트롤러가 사용자에게 검토 페이지를 보여 주고 전역 원인부터 승인을 받는다. 사용자가 갤러리에서 뺀 맵은 업로드에 넘기는 승인 id 목록에서 뺀다.

---

## Self-Review 기록

- **설계 대조:**
  - 1절 → Task 2·3·4
  - 2절 → Task 6·8·9
  - 3절 → Task 7
  - 4절 → Task 10
  - 5절 → Task 5·11·13·14
  - 6절 → Task 12(맞춤·보정·회귀 도구)와 Task 15의 `SKILL.md`
  - 7절 → 각 태스크의 단위 테스트, Task 4·11의 실데이터 검사, Task 12의 회귀, Task 11·13의 눈 확인
  - 8절 → Task 11의 `--previous`, Task 4의 기대값, Task 15의 문서
  - 9절 → 파일 구조 표
  - 10절 → Task 16
  - "규칙 표에 반영할 것" → Task 5의 1~12
- **설계에서 바꾸거나 더한 것(내 판단):**
  - 맵 이름 대조용 `texts.csv`·`texts_patch.csv` 받기
  - `field.cjs`를 지움
  - `frame_17x33`을 minor로
  - 무비클립 필드 4가 1이 아니면 멈춤
  - 페이로드를 경로 절반으로 나누는 규칙
  - 화소로 갈리는 칸의 문턱 1.0
  - 스폰 수 검사 폐기
  - 변 원인이 없는 이어지는 타일(`edge_unlisted`)과 화면 없는 접두어 D(`D_prefixed_other`)
  - 회복 발판을 다음 칸에 2×2로 놓기(추론(화면 없음)이라 승인을 거친다)
  - PvE 모드의 '2'(보스)를 그리지 않기
  - 21×33이 아닌 BasketBrawl을 `mode_obj`로 막기
  - `--previous`에 `--diff-threshold`를 반드시 함께 주기
  - 시험판 격자를 21×33으로
- **독립 검토(2026-11-25):** 설계 대조·실행 가능성·근거 사실의 세 관점으로 검토하고, 지적마다 반박 검증을 거쳤다. 39건 중 37건이 확인되어 반영했다. 주요 반영:
  - 농구 다섯 항목의 절대 위치
  - 등록 밖 `--id`
  - absolute 항목의 격자 크기
  - 화면을 그 화면 버전의 데이터로 회귀
  - 글상자의 구조체 형식
  - 로프 조각 이름
  - 바다 항목의 이름 검사
  - 장면형 대안과 활성 장면 파일
  - 원인 우선순위
  - 스폰 분기
  - 5대5 골대의 `goal_pos_ambiguous`
- **재확인(2026-11-25):** 반영이 빠졌거나 반영으로 새로 어긋난 곳 11건을 고쳤다.
  - 울타리 원인별 테스트와 일반 지형 mid 변형 분기
  - grids 덤프의 바닥색
  - 매니페스트의 `alternatives`·`kept`
  - `run_renderer`의 인자와 작업 파일 형식
  - 시험판 테스트의 형식 확인
  - 기준값의 `objective`
  - `judge`의 경계
  - snowtel 이름 처리
  - 장면의 `name`
  - grep 예외
  - 활성 장면 테스트 이름
