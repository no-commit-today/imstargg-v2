# 맵 이미지 기본 테마 전환과 요소 보완 구현 계획

> 이 계획은 [게임 그림 설계](../specs/2026-11-25-map-render-game-art-design.md)와 [그 구현 계획](2026-11-25-map-render-game-art.md)이 대신한다.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 맵 이미지를 맵별 기본 테마로 그리고, 경기장 밖·테마별 목표물·하키와 루프탑 타일을 게임에 맞추고, 달라진 운영 이미지를 승인받아 교체할 수 있게 한다.

**Architecture:** 버전별 테마 이력에서 맵별 기본 테마를 계산해 스킬의 참고 파일로 둔다. 판독 단계(Python)가 기본 테마와 그 테마의 그림 정보(바닥색, 하늘색, 공·골대·젬 스폰 종류)를 레이아웃에 싣고, 렌더 단계(Node)는 레이아웃만 보고 그린다. 참고 PNG는 렌더에 들어가지 않는다.

**Tech Stack:** Python 3.11+ 표준 라이브러리(`unittest`), Node.js `node:test`, sharp(`imstargg-admin-frontend/node_modules`), SVG → WebP.

**Spec:** [docs/superpowers/specs/2026-11-24-map-render-base-theme-design.md](../specs/2026-11-24-map-render-base-theme-design.md)

## Global Constraints

- 작업 위치는 `.claude/skills/map-render/`다. `.agents/skills/map-render`는 같은 폴더를 가리키는 링크라 따로 고치지 않는다.
- 브랜치는 `develop`에서 딴 `feature/map-render-base-theme`다. push와 PR 생성은 하지 않는다. 사용자가 따로 요청한다.
- 평일 09~18시(KST)에 만드는 커밋은 시각을 같은 날 08시 이전으로 옮긴다(`GIT_AUTHOR_DATE`와 `GIT_COMMITTER_DATE`를 같은 값으로). 앞 커밋보다 뒤 시각이어야 하고 미래 시각은 쓰지 않는다.
- 커밋 메시지는 저장소의 한국어 규칙(`feat:`, `fix:`, `docs:` 뒤에 "~한다")을 따르고, 끝에 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`를 붙인다.
- 테스트 실행: `node --test .claude/skills/map-render/tests/*.test.cjs`, `cd .claude/skills/map-render/scripts && python3 -B -m unittest`. 로컬 셸에 `SPRING_PROFILES_ACTIVE`가 있어도 이 테스트에는 영향이 없다.
- 게임의 타일 그림이나 다른 사이트의 그림을 결과물과 저장소에 넣지 않는다. BetterMapMaker의 그림과 게임 화면은 임시 폴더에서 열어 보기만 한다. SVG는 직접 그린다.
- 배치와 요소 위치는 게임 CSV가 우선이다. 참고 그림에 맞춰 배치를 고치지 않는다.
- `.assets/` 아래는 git에 넣지 않는다. 결과물과 비교본은 거기에 둔다.
- 운영 등록(`PUT /events/{id}/image`)은 Task 9의 사용자 승인 뒤에만 한다.
- 이름은 용어 사전(`docs/superglossary/glossary.md`)을 따른다: 등록 `register`, 업로드 `upload`, 기록 `history`.
- 게임 버전은 `70.648`, 원본 저장소 커밋은 `437af4bf141583719a77f4fc83d8763154191484`(tailsjs/brawl-stars-assets)다.

## Review Focus

1. 기본 테마 파일에 없는 이벤트(새로 등록된 맵)를 넣으면 모드 기본으로 조용히 그려지지 않고 `missing-base-theme`으로 보고된다. → Task 2
2. 버전 이력에 이벤트가 아직 없던 버전이나 테마 칸이 빈 행이 있어도 "계속 남아 있는 테마"에 빈 이름이 끼지 않는다. → Task 1
3. 테마 표에 미리보기 색이나 그림 이름이 비어 있는 테마가 와도 색이 `NaN`이 되지 않고 스타일의 기본 색으로 그려진다. → Task 2, Task 3
4. 격자의 가장자리가 전부 `J`이거나 `J`가 격자 전체를 덮어도 캔버스가 0칸으로 잘리지 않는다. → Task 4
5. 경기장 밖 칸이나 잘려 나가는 줄 옆에 놓인 목표물(골대 기준점, 바스켓 골대)이 자른 뒤에도 같은 칸에 그려진다. → Task 4

---

## 파일 구성

| 파일 | 책임 | 변경 |
|---|---|---|
| `scripts/base_theme.py` | 테마 이력 수집, 계속 남아 있는 테마 판정, 맵별 기본 테마 계산 | 새로 만듦 |
| `scripts/test_base_theme.py` | 위 규칙의 테스트 | 새로 만듦 |
| `references/theme-history.json` | 등록 맵의 버전별 테마 이력과 원본 해시 | 새로 만듦(생성물) |
| `references/base-themes.json` | 맵별 기본 테마, 정해진 단계, 현재 테마 | 새로 만듦(생성물) |
| `scripts/layout.py` | 레이아웃에 `baseTheme`, `baseThemeStep`, `themeArt`를 싣는다 | 고침 |
| `scripts/make_maps.py` | 기본 테마 없는 맵 보고, 참고 PNG 전달 제거, 출처 판정, 자른 범위 기록 | 고침 |
| `scripts/appearance.cjs` | 기본 테마 → 스타일. 참고 PNG 판독을 지운다 | 다시 씀 |
| `scripts/field.cjs` | 경기장 밖 칸과 자를 범위 계산 | 새로 만듦 |
| `scripts/render.cjs` | 참고 PNG 분기 제거, 경기장 밖 채우기와 자르기, 테마별 목표물 전달 | 고침 |
| `scripts/tiles.cjs` | 공·골대·젬 스폰의 테마별 그림 | 고침 |
| `scripts/materials.cjs` | `glacier`(하키)와 `rooftop` 스타일 | 고침 |
| `scripts/registered.py` | 등록 맵 목록과 운영 이미지 내려받기 | 새로 만듦 |
| `scripts/review_sheets.cjs` | 운영 이미지와 새 그림의 차이 목록과 비교본 | 새로 만듦 |
| `scripts/upload_maps.py` | 승인된 목록만 등록하고 CDN에서 확인 | 새로 만듦 |
| `SKILL.md`, `references/sources.md` | 기본 테마 규칙, 갱신 절차, 바뀐 옵션 | 고침 |

경로는 모두 `.claude/skills/map-render/` 기준이다.

---

### Task 1: 테마 이력과 기본 테마 계산

**Files:**
- Create: `scripts/base_theme.py`, `scripts/test_base_theme.py`
- Create(생성물): `references/theme-history.json`, `references/base-themes.json`

**Interfaces:**
- Produces:
  - `VERSIONS: tuple[str, ...]` — 설계 문서에 적힌 23개 버전, 오름차순.
  - `permanent_themes(events: dict[str, list[list[str]]], versions: list[str], minimum: int = 8) -> set[str]`
  - `resolve(runs: list[list[str]], mode: str, permanent: set[str]) -> tuple[str, int]` — `(기본 테마, 단계 1~4)`
  - `references/theme-history.json`: `{"versions": [...], "source": {"repository": "tailsjs/brawl-stars-assets", "commit": "<40자>", "files": {"<버전>": "<locations.csv의 sha256>"}}, "events": {"<이벤트 id>": [["<테마가 시작된 버전>", "<테마>"], ...]}}`. 이벤트가 없던 버전은 적지 않는다. 같은 테마가 이어지는 버전은 첫 버전만 적는다.
  - `references/base-themes.json`: `{"gameVersion": "70.648", "minimum": 8, "permanent": [...정렬...], "events": {"<이벤트 id>": {"theme": "Default", "step": 3, "current": "KatanaKingdomRebuilt"}}}`
  - CLI: `python3 base_theme.py history --inventory INV.json --out references/theme-history.json`, `python3 base_theme.py resolve --history references/theme-history.json --data CSV_DIR --out references/base-themes.json [--previous OLD.json]`

- [ ] **Step 1: 실패하는 테스트를 쓴다** (`scripts/test_base_theme.py`)

```python
import unittest
from base_theme import permanent_themes, resolve

V = [f"{n}.1" for n in range(60, 71)]          # 11개 버전
PERM = {"Default", "DefaultShowdown", "Mine", "IslandShowdown", "BBArena", "Rooftop", "AirHockey", "Hub"}

class BaseThemeTest(unittest.TestCase):
    def test_permanent_needs_an_unbroken_run_up_to_the_latest_version(self):
        events = {
            "1": [["60.1", "Default"]],                                   # 11개 버전 연속
            "2": [["60.1", "Mine"], ["65.1", "PuzzleWorld"]],             # Mine 은 끊기고 PuzzleWorld 는 6개 버전뿐
            "3": [["63.1", "Hub"]],                                       # 8개 버전 연속
            "4": [["64.1", "Scrapyard"]],                                 # 7개 버전뿐
            "5": [["60.1", "Arcade"], ["69.1", ""], ["70.1", "Arcade"]],  # 빈 칸으로 끊김
        }
        self.assertEqual(permanent_themes(events, V), {"Default", "Hub"})

    def test_blank_theme_and_absent_versions_never_count(self):
        events = {"1": [["66.1", ""]], "2": [["60.1", "Default"]]}
        self.assertEqual(permanent_themes(events, V), {"Default"})

    def test_steps_apply_in_order(self):
        self.assertEqual(resolve([["60.1", "Mine"]], "GemGrab", PERM | {"Mine"}), ("Mine", 1))
        # 2번이 3번보다 먼저다: 발리·5대5 는 옛 이력을 쓰지 않는다
        self.assertEqual(resolve([["60.1", "Default"], ["66.1", "BBArenaVolley"]], "VolleyBrawl", PERM), ("BBArenaVolley", 2))
        self.assertEqual(resolve([["60.1", "Default"], ["68.1", "IceIslandShowdownBB"]], "BrawlBall5v5", PERM), ("IslandShowdown", 2))
        self.assertEqual(resolve([["69.1", "HubIslandShowdown"]], "Arena", PERM), ("IslandShowdown", 2))
        self.assertEqual(resolve([["70.1", "DefaultLargeShowdown"]], "LargeShowdownDuo", PERM), ("DefaultLargeShowdown", 2))
        # 3번: 가장 최근의 계속 남아 있는 테마
        self.assertEqual(resolve([["60.1", "Default"], ["64.1", "Hub"], ["70.1", "PuzzleWorld"]], "GemGrab", PERM), ("Hub", 3))
        # 4번: 모드의 기본
        for mode, theme in [("Knockout", "Default"), ("TrioShowdown", "DefaultShowdown"), ("LoadedShowdown", "DefaultShowdown"),
                            ("BrawlBall", "BBArena"), ("BasketBrawl", "Rooftop"), ("AirHockey", "AirHockey")]:
            self.assertEqual(resolve([["69.1", "GhostMetro"], ["70.1", "KatanaKingdomRebuilt"]], mode, PERM), (theme, 4))

    def test_current_permanent_theme_wins_even_for_a_dedicated_mode(self):
        self.assertEqual(resolve([["60.1", "DefaultShowdown"]], "Deathmatch5v5", PERM), ("DefaultShowdown", 1))
```

- [ ] **Step 2: 실패를 확인한다**

Run: `cd .claude/skills/map-render/scripts && python3 -B -m unittest test_base_theme -v`
Expected: `ModuleNotFoundError: No module named 'base_theme'`

- [ ] **Step 3: `scripts/base_theme.py`의 계산 부분을 쓴다**

- `permanent_themes`: 버전마다 그 버전에 쓰인 테마 집합을 만든다(이벤트의 구간을 버전 목록에 펼친다. 빈 이름은 뺀다). 마지막 버전에서 거꾸로 세어 끊기지 않고 나온 버전 수가 `minimum` 이상인 테마만 돌려준다.
- `resolve`의 단계: ① 마지막 구간의 테마가 `permanent`에 있으면 그 테마 ② 모드 전용 테마 ③ 구간을 거꾸로 훑어 처음 만나는 `permanent` 테마 ④ 모드의 기본.
- 모드 전용 테마: 모드 이름이 `5v5`로 끝나거나 `Arena` → `IslandShowdown`, `VolleyBrawl` → `BBArenaVolley`, `LargeShowdown`·`LargeShowdownDuo` → `DefaultLargeShowdown`.
- 모드의 기본: 전용 테마가 있으면 그것, `Showdown`·`DuoShowdown`·`TrioShowdown`·`LoadedShowdown` → `DefaultShowdown`, `BrawlBall` → `BBArena`, `BasketBrawl` → `Rooftop`, `AirHockey` → `AirHockey`, 그 밖 → `Default`.

- [ ] **Step 4: 테스트 통과를 확인한다**

Run: `cd .claude/skills/map-render/scripts && python3 -B -m unittest test_base_theme -v`
Expected: 4 tests, OK

- [ ] **Step 5: CLI 두 개를 붙인다**

- `history`: `VERSIONS`의 버전마다 `https://raw.githubusercontent.com/tailsjs/brawl-stars-assets/{commit}/{버전}/csv_logic/locations.csv`를 받는다(`--commit` 기본값은 Global Constraints의 커밋). 이벤트 id는 `layout.py`의 `GameData`와 같은 규칙(`Name`이 있는 행의 순번 + 15000000)으로 센다. 인벤토리(`[{"id": ...}]`)에 있는 id만 남긴다. 파일마다 sha256을 `source.files`에 적는다. 받은 CSV는 임시 폴더에 두고 지운다.
- `resolve`: `--data`의 `locations.csv`에서 이벤트의 모드(`GameModeVariation`)를 읽는다. 이력의 모든 이벤트에 대해 `resolve`를 돌려 파일을 쓴다. `--previous`가 있으면 기본 테마가 달라진 이벤트와 새로 생긴 이벤트를 표준 출력에 JSON으로 낸다(`{"changed": [{"id", "from", "to"}], "added": [...]}`). 달라진 것이 있어도 종료 코드는 0이다.

- [ ] **Step 6: 실제 자료로 만들고 검산한다**

인벤토리는 `.assets/2026-11-23-map-render-study/inventory.json`의 710개에 15001222, 15001274, 15001323, 15001333, 15001335, 15001386을 더한 716개다. 임시 폴더에 합친 파일을 만들어 쓴다.

Run:
```bash
cd .claude/skills/map-render
python3 -B scripts/base_theme.py history --inventory "$TMP/inventory-716.json" --out references/theme-history.json
python3 -B scripts/base_theme.py resolve --history references/theme-history.json --data ../../../.assets/2026-11-23-map-render-study/game-data-70.648 --out references/base-themes.json
python3 - <<'EOF'
import json, collections
got = json.load(open('references/base-themes.json'))
want = json.load(open('../../../.assets/2026-11-24-map-audit/base-theme/expected.json'))
steps = collections.Counter(e['step'] for e in got['events'].values())
assert sorted(got['permanent']) == sorted(['AirHockey','ArcadeShowdown','BBArena','CoinFactory','CoinFactoryBB','Default','DefaultShowdown','Grassfield','Hub','IslandShowdown','Mine','MineTrainTracks','Rooftop']), got['permanent']
assert dict(steps) == {1: 487, 2: 54, 3: 116, 4: 59}, steps
assert {k: v['theme'] for k, v in got['events'].items()} == want
print('ok', len(want))
EOF
```
Expected: `ok 716`. 어긋나면 `.assets/2026-11-24-map-audit/base-theme/history-by-version.json`(버전별 전체 이력, `{"id": [["버전","테마"], ...]}`)과 견줘 차이가 난 이벤트를 찾는다.

- [ ] **Step 7: 커밋한다**

```bash
git add .claude/skills/map-render/scripts/base_theme.py .claude/skills/map-render/scripts/test_base_theme.py .claude/skills/map-render/references/theme-history.json .claude/skills/map-render/references/base-themes.json
git commit -m "feat(skills): 맵별 기본 테마를 버전 이력으로 계산한다"
```

---

### Task 2: 레이아웃에 기본 테마와 테마 그림 정보를 싣는다

**Files:**
- Modify: `scripts/layout.py` (`GameData.__init__`, `GameData.layout`)
- Modify: `scripts/make_maps.py` (`build`)
- Test: `scripts/test_layout.py`, `scripts/test_make_maps.py`

**Interfaces:**
- Consumes: `references/base-themes.json` (Task 1).
- Produces (레이아웃 JSON의 새 칸, 게임 CSV에서 읽은 레이아웃에만 붙는다):
  - `layout["baseTheme"]: str`, `layout["baseThemeStep"]: int`. `layout["environment"]`는 지금처럼 현재 테마다.
  - `layout["themeArt"] = {"floor": [r, g, b] | None, "sky": [r, g, b] | None, "ball": "classic" | "football" | "airhockey", "goal": "classic" | "football", "gemSpawn": str}`
  - `GameData(csv_directory, base_themes: dict | None = None)` — 주지 않으면 `references/base-themes.json`을 읽는다.
  - 기본 테마가 없는 이벤트에서 `GameData.layout`은 `MissingBaseTheme(KeyError 아님, LookupError의 하위 클래스)`를 던진다.
  - 매니페스트 항목의 `status: "missing"`, `issues: [{"kind": "missing-base-theme", ...}]`.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

`test_layout.py`의 기존 픽스처(임시 CSV 폴더를 만드는 헬퍼)를 그대로 쓴다. `location_themes.csv` 픽스처에 아래 칸을 더한다: `MapPreviewBGColorRed/Green/Blue`, `MapPreviewSkyColorRed/Green/Blue`, `MapPreviewBallExportName`, `MapPreviewGoal1ExportName`, `MapPreviewGemGrabSpawnHoleExportName`.

```python
def test_layout_carries_base_theme_and_its_preview_art(self):
    # 현재 테마는 PuzzleWorld, 기본 테마는 BBArena 인 이벤트
    layout = self.data(base={"15000001": {"theme": "BBArena", "step": 3, "current": "PuzzleWorld"}}).layout(self.event)
    self.assertEqual((layout["environment"], layout["baseTheme"], layout["baseThemeStep"]), ("PuzzleWorld", "BBArena", 3))
    self.assertEqual(layout["themeArt"], {"floor": [60, 150, 87], "sky": [69, 136, 255],
                                          "ball": "football", "goal": "football", "gemSpawn": "retropolis_spawn_hole"})

def test_blank_preview_cells_become_none_and_classic(self):
    # 기본 테마 행의 미리보기 칸이 전부 빈 경우
    art = self.data(base={"15000001": {"theme": "Bare", "step": 4, "current": "Bare"}}).layout(self.event)["themeArt"]
    self.assertEqual(art, {"floor": None, "sky": None, "ball": "classic", "goal": "classic", "gemSpawn": "spawn_hole"})

def test_event_without_a_base_theme_is_refused(self):
    with self.assertRaises(MissingBaseTheme):
        self.data(base={}).layout(self.event)
```

`test_make_maps.py`에는 `build`가 `MissingBaseTheme`을 `status == "missing"`, `issues[0]["kind"] == "missing-base-theme"`으로 적고 다른 이벤트를 계속 처리하는지 보는 테스트를 더한다(기본 테마가 있는 이벤트 하나, 없는 이벤트 하나).

- [ ] **Step 2: 실패를 확인한다**

Run: `cd .claude/skills/map-render/scripts && python3 -B -m unittest test_layout test_make_maps -v`
Expected: 새 테스트가 `NameError: MissingBaseTheme` 또는 `KeyError: 'baseTheme'`로 실패

- [ ] **Step 3: `layout.py`를 고친다**

- 그림 이름의 변환: 공은 `icon_hud_brawl_ball_football` → `football`, `icon_hud_brawl_ball_airhockey` → `airhockey`, 그 밖과 빈 칸 → `classic`. 골대는 `MapPreviewGoal1ExportName`에 `football`이 들어 있으면 `football`, 아니면 `classic`. 젬 스폰은 칸의 값 그대로, 빈 칸이면 `spawn_hole`.
- 색은 세 칸이 모두 숫자일 때만 `[r, g, b]`, 하나라도 비면 `None`.
- 테마 그림 정보는 **기본 테마**의 행에서 읽는다. 기본 테마의 행이 테마 표에 없으면 `ValueError`.

- [ ] **Step 4: `make_maps.py`의 `build`에서 `MissingBaseTheme`을 잡아 기록한다**

`make_layout` 호출을 감싼 `except` 앞에서 따로 잡는다. `reason`은 `"No base theme for event {id}. Run base_theme.py"`.

- [ ] **Step 5: 테스트 통과를 확인한다**

Run: `cd .claude/skills/map-render/scripts && python3 -B -m unittest -v`
Expected: 전부 OK (기존 22개 + Task 1의 4개 + 새 4개)

- [ ] **Step 6: 커밋한다**

```bash
git add .claude/skills/map-render/scripts/layout.py .claude/skills/map-render/scripts/make_maps.py .claude/skills/map-render/scripts/test_layout.py .claude/skills/map-render/scripts/test_make_maps.py
git commit -m "feat(skills): 레이아웃에 기본 테마와 테마별 그림 정보를 싣는다"
```

---

### Task 3: 외형을 기본 테마로만 정한다

**Files:**
- Rewrite: `scripts/appearance.cjs`
- Modify: `scripts/render.cjs` (`render`, `standardGoals`, `objectLayer`, `main`), `scripts/tiles.cjs` (`objectArt`, `ballArt`, `bountyStar`의 `referenceFamily` 인자), `scripts/make_maps.py` (`build`의 `job["reference"]`, `--references`)
- Modify: `SKILL.md`
- Test: `tests/appearance.test.cjs`(다시 씀), `tests/render.test.cjs`, `tests/object-art.test.cjs`

**Interfaces:**
- Consumes: `layout.baseTheme`, `layout.baseThemeStep`, `layout.environment`, `layout.themeArt.floor` (Task 2).
- Produces:
  - `appearance(layout, modeTheme) -> { theme, source, baseTheme, baseThemeStep, currentTheme, floor }` — 동기 함수. `source`는 `'base-theme'` 또는 `'mode'`(레이아웃에 `baseTheme`이 없을 때, 곧 스크린샷으로만 읽은 맵).
  - `styleOf(baseTheme) -> string | undefined` — 기본 테마 이름을 스타일 이름으로.
  - `render(layout, output)` — 세 번째 인자가 없다. 작업 파일의 `reference` 칸은 무시하지 않고 오류로 본다(`Unknown job field reference`).
  - `objectArt(object, variant = 0, theme)` — 네 번째 인자가 없다.

기본 테마 → 스타일:

| 기본 테마 | 스타일 |
|---|---|
| Default | `canyon` |
| DefaultShowdown, IslandShowdown, DefaultLargeShowdown | `badlands` |
| Grassfield | `stadium` |
| BBArena, BBArenaVolley | `stadiumModern` |
| CoinFactory, CoinFactoryBB | `factory` |
| Mine, MineTrainTracks | `mine` |
| Rooftop | `rooftop` |
| ArcadeShowdown | `arcade` |
| Hub | `rooftopPink` |
| AirHockey | `glacier` |

- [ ] **Step 1: 실패하는 테스트를 쓴다** (`tests/appearance.test.cjs`를 아래로 바꾼다)

```js
const test = require('node:test');
const assert = require('node:assert/strict');
const { appearance, styleOf } = require('../scripts/appearance.cjs');

test('the base theme alone picks the look, whatever the current theme is', () => {
  const style = appearance({ sourceType: 'game-csv', environment: 'KatanaKingdomRebuilt', baseTheme: 'Default', baseThemeStep: 4,
    themeArt: { floor: [249, 166, 117] } }, 'mine');
  assert.deepEqual(style, { theme: 'canyon', source: 'base-theme', baseTheme: 'Default', baseThemeStep: 4,
    currentTheme: 'KatanaKingdomRebuilt', floor: ['#ec9e6f', '#f9a675'] });
});

test('every base theme in the reference file has a look', () => {
  const { events } = require('../references/base-themes.json');
  for (const name of new Set(Object.values(events).map(e => e.theme))) assert.ok(styleOf(name), name);
  assert.equal(styleOf('BBArenaVolley'), 'stadiumModern');
  assert.equal(styleOf('PuzzleWorld'), undefined);
});

test('a missing preview colour keeps the look’s own floor', () => {
  const style = appearance({ sourceType: 'game-csv', environment: 'Mine', baseTheme: 'Mine', baseThemeStep: 1, themeArt: { floor: null } }, 'canyon');
  assert.equal(style.theme, 'mine');
  assert.equal(style.floor, undefined);
});

test('a screenshot-only layout falls back to the mode look', () => {
  assert.deepEqual(appearance({ sourceType: 'screenshot', environment: 'unknown' }, 'stadium'),
    { theme: 'stadium', source: 'mode', currentTheme: 'unknown' });
});

test('an unmapped base theme is an error, not a silent default', () => {
  assert.throws(() => appearance({ sourceType: 'game-csv', baseTheme: 'PuzzleWorld', environment: 'PuzzleWorld', themeArt: {} }, 'canyon'),
    /No look for base theme PuzzleWorld/);
});
```

`tests/render.test.cjs`와 `tests/object-art.test.cjs`에서 `referenceFamily`·`borderless`·`reference`를 쓰는 테스트는 다음처럼 고친다: `'regular'`를 넘기던 호출은 인자를 빼고 같은 결과를 기대한다. `'borderless'`를 넘겨 다른 결과를 기대하던 단언은 지운다.

- [ ] **Step 2: 실패를 확인한다**

Run: `node --test .claude/skills/map-render/tests/*.test.cjs`
Expected: `appearance.test.cjs`의 5개가 실패(`styleOf is not a function` 등)

- [ ] **Step 3: `appearance.cjs`를 다시 쓴다**

바닥의 두 색은 `[미리보기 바닥색 × 0.95를 반올림, 미리보기 바닥색]`이다(예: 249,166,117 → `#ec9e6f`, `#f9a675`). 파일 읽기와 sharp 의존을 지운다.

- [ ] **Step 4: `render.cjs`와 `tiles.cjs`에서 참고 PNG 분기를 걷어 낸다**

그리는 기준은 지금의 `regular` 쪽 하나다.

- `regular`였던 조건은 `layout.sourceType === 'game-csv'`로 바꾼다: `standardGoals`, 울타리의 가장자리 이어 붙이기, 테이크다운 표지의 위치, 폭탄 그림, 바운티 별.
- `borderless` 분기는 전부 지운다: 점프대·텔레포터 한 칸 옮기기, 솟은 타일의 방향 뒤집기, 그림자 위치, 구름 제외 조건, 바운티 별 옮기기.
- 퍽의 `amberPuck` 분기는 Task 5에서 바꾼다. 이 태스크에서는 지금의 `regular` 결과(주황 퍽)를 유지한다.
- `render`의 `await appearance(...)`는 동기 호출로 바꾸고, `main`은 작업에 `reference` 칸이 있으면 그 작업을 오류로 답한다.

- [ ] **Step 5: `make_maps.py`에서 `--references`를 지운다**

`job["reference"]`를 붙이는 줄과 인자, 인자 검사를 지운다. 매니페스트의 `appearance`는 렌더러가 준 값을 그대로 적는다.

- [ ] **Step 6: 테스트 통과를 확인한다**

Run: `node --test .claude/skills/map-render/tests/*.test.cjs && (cd .claude/skills/map-render/scripts && python3 -B -m unittest)`
Expected: 전부 통과

- [ ] **Step 7: 같은 기본 테마의 두 맵이 같은 색으로 나오는지 실제로 확인한다**

Run:
```bash
cd "$(git rev-parse --show-toplevel)"
S=.assets/2026-11-23-map-render-study
python3 -B .claude/skills/map-render/scripts/make_maps.py --inventory "$TMP/inventory-716.json" --data $S/game-data-70.648 --provenance $S/provenance.json --checks .assets/2026-11-23-map-depth-review/render-checks.json --id 15001333 --id 15001386 --id 15001274 --id 15000990 --out .assets/2026-11-24-map-render-task3
python3 -c "
import json
for i in json.load(open('.assets/2026-11-24-map-render-task3/manifest.json'))['items']: print(i['id'], i['appearance'])"
```
Expected: 15001333과 15001386은 둘 다 `theme: canyon`, `baseTheme: Default`. 15001274는 `rooftopPink`/`Hub`, 15000990은 `badlands`/`DefaultShowdown`. WebP 네 장을 열어 15001333과 15001386의 바닥·수풀·상자 색이 같은지 본다.

- [ ] **Step 8: `SKILL.md`를 고친다**

- `--references` 설명과 예시 명령의 `--references` 줄을 지운다.
- "게임 데이터에서 제작" 아래에 기본 테마 문단을 넣는다: 외형은 `references/base-themes.json`의 기본 테마로 정한다는 것, 파일에 없는 이벤트는 `missing-base-theme`으로 나온다는 것, 새 맵이나 새 게임 버전이 생기면 `base_theme.py history` → `resolve --previous`를 돌려 달라진 맵을 사용자에게 보고한다는 것, 새 버전은 `VERSIONS` 끝에 그 버전의 가장 높은 부 버전 하나를 더한다는 것.
- "외형 변경 검증" 절에 참고 PNG와의 점수는 판정 기준이 아니고 이전판과 개선판을 견줄 때만 쓴다고 적는다. `--borderless` 문단은 지운다.

- [ ] **Step 9: 커밋한다**

```bash
git add .claude/skills/map-render
git commit -m "feat(skills): 맵의 외형을 기본 테마로만 정한다"
```

---

### Task 4: 경기장 밖을 비우고 통째로 빈 줄을 자른다

**Files:**
- Create: `scripts/field.cjs`, `tests/field.test.cjs`
- Modify: `scripts/render.cjs` (`render`), `scripts/make_maps.py` (`build`의 `record.update`)
- Modify: `SKILL.md`
- Test: `tests/render.test.cjs`

**Interfaces:**
- Consumes: `layout.themeArt.sky` (Task 2), `layout.sourceType`.
- Produces:
  - `outOfField(rows: string[]) -> { cells: Set<number>, crop: { left, top, width, height } }` — `cells`는 `y * 너비 + x`. `crop`은 칸 단위.
  - `render`의 답에 `crop: { left, top, width, height }`(칸 단위)이 더해지고, `width`·`height`는 자른 뒤의 픽셀 크기다.
  - 매니페스트 항목에 `crop`이 더해진다. `width`·`height`(칸 수)는 지금처럼 격자 전체다.
  - 하늘색 기본값: `#4588ff`(69, 136, 255). `themeArt.sky`가 없을 때 쓴다.

- [ ] **Step 1: 실패하는 테스트를 쓴다** (`tests/field.test.cjs`)

```js
const test = require('node:test');
const assert = require('node:assert/strict');
const { outOfField } = require('../scripts/field.cjs');

const index = (rows, x, y) => y * rows[0].length + x;

test('J cells reachable from the border through J are outside; an enclosed J is not', () => {
  const rows = ['JJ.JJ', 'JJ.JJ', '.....', '..J..', '.....'];
  const { cells, crop } = outOfField(rows);
  assert.deepEqual([...cells].sort((a, b) => a - b), [0, 1, 3, 4, 5, 6, 8, 9]);
  assert.ok(!cells.has(index(rows, 2, 3)));
  assert.deepEqual(crop, { left: 0, top: 0, width: 5, height: 5 });   // 골대 옆만 비면 자르지 않는다
});

test('fully outside border rows and columns are trimmed', () => {
  const rows = ['JJJJ', 'JJJJ', 'J..J', 'J..J', 'JJJJ'];
  assert.deepEqual(outOfField(rows).crop, { left: 1, top: 2, width: 2, height: 2 });
});

test('a grid that is outside everywhere keeps its full size', () => {
  const rows = ['JJ', 'JJ'];
  const { cells, crop } = outOfField(rows);
  assert.equal(cells.size, 4);
  assert.deepEqual(crop, { left: 0, top: 0, width: 2, height: 2 });
});

test('grids without J are untouched', () => {
  const { cells, crop } = outOfField(['..', 'W.']);
  assert.equal(cells.size, 0);
  assert.deepEqual(crop, { left: 0, top: 0, width: 2, height: 2 });
});
```

`tests/render.test.cjs`에 더한다. `renderTo(layout)`은 기존 `run` 헬퍼로 레이아웃 하나를 그려 렌더러의 답에 출력 경로를 붙여 돌려주고, `rawPixels(result)`는 기존 `readPixels`, `pixelAt(result, x, y)`는 칸 단위 좌표의 픽셀 하나를 읽는 얇은 헬퍼다. 이 파일에 만든다. `run`의 `references` 인자는 Task 3에서 지운 상태다.

```js
test('outside cells take the sky colour and whole outside rows are cropped', async () => {
  const layout = { id: 1, modeId: 22, mode: 'BasketBrawl', sourceType: 'game-csv', baseTheme: 'Rooftop', baseThemeStep: 1, environment: 'Rooftop',
    themeArt: { floor: [50, 44, 79], sky: [69, 136, 255], ball: 'classic', goal: 'classic', gemSpawn: 'retropolis_spawn_hole' },
    rows: ['JJJ', '...', '...', 'JJJ'], legend: { J: 'solid-wall', '.': 'ground' },
    objects: [{ x: 0, y: 1, kind: 'basket-side', team: 'blue' }] };
  const result = await renderTo(layout);                      // 기존 테스트의 임시 파일 헬퍼
  assert.deepEqual(result.crop, { left: 0, top: 1, width: 3, height: 2 });
  assert.equal(result.height, 2 * result.cellSize);
  const withGoal = await renderTo({ ...layout, rows: ['J.J', '...', '...', 'J.J'], objects: [] });
  assert.deepEqual(withGoal.crop, { left: 0, top: 0, width: 3, height: 4 });
  assert.deepEqual(await pixelAt(withGoal, 0.5, 0.5), [69, 136, 255]);   // 칸 (0,0)의 한가운데
  assert.notDeepEqual(await pixelAt(withGoal, 1.5, 0.5), [69, 136, 255]);
  const noSky = await renderTo({ ...layout, rows: ['J.J', '...', '...', 'J.J'], objects: [], themeArt: { ...layout.themeArt, sky: null } });
  assert.deepEqual(await pixelAt(noSky, 0.5, 0.5), [69, 136, 255]);       // 하늘색이 없으면 기본값
});

test('an object keeps its cell after rows above it are cropped', async () => {
  // 위 두 줄이 잘려도 (1,2)의 금고는 잘린 그림의 (1,0) 칸에 있다
  const base = { id: 2, modeId: 2, mode: 'Heist', sourceType: 'game-csv', baseTheme: 'Default', baseThemeStep: 1, environment: 'Default',
    themeArt: { floor: [249, 166, 117], sky: [69, 136, 255], ball: 'classic', goal: 'classic', gemSpawn: 'spawn_hole' },
    legend: { J: 'solid-wall', '.': 'ground' }, objects: [{ x: 1, y: 2, kind: 'safe', team: 'red' }] };
  const cropped = await renderTo({ ...base, rows: ['JJJ', 'JJJ', '...', '...'] });
  const plain = await renderTo({ ...base, rows: ['...', '...'], objects: [{ x: 1, y: 0, kind: 'safe', team: 'red' }] });
  assert.deepEqual(await rawPixels(cropped), await rawPixels(plain));
});
```

- [ ] **Step 2: 실패를 확인한다**

Run: `node --test .claude/skills/map-render/tests/field.test.cjs .claude/skills/map-render/tests/render.test.cjs`
Expected: `Cannot find module '../scripts/field.cjs'`, 새 렌더 테스트 실패

- [ ] **Step 3: `scripts/field.cjs`를 쓴다**

가장자리의 `J` 칸에서 시작해 상하좌우로 `J`만 따라 번져 `cells`를 만든다. `crop`은 모든 칸이 `cells`에 든 가장자리의 행과 열을 네 방향에서 차례로 걷어 낸 범위다. 걷어 낸 결과가 0칸이면 격자 전체를 돌려준다.

- [ ] **Step 4: `render.cjs`에 붙인다**

- 게임 CSV 레이아웃에서만 `outOfField(rows)`를 부른다. 스크린샷 레이아웃은 `cells`가 비고 `crop`이 전체다.
- 경기장 밖 칸의 바탕은 바닥 그림 대신 하늘색 한 색이다. 그 칸에는 바닥 그림자, 북쪽 타일의 그림자, `out-of-bounds` 표시를 그리지 않는다. 남쪽 타일이 솟아 덮는 부분과 목표물은 그대로 그린다.
- 타일 캐시의 키에 "경기장 밖" 여부와 하늘색을 넣는다.
- 합성이 끝난 뒤 `crop` 범위만 잘라 저장한다. 목표물 레이어와 검토 표시는 자르기 전에 합성한다.
- 골대 뒤 천(`addGoalBacks`)과 `standardGoals`는 `J` 칸을 지금처럼 다룬다.

- [ ] **Step 5: `make_maps.py`가 `crop`을 매니페스트에 적게 한다**

- [ ] **Step 6: 테스트 통과를 확인한다**

Run: `node --test .claude/skills/map-render/tests/*.test.cjs && (cd .claude/skills/map-render/scripts && python3 -B -m unittest)`
Expected: 전부 통과

- [ ] **Step 7: 게임 화면과 눈으로 대조한다**

Task 3의 Step 7과 같은 명령에 `--id 15001054 --id 15001222 --id 15000390 --id 15000971 --out .assets/2026-11-24-map-render-task4`를 써서 만든다. 결과 WebP와 게임 화면(`.assets/2026-11-24-map-audit/screens/11.webp`, `1.webp`, `5.webp`, `14.webp`)을 나란히 연다.

Expected:
- 15001054·15001222: 골대 옆 네 모서리가 하늘색이고 캔버스는 21×33칸 그대로다.
- 15000390: 21×17칸으로 잘리고, 좌우 골대와 점선이 게임 화면과 같은 칸에 있다.
- 15000971: 60×60칸 그대로다(가장자리가 물이라 `J`가 아니다).

- [ ] **Step 8: `SKILL.md`를 고친다**

"보이지 않는 벽(J)과 물(V)은 지면과 같게 표시한다" 문장을 다음 뜻으로 바꾼다: 가장자리와 이어진 `J`는 경기장 밖이라 테마의 하늘색으로 비우고, 통째로 빈 가장자리 줄은 자른다. 가장자리와 이어지지 않은 `J`와 `V`는 지면과 같게 그린다. 자른 범위는 매니페스트의 `crop`에 남는다.

- [ ] **Step 9: 커밋한다**

```bash
git add .claude/skills/map-render
git commit -m "feat(skills): 경기장 밖을 비우고 통째로 빈 줄을 자른다"
```

---

### Task 5: 공·골대·젬 스폰을 테마별로 그린다

**Files:**
- Modify: `scripts/tiles.cjs` (`ballArt`, `gemMine`, `objectArt`, 새 `goalNet`), `scripts/render.cjs` (`standardGoals`, `objectLayer`, 타일 안 목표물의 `objectArt` 호출)
- Test: `tests/object-art.test.cjs`, `tests/render.test.cjs`

**Interfaces:**
- Consumes: `layout.themeArt.ball`, `.goal`, `.gemSpawn` (Task 2).
- Produces:
  - `objectArt(object, variant = 0, theme, art = {})` — `art`는 `{ ball, goal, gemSpawn }`. 주지 않으면 `classic`, `classic`, `spawn_hole`.
  - `goalNet({ team, axis, length })` — `goalBanner`와 같은 원점·길이 규칙. `module.exports`에 더한다.
  - `ballArt(kind, ball)` — `kind === 'ball'`일 때 `ball`이 `football`이면 축구공, 아니면 지금의 갈색 공. `kind === 'puck'`은 언제나 새 퍽이다.
  - `gemMine(theme, gemSpawn)` — `gemSpawn`의 다섯 값마다 그림 하나.

게임 화면에서 잰 색(작은 미리보기의 표본이라 대략값이다):

| 그림 | 색 |
|---|---|
| 축구공 | 흰 바탕 `#f2f4f8` 안팎, 검은 오각형 무늬 |
| 퍽 | 빨간 테 `#c0303c` 안팎, 가운데 금색 `#e0a030` 안팎 |
| 그물 골대 | 빨강 팀 테두리 `#c12f3e`, 파랑 팀 테두리 `#2155ad`, 흰 그물 |

- [ ] **Step 1: 실패하는 테스트를 쓴다** (`tests/object-art.test.cjs`)

기존의 `sprite`·`bounds` 헬퍼를 쓴다. `centreColour(art)`는 그림을 `bounds`의 범위로 그려 그 범위 한가운데 픽셀의 `[r, g, b]`를 돌려주는 헬퍼다. 이 파일에 만든다. `goalNet`을 `require`에 더한다.

```js
test('the ball follows the theme: leather by default, a white football in the arena', async () => {
  const leather = objectArt({ kind: 'ball' }, 0, 'stadium', { ball: 'classic' });
  const football = objectArt({ kind: 'ball' }, 0, 'stadiumModern', { ball: 'football' });
  assert.equal(objectArt({ kind: 'ball' }, 0, 'stadium'), leather);
  assert.notEqual(football, leather);
  const [r, g, b] = await centreColour(football);              // 공의 밝은 면 한가운데
  assert.ok(r > 200 && g > 200 && b > 200, 'white panel');
});

test('the hockey puck is red with a gold centre, whatever the theme ball says', async () => {
  const puck = objectArt({ kind: 'puck' }, 0, 'glacier', { ball: 'airhockey' });
  assert.equal(objectArt({ kind: 'puck' }, 0, 'glacier', { ball: 'classic' }), puck);
  const [r, g, b] = await centreColour(puck);
  assert.ok(r > 180 && g > 120 && b < 110, 'gold centre');
});

test('each gem spawn name has its own art and an unknown name falls back to spawn_hole', async () => {
  const names = ['spawn_hole', 'retropolis_spawn_hole', 'hub_spawn_hole', 'coinfactory_spawn_hole', 'airhockey_spawn_hole'];
  const art = names.map(gemSpawn => objectArt({ kind: 'gem-mine' }, 0, 'canyon', { gemSpawn }));
  assert.equal(new Set(art).size, names.length);
  assert.equal(objectArt({ kind: 'gem-mine' }, 0, 'canyon', { gemSpawn: 'brand_new_hole' }), art[0]);
});

test('the net goal spans the same posts as the banner and is tinted by team', async () => {
  for (const team of ['red', 'blue']) {
    const net = goalNet({ team, axis: 'horizontal', length: 6 });
    assert.doesNotMatch(net, /undefined|NaN/);
    assert.deepEqual((await bounds(net)).slice(0, 2).map(Math.round), (await bounds(goalBanner({ team, axis: 'horizontal', length: 6 }))).slice(0, 2).map(Math.round));
  }
  assert.notEqual(goalNet({ team: 'red', axis: 'horizontal', length: 6 }), goalNet({ team: 'blue', axis: 'horizontal', length: 6 }));
});
```

`tests/render.test.cjs`에는 21×33 브롤볼 레이아웃(골대 기준점이 표준 자리에 있는 것, 기존 테스트의 픽스처)을 `themeArt.goal`만 `classic`과 `football`로 바꿔 두 번 그려, 두 결과의 픽셀이 다르고 `football` 쪽 골 구역 한가운데가 흰 그물 색(세 채널 모두 200 이상)인지 보는 테스트를 더한다. 60×60 5대5 브롤볼(모드 32)은 `football`을 줘도 `classic`과 픽셀이 같은지도 본다.

- [ ] **Step 2: 실패를 확인한다**

Run: `node --test .claude/skills/map-render/tests/object-art.test.cjs .claude/skills/map-render/tests/render.test.cjs`
Expected: 새 테스트가 실패(`goalNet is not a function` 등)

- [ ] **Step 3: 그림을 그린다**

- 축구공, 퍽, 그물 골대는 게임 화면 `.assets/2026-11-24-map-audit/screens/11.webp`(브롤볼)와 `1.webp`·`10.webp`(하키)를 열어 보고 그린다.
- 그물 골대는 위쪽 팀의 것은 격자의 0~2행 골 구역 위에, 아래쪽 팀의 것은 30~32행 위에 놓인다. 뒤쪽이 경기장 밖을 향한다. 세로(`axis: 'vertical'`)는 가로 그림을 돌려 쓴다.
- 젬 스폰은 지금의 `gemMine(theme)` 안에 있는 그림을 다음처럼 옮긴다: 기본 그림 → `spawn_hole`, `arcade` 그림 → `retropolis_spawn_hole`. `hub_spawn_hole`, `coinfactory_spawn_hole`, `airhockey_spawn_hole`은 BetterMapMaker의 `assets/Hub`, `assets/CoinFactory`, `assets/AirHockey` 폴더의 젬 스폰 그림을 임시 폴더에 받아 열어 보고 새로 그린 뒤 받은 파일을 지운다. `neon` 그림은 쓰는 기본 테마가 없으니 지운다.
- `standardGoals`는 `themeArt.goal`이 `football`이고 3대3 가로 골대일 때 `goalNet`을, 그 밖에는 `goalBanner`를 고른다. 5대5 세로 골대는 언제나 `goalBanner`다.

- [ ] **Step 4: 테스트 통과를 확인한다**

Run: `node --test .claude/skills/map-render/tests/*.test.cjs`
Expected: 전부 통과

- [ ] **Step 5: 게임 화면과 눈으로 대조한다**

`--id 15001054 --id 15001222 --id 15001266 --id 15000971 --out .assets/2026-11-24-map-render-task5`로 만든 WebP를 게임 화면(`11.webp`, `1.webp`, `10.webp`, `14.webp`)과 나란히 연다.

Expected: 15001054는 축구공과 그물 골대, 15001222·15001266은 퍽과 그물 골대, 15000971은 갈색 공과 좌우의 천 골대.

- [ ] **Step 6: 커밋한다**

```bash
git add .claude/skills/map-render
git commit -m "feat(skills): 공·골대·젬 스폰을 테마의 그림 이름으로 고른다"
```

---

### Task 6: 하키와 루프탑 타일을 게임에 맞춘다

**Files:**
- Modify: `scripts/materials.cjs` (`themes.glacier`, `themes.rooftop`, `rock`, `crate`, `barrel`, `fence`, `bumper`, `terrainArt`의 `wall` 분기)
- Test: `tests/materials.test.cjs`

**Interfaces:**
- Consumes: 스타일 이름 `glacier`(기본 테마 AirHockey), `rooftop`(기본 테마 Rooftop).
- Produces: `terrainArt`의 서명은 그대로다. 두 스타일의 색과 모양만 바뀐다.

게임 화면에서 잰 색(대략값):

| 스타일 | 요소(격자 기호) | 지금 | 게임 |
|---|---|---|---|
| `glacier` | 수풀 `F` | 파랑 | 분홍 `#df6d83` 계열 |
| `glacier` | 벽 `X`·`M` | 청록 | 파란 윗면에 빨간 테 `#c0303c` 계열 |
| `glacier` | 상자 `Y` | 주황 나무 상자 | 보라색 원뿔 둘 `#a35c8c` 계열 |
| `glacier` | 범퍼 `o` | 자주색 테의 금색 | 금색 고리를 쌓은 모양 `#cb9d31` 계열 |
| `rooftop` | 상자 `Y` | 주황 나무 상자 | 보라색 좌석 `#5456a5` 계열 |
| `rooftop` | 통 `C` | 주황 통 | 파란 통 `#485e94` 계열 |
| `rooftop` | 울타리 `N` | 가는 선과 기둥 | 주황 등이 달린 남색 상자 `#314777` 계열 |
| `rooftop` | 장식 벽 `T` | 선인장 | 창이 있는 남색 상자 |

- [ ] **Step 1: 실패하는 테스트를 쓴다** (`tests/materials.test.cjs`, 기존 `tile`·`pixel` 헬퍼 사용)

```js
const dominant = (bytes) => {                      // 바닥이 아닌 픽셀의 평균색
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < bytes.length; i += 3) { r += bytes[i]; g += bytes[i + 1]; b += bytes[i + 2]; n++; }
  return [r / n, g / n, b / n];
};

test('air hockey grass is pink and its blocks are blue with a red rim', async () => {
  const [r, g, b] = dominant(await tile('bush', 'glacier', 0));
  assert.ok(r > b && b > g && r > 170, 'pink grass');
  const wall = await tile('wall', 'glacier', 15, 0, 'X');
  const [wr, wg, wb] = pixel(wall, 12, 6);                       // 윗면
  assert.ok(wb > wr + 40 && wb > wg, 'blue top');
  const [er, eg, eb] = pixel(wall, 1, 6);                        // 테
  assert.ok(er > eb + 60 && er > eg + 60, 'red rim');
});

test('air hockey crates are cones, not wooden boxes', async () => {
  assert.notDeepEqual(await tile('crate', 'glacier', 15), await tile('crate', 'canyon', 15));
  const [r, g, b] = pixel(await tile('crate', 'glacier', 15), 6, 12);
  assert.ok(r > g + 30 && b > g + 20, 'purple cone');
});

test('rooftop seats and barrels are purple and blue, and the fence is a solid box', async () => {
  const [sr, sg, sb] = dominant(await tile('crate', 'rooftop', 15));
  assert.ok(sb > sr && sb > sg + 30, 'purple-blue seat');
  const [br, bg, bb] = dominant(await tile('barrel', 'rooftop', 15));
  assert.ok(bb > br + 20 && bb > bg, 'blue barrel');
  const fence = await tile('fence', 'rooftop', 15);
  const floor = await tile('ground', 'rooftop', 15);
  let covered = 0;
  for (let i = 0; i < fence.length; i += 3) if (fence[i] !== floor[i] || fence[i + 1] !== floor[i + 1] || fence[i + 2] !== floor[i + 2]) covered++;
  assert.ok(covered > 24 * 24 * 0.6, 'the fence covers most of its cell');
});

test('the pink hub look keeps its low rail', async () => {
  assert.notDeepEqual(await tile('fence', 'rooftopPink', 15), await tile('fence', 'rooftop', 15));
});
```

- [ ] **Step 2: 실패를 확인한다**

Run: `node --test .claude/skills/map-render/tests/materials.test.cjs`
Expected: 새 테스트 4개가 실패

- [ ] **Step 3: 그린다**

게임 화면 `1.webp`·`10.webp`(하키), `5.webp`(바스켓 브롤)를 열어 보고 위 표의 요소를 그린다. `render.cjs`의 `lowRail`(루프탑 울타리를 솟지 않게 하는 조건)은 `rooftopPink`에만 남긴다. `glacier`를 쓰는 다른 기본 테마는 없으므로 색을 바꿔도 다른 맵에 영향이 없다.

- [ ] **Step 4: 테스트 통과를 확인한다**

Run: `node --test .claude/skills/map-render/tests/*.test.cjs`
Expected: 전부 통과

- [ ] **Step 5: 게임 화면과 눈으로 대조한다**

`--id 15001222 --id 15001266 --id 15000390 --out .assets/2026-11-24-map-render-task6`으로 만들어 게임 화면과 나란히 연다. 표의 여덟 요소가 화면과 같은 색 계열과 실루엣인지 하나씩 확인하고, 어긋난 것은 고친 뒤 다시 만든다. 15001054도 함께 만들어 `stadiumModern`의 통이 게임 화면(`11.webp`)처럼 파란색인지 확인한다. 다르면 색만 맞춘다.

- [ ] **Step 6: 커밋한다**

```bash
git add .claude/skills/map-render
git commit -m "feat(skills): 하키와 루프탑의 타일을 게임 화면에 맞춘다"
```

---

### Task 7: 근거 판정을 보완한다

**Files:**
- Modify: `scripts/make_maps.py` (`source_origin`)
- Modify: `references/sources.md`
- Test: `scripts/test_make_maps.py`
- Modify(git 밖): `.assets/2026-11-23-map-depth-review/render-checks.json`

**Interfaces:**
- Produces: `source_origin(source) -> str` — Fandom과 SeeMeta를 가리키는 출처도 `"brawlify"`를 돌려준다.

- [ ] **Step 1: 실패하는 테스트를 쓴다** (`test_make_maps.py`)

```python
def test_fandom_and_seemeta_never_count_as_independent(self):
    for source in ({"origin": "fandom", "reference": "Bottom Two-Map.png"},
                   {"origin": "SeeMeta", "reference": "map page"},
                   {"origin": "wiki", "reference": "https://static.wikia.nocookie.net/brawlstars/images/7/79/Bottom_Two-Map.png"},
                   {"origin": "other", "reference": "https://brawlstars.fandom.com/wiki/Bottom_Two"},
                   {"origin": "other", "reference": "https://img.seemeta.com/_/w:600/x.webp"}):
        self.assertTrue(check_evidence(self.layout, "70.648", "abc", dict(self.check, sources=[source])), source)
    screen = {"origin": "game-screen", "reference": ".assets/2026-11-24-map-audit/screens/1.webp"}
    self.assertEqual(check_evidence(self.layout, "70.648", "abc", dict(self.check, sources=[screen])), [])
```

- [ ] **Step 2: 실패를 확인한다**

Run: `cd .claude/skills/map-render/scripts && python3 -B -m unittest test_make_maps -v`
Expected: 새 테스트 실패

- [ ] **Step 3: `source_origin`을 고친다**

출처 이름 `fandom`, `seemeta`와 호스트 `fandom.com`, `wikia.nocookie.net`, `seemeta.com`(하위 도메인 포함)을 Brawlify 계열에 더한다.

- [ ] **Step 4: 테스트 통과를 확인한다**

Run: `cd .claude/skills/map-render/scripts && python3 -B -m unittest -v`
Expected: 전부 OK

- [ ] **Step 5: 게임 화면으로 확인한 맵 네 개를 근거 파일에 적는다**

`.assets/2026-11-23-map-depth-review/render-checks.json`에 아래 네 항목을 더한다(같은 id가 이미 있으면 `sources`에 `game-screen` 출처를 더하고 `scope`를 합친다). `gridHash`는 Task 6에서 만든 `layouts/{id}.json`의 `gridHash`를 쓴다(15000971은 Task 5의 것).

| id | modeId | reference | sha256 | scope |
|---|---|---|---|---|
| 15001222 | 45 | `.assets/2026-11-24-map-audit/screens/1.webp` | `73e995f9182c964bee81465e8fd474ca4667640a858735d7c4eace0559728f7c` | 벽·수풀·범퍼·원뿔의 위치, 양쪽 골대와 중앙 퍽을 육안 대조 |
| 15001266 | 45 | `.assets/2026-11-24-map-audit/screens/10.webp` | `e88762b9d3f66d13cfd3cd2faf71c2df4432f04618f054c39502e08760ce4fbe` | 같음 |
| 15000390 | 22 | `.assets/2026-11-24-map-audit/screens/5.webp` | `65f48d0c75b2e69264e4545d28101f03e02a49c5efb2148a68e52fb15546b597` | 좌석·통·수풀의 위치, 좌우 골대와 중앙 공, 잘린 범위를 육안 대조 |
| 15000971 | 32 | `.assets/2026-11-24-map-audit/screens/14.webp` | `4a37c38385dfbd78cc02f55dcd45f095d014fc9ccfbb4bb6c7587e2cf2fec707` | 외곽 벽, 좌우 골대, 중앙 공의 위치를 육안 대조 |

`version`은 `70.648`, `origin`은 `game-screen`, `unresolved`는 `[]`다. 화면에 시즌 테마가 입혀져 있어 색은 대조하지 않았다는 것을 `scope` 끝에 적는다.

- [ ] **Step 6: `references/sources.md`를 고친다**

"맵별 근거 파일" 절에 Fandom·SeeMeta를 출처로 적어도 독립 근거로 세지 않는다는 문장을 넣는다. "70.648 모드별 판독"의 5대5 브롤볼 문단에서 "정렬한 1860×1860 참고 그림"에 기댄 설명은 그대로 두되, 골대는 테마가 아니라 모드로 고른다는 문장을 더한다.

- [ ] **Step 7: 커밋한다**

```bash
git add .claude/skills/map-render/scripts/make_maps.py .claude/skills/map-render/scripts/test_make_maps.py .claude/skills/map-render/references/sources.md
git commit -m "feat(skills): Fandom과 SeeMeta를 독립 근거로 세지 않는다"
```

---

### Task 8: 교체 도구를 만든다

**Files:**
- Create: `scripts/registered.py`, `scripts/review_sheets.cjs`, `scripts/upload_maps.py`
- Create: `scripts/test_registered.py`, `scripts/test_upload_maps.py`, `tests/review-sheets.test.cjs`
- Modify: `SKILL.md`

**Interfaces:**
- Produces:
  - `python3 registered.py --admin http://localhost:8080 --out DIR` → `DIR/inventory.json`(`[{"id", "modeId", "mapName"}]`), `DIR/event/map/{id}.webp`(올라가 있는 것만), `DIR/registered.json`(`{"<id>": {"imageUrl", "sha256", "bytes"} | null}`).
    - `inventory(events: list[dict], modes: list[dict]) -> list[dict]` — 관리자 API의 `GET /events`와 `GET /event-modes` 응답을 받아 인벤토리로 바꾼다.
  - `node review_sheets.cjs --candidate OUT --registered DIR [--screens DIR] --out DIR` → `DIR/changes.json`(`[{"id", "name", "baseTheme", "status", "change": "new" | "changed" | "same", "file"}]`), `DIR/sheets/{기본 테마}-{번호}.png`.
    - `classify(candidateItems, registered, hashOf) -> changes[]`
  - `python3 upload_maps.py --manifest OUT/manifest.json --approved IDS.txt --admin http://localhost:8080` → 등록하고 CDN에서 다시 받아 sha256을 견준다.
    - `plan_uploads(manifest: dict, approved: list[int]) -> list[tuple[int, Path]]`

- [ ] **Step 1: 실패하는 테스트를 쓴다**

`scripts/test_registered.py`
```python
import unittest
from registered import inventory

class InventoryTest(unittest.TestCase):
    def test_mode_name_becomes_mode_id_and_events_without_a_mode_are_reported(self):
        modes = [{"brawlStarsId": 20, "brawlStarsName": "KNOCKOUT"}]
        events = [{"brawlStarsId": 15001333, "modeBrawlStarsName": "KNOCKOUT", "mapName": "Stroke of Luck", "mapImageUrl": None},
                  {"brawlStarsId": 15000001, "modeBrawlStarsName": None, "mapName": None, "mapImageUrl": None}]
        self.assertEqual(inventory(events, modes), [{"id": 15001333, "modeId": 20, "mapName": "Stroke of Luck"}])
        with self.assertRaisesRegex(ValueError, "UNKNOWN"):
            inventory([dict(events[0], modeBrawlStarsName="UNKNOWN")], modes)
```

`scripts/test_upload_maps.py`
```python
import unittest
from pathlib import Path
from upload_maps import plan_uploads

MANIFEST = {"items": [
    {"id": 1, "status": "ready", "file": "event/map/1.webp"},
    {"id": 2, "status": "review", "file": "review/event/map/2.webp"},
    {"id": 3, "status": "error"},
]}

class PlanTest(unittest.TestCase):
    def test_only_approved_rendered_maps_are_planned(self):
        self.assertEqual(plan_uploads(MANIFEST, [2, 1]), [(1, Path("event/map/1.webp")), (2, Path("review/event/map/2.webp"))])

    def test_unknown_duplicate_or_unrendered_ids_stop_the_whole_run(self):
        for bad in ([4], [3], [1, 1], []):
            with self.assertRaises(ValueError):
                plan_uploads(MANIFEST, bad)
```

`tests/review-sheets.test.cjs`
```js
const test = require('node:test');
const assert = require('node:assert/strict');
const { classify } = require('../scripts/review_sheets.cjs');

test('maps are new, changed or the same by hash, and unrendered maps are left out', () => {
  const items = [
    { id: 1, name: 'A', status: 'ready', file: 'event/map/1.webp', appearance: { baseTheme: 'Default' } },
    { id: 2, name: 'B', status: 'review', file: 'review/event/map/2.webp', appearance: { baseTheme: 'Hub' } },
    { id: 3, name: 'C', status: 'ready', file: 'event/map/3.webp', appearance: { baseTheme: 'Default' } },
    { id: 4, name: 'D', status: 'missing' },
  ];
  const registered = { 1: { sha256: 'aa' }, 2: null, 3: { sha256: 'cc' } };
  const hashOf = file => ({ 'event/map/1.webp': 'aa', 'review/event/map/2.webp': 'bb', 'event/map/3.webp': 'zz' })[file];
  assert.deepEqual(classify(items, registered, hashOf).map(c => [c.id, c.change, c.baseTheme]),
    [[1, 'same', 'Default'], [2, 'new', 'Hub'], [3, 'changed', 'Default']]);
});
```

- [ ] **Step 2: 실패를 확인한다**

Run: `(cd .claude/skills/map-render/scripts && python3 -B -m unittest test_registered test_upload_maps -v); node --test .claude/skills/map-render/tests/review-sheets.test.cjs`
Expected: 모듈이 없어 실패

- [ ] **Step 3: 세 스크립트를 쓴다**

- `registered.py`: `GET {admin}/events`, `GET {admin}/event-modes`를 읽는다. `mapName`이 없는 이벤트는 인벤토리에서 뺀다. `mapImageUrl`이 있는 이벤트는 그 주소에서 받아 저장하고 sha256을 적는다. 받기에 실패한 것은 `registered.json`에 `{"error": "<이유>"}`로 적고 종료 코드 2로 끝낸다.
- `review_sheets.cjs`: `change`가 `same`이 아닌 맵을 기본 테마별로 묶어 한 장에 여섯 맵씩 싣는다. 맵마다 왼쪽부터 "운영 이미지(없으면 빈 칸) | 새 그림 | 게임 화면(`--screens`에 `{id}.webp`가 있을 때)". 높이는 560px로 맞춘다. 검토 상태인 맵은 새 그림에 빨간 테두리를 두른다. 표준 출력에는 기본 테마별 `new`·`changed`·`same` 개수를 JSON으로 낸다.
- `upload_maps.py`: 승인 파일은 한 줄에 id 하나다. 맵마다 `PUT {admin}/events/{id}/image`(multipart, `file`, `image/webp`)를 보내고, `https://cdn.imstargg.com/event/map/{id}.webp`를 받아 로컬 파일과 sha256을 견준다. 하나라도 실패하면 남은 것을 계속 처리한 뒤 실패한 id를 적고 종료 코드 2로 끝낸다. `--dry-run`은 계획만 출력한다.

- [ ] **Step 4: 테스트 통과를 확인한다**

Run: `node --test .claude/skills/map-render/tests/*.test.cjs && (cd .claude/skills/map-render/scripts && python3 -B -m unittest)`
Expected: 전부 통과

- [ ] **Step 5: `SKILL.md`의 "관리자 API로 등록" 절을 고친다**

한 장씩 올리는 `curl` 예시는 남긴다. 그 아래에 묶음 교체 절차를 넣는다: `registered.py`로 목록과 운영 이미지를 받는다 → 전체를 다시 만든다 → `review_sheets.cjs`로 달라진 맵의 비교본을 만든다 → 사용자가 승인한 id만 파일에 적는다 → `upload_maps.py --dry-run`으로 확인한 뒤 올린다. 사용자가 승인하지 않은 id는 올리지 않는다는 문장을 넣는다.

- [ ] **Step 6: 커밋한다**

```bash
git add .claude/skills/map-render
git commit -m "feat(skills): 달라진 맵 이미지를 승인받아 교체하는 도구를 더한다"
```

---

### Task 9: 전체를 다시 만들고 교체 목록을 승인받는다

코드를 바꾸지 않는 실행 태스크다. core-admin이 로컬에서 떠 있어야 한다(IntelliJ, prod 프로필, `localhost:8080`). 떠 있지 않으면 사용자에게 띄워 달라고 한다.

**Files:**
- Create(git 밖): `.assets/2026-11-24-map-registered/`, `.assets/2026-11-24-map-render-v5/`, `.assets/2026-11-24-map-review/`

- [ ] **Step 1: 등록 맵 목록과 운영 이미지를 받는다**

Run: `python3 -B .claude/skills/map-render/scripts/registered.py --admin http://localhost:8080 --out .assets/2026-11-24-map-registered`
Expected: `inventory.json`에 716개 이상. 716개보다 많으면 새 이벤트가 등록된 것이다.

- [ ] **Step 2: 새 이벤트가 있으면 기본 테마를 다시 계산한다**

Run: Task 1의 Step 6 명령을 새 인벤토리로 돌리되 `resolve`에 `--previous`로 기존 `references/base-themes.json`의 사본을 준다.
Expected: `changed`는 비어 있고 `added`에 새 이벤트만 있다. `changed`가 비어 있지 않으면 멈추고 사용자에게 보고한다. 파일이 바뀌었으면 `docs(skills): 새 이벤트의 기본 테마를 더한다`로 커밋한다.

- [ ] **Step 3: 전체를 다시 만든다**

Run:
```bash
S=.assets/2026-11-23-map-render-study
python3 -B .claude/skills/map-render/scripts/make_maps.py --inventory .assets/2026-11-24-map-registered/inventory.json --data $S/game-data-70.648 --provenance $S/provenance.json --checks .assets/2026-11-23-map-depth-review/render-checks.json --out .assets/2026-11-24-map-render-v5
```
Expected: `missing`과 `error`가 0. `ready + review`가 인벤토리 수와 같다.

- [ ] **Step 4: 결과를 검산한다**

- 매니페스트의 모든 항목에 `appearance.source == "base-theme"`이 있다.
- 같은 `appearance.baseTheme`인 항목은 `appearance.theme`과 `appearance.floor`가 모두 같다.
- 모든 WebP가 디코딩되고 픽셀 크기가 `crop`의 칸 수 × 칸 크기에 세로로 `crop.headroom`을 더한 값과 같다.
- `crop`이 격자 전체가 아닌 맵을 모드별로 센다. 바스켓 브롤 11개는 모두 21×17칸이어야 한다. 그 밖에 잘린 모드와 잘린 크기를 목록으로 적어 Step 7의 보고에 넣는다.

- [ ] **Step 5: 모드별 대표 맵의 목표물을 점검한다**

모드마다 맵 하나씩 WebP를 열어 목표물의 색과 모양이 기본 테마와 어울리는지 본다. 쇼다운은 기본 테마(DefaultShowdown, ArcadeShowdown)마다 하나씩 열어 파워 큐브 상자가 그 테마의 상자와 어울리는지도 본다. 어긋난 것을 "모드, 맵 id, 목표물, 어긋난 점"의 표로 적는다. 이 표의 항목은 고치지 않는다. 사용자와 범위를 다시 정한다.

- [ ] **Step 6: 비교본을 만든다**

Run: `node .claude/skills/map-render/scripts/review_sheets.cjs --candidate .assets/2026-11-24-map-render-v5 --registered .assets/2026-11-24-map-registered --screens .assets/2026-11-24-map-audit/screens-by-id --out .assets/2026-11-24-map-review`

`screens-by-id`는 화면 14장을 이벤트 id 이름으로 복사한 폴더다: 1→15001222, 2→15001278, 3→15001383, 4→15001279, 5→15000390, 6→15001333, 7→15000990, 8→15001274, 10→15001266, 11→15001054, 12→15001394, 13→15001388, 14→15000971. 맵 미리보기 부분만 잘라 넣는다(21×33 맵은 왼쪽 위 (455, 200)에서 398×618, 골대가 있는 맵은 (450, 178)에서 406×644, 정사각 맵은 (398, 203)에서 610×609, 바스켓 브롤은 (455, 345)에서 398×327).

- [ ] **Step 7: 사용자에게 보고하고 승인을 받는다**

보고에 넣는다.
- 기본 테마 묶음별 `new`·`changed`·`same` 개수와 비교본의 경로.
- 묶음마다 "게임 화면으로 맞춤"(AirHockey, Rooftop, BBArena) 또는 "화면 없이 맞춤"(그 밖).
- 검토 상태인 맵의 수와 사유별 개수.
- Step 5의 표.
- 화면을 받지 못해 맞추지 못한 타일 세트(기본, `oasis_`, `coinfactory_`, `mine_`, `arcade_`, `hub_`)와 받고 싶은 화면 목록(설계 문서의 "필요한 자료").

**여기서 멈춘다.** 사용자가 올릴 묶음이나 id를 정해 줄 때까지 등록하지 않는다.

- [ ] **Step 8: 승인된 목록만 등록한다**

승인된 id를 `.assets/2026-11-24-map-review/approved.txt`에 적는다.

Run:
```bash
python3 -B .claude/skills/map-render/scripts/upload_maps.py --manifest .assets/2026-11-24-map-render-v5/manifest.json --approved .assets/2026-11-24-map-review/approved.txt --admin http://localhost:8080 --dry-run
python3 -B .claude/skills/map-render/scripts/upload_maps.py --manifest .assets/2026-11-24-map-render-v5/manifest.json --approved .assets/2026-11-24-map-review/approved.txt --admin http://localhost:8080
```
Expected: 첫 명령의 개수가 승인 목록과 같다. 둘째 명령이 종료 코드 0으로 끝나고 실패한 id가 없다.

- [ ] **Step 9: 등록 결과를 보고한다**

올린 수, CDN에서 해시가 맞은 수, 올리지 않고 남긴 묶음을 적는다.
