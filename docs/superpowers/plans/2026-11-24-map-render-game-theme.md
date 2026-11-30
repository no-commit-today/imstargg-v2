# 맵 이미지를 게임의 현재 테마로 그리기 구현 계획 (1차)

> 이 계획은 [게임 그림 설계](../specs/2026-11-25-map-render-game-art-design.md)와 [그 구현 계획](2026-11-25-map-render-game-art.md)이 대신한다.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 맵의 외형을 게임 데이터의 현재 테마와 타일 세트로 정하고, 그림이 없는 타일 세트의 맵이 운영에 올라가지 않게 막고, 지금 있는 타일 세트 9개와 골대·퍽·경기장 밖·울타리를 게임에 맞춘다.

**Architecture:** 판독 단계(Python)가 이벤트의 `LocationTheme`과 그 테마 행의 타일 세트·바닥색·목표물 종류를 레이아웃에 싣는다. 렌더 단계(Node)는 타일 세트 표(`tilesets.cjs`)에서 스타일과 "근거 없는 기호"를 찾아 그리고, 그림이 없거나 근거가 없는 경우를 검토 이슈로 알린다. 업로드 도구는 그 이슈가 붙은 맵을 거부한다.

**Tech Stack:** Python 3.11+ 표준 라이브러리(`unittest`), Node.js `node:test`, sharp, SVG → WebP.

**Spec:** [docs/superpowers/specs/2026-11-24-map-render-game-theme-design.md](../specs/2026-11-24-map-render-game-theme-design.md). 이 계획은 설계 7절의 1·2단계다. 새 타일 세트 13개(3단계)는 다음 계획이다.

## Global Constraints

- 작업 위치는 워크트리 `.claude/worktrees/map-render-theme`의 `.claude/skills/map-render/`다. 브랜치는 `feature/map-render-base-theme`이고 이름은 바꾸지 않는다. push와 PR 생성은 하지 않는다.
- 근거 자료는 커밋하지 않는다. 메인 체크아웃의 `.assets/` 아래에 있고 아래에서는 `$A`로 적는다. 게임 타일은 `$A/2026-11-24-bmm-reference/assets/{폴더}/`, 게임 화면은 `$A/2026-11-24-map-audit/screens/{번호}.webp`와 `screens2/{번호}.png`, 비교 도구는 `$A/2026-11-24-map-theme-check/tools/`다.
- 게임의 타일 그림이나 다른 사이트의 그림을 저장소와 결과물에 넣지 않는다. 근거 그림은 열어 보기만 하고 SVG는 직접 그린다.
- 근거의 순서는 게임 화면, 게임 타일 폴더에 실제로 있는 그림, 같은 테마로 확인된 Brawlify 그림이다.
- 스타일 이름(`canyon`, `badlands`, `stadium`, `stadiumModern`, `factory`, `mine`, `rooftop`, `arcade`, `rooftopPink`, `glacier`)은 바꾸지 않는다.
- 배치와 요소의 위치는 게임 CSV가 정한다. 격자를 바꾸지 않는다.
- 테스트 실행: `node --test .claude/skills/map-render/tests/*.test.cjs`, `cd .claude/skills/map-render/scripts && python3 -B -m unittest`. 시작 시점에 Node 75개, Python 53개가 통과한다.
- 평일 09~18시(KST)에 만드는 커밋은 시각을 같은 날 08시 이전으로 옮긴다(`GIT_AUTHOR_DATE`와 `GIT_COMMITTER_DATE`를 같은 값으로). 앞 커밋보다 뒤 시각이어야 하고 미래 시각은 쓰지 않는다. 그 밖의 시간에는 실제 시각을 쓴다.
- 커밋 메시지는 저장소의 한국어 규칙(`feat(skills):`, `fix(skills):`, `docs(skills):` 뒤에 "~한다")을 따르고, 끝에 `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`를 붙인다.
- 운영 등록(`PUT /events/{id}/image`)은 Task 11의 사용자 승인 뒤에만 한다.
- 이름은 용어 사전(`docs/superglossary/glossary.md`)을 따른다.
- 게임 버전은 `70.648`이다.

## Review Focus

1. 이벤트의 테마 이름이 테마 표에 없으면(데이터가 어긋난 덤프) 그 이벤트만 `input-error`가 되고 나머지 맵은 계속 만들어진다. → Task 1
2. 처음 보는 타일 세트 이름이 와도 예외가 나지 않고, 대체 그림과 `missing-tile-art` 이슈로 검토 상태가 된다. → Task 1
3. 미리보기 바닥색이 빈 테마는 색이 `NaN`이 되지 않고 스타일 자체의 바닥색으로 그려진다. → Task 1
4. 승인 목록에 그림 없는 맵과 정상 맵이 섞여 있으면 한 장도 올리지 않는다. → Task 2
5. 투명한 경기장 밖 칸에 걸친 솟은 타일과 골대 그림은 잘리거나 비치지 않는다. → Task 3

---

## 파일 구성

| 파일 | 책임 | 변경 |
|---|---|---|
| `scripts/tilesets.cjs` | 타일 세트 → 스타일, 근거 없는 기호, 그림 없음 판정 | 새로 |
| `scripts/appearance.cjs` | 레이아웃에서 스타일과 바닥색 고르기 | 다시 씀 |
| `scripts/layout.py` | 현재 테마와 그 타일 세트를 레이아웃에 싣기 | 수정 |
| `scripts/make_maps.py` | 스크린샷 전용 맵 표시, 매니페스트에 타일 세트 | 수정 |
| `scripts/render.cjs` | 그림 없음 이슈, 경기장 밖 처리 | 수정 |
| `scripts/tiles.cjs` | 위쪽 골대, 퍽 | 수정 |
| `scripts/materials.cjs` | 울타리, 타일 세트별 요소 | 수정 |
| `scripts/upload_maps.py` | 그림 없는 맵 거부 | 수정 |
| `scripts/review_sheets.cjs` | 타일 세트별 묶음, 그림 없음 묶음, 테마 변경 목록 | 수정 |
| `scripts/board.py` | 시험판 레이아웃 만들기 | 새로 |
| `scripts/base_theme.py`, `scripts/test_base_theme.py`, `references/base-themes.json`, `references/theme-history.json` | 기본 테마 규칙 | 삭제 |
| `SKILL.md`, `references/sources.md` | 사용법과 근거 | 수정 |

타일 세트 9개의 요소별 근거(이 계획에서 확정한 것):

| 타일 세트 | 스타일 | 게임 타일 폴더에 있는 것 | Brawlify 같은 테마로 확인한 것 | 근거 없음 |
|---|---|---|---|---|
| (기본) | `canyon`, `badlands` | M X T Y C F B a N | | |
| `mine_` | `mine` | M X T C F a | Y B (15000007, 15000703) | |
| `hub_` | `rooftopPink` | M X T Y C F B a | | |
| `oasis_` | `stadium` | M X F B | Y C T a (15000024, 15000762, 15000929) | |
| `bbarena_` | `stadiumModern` | M Y C F B | X T (15000236) | a |
| `arcade_` | `arcade` | M X T C F B | Y (15000701) | a |
| `rooftop_` | `rooftop` | M X T Y C F B a | | |
| `coinfactory_` | `factory` | M X T Y C F B a W | | |
| `airhockey_` | `glacier` | M X T Y C F B a | | |

등록된 맵이 쓰지 않아 이 계획에서 그리지 않는 요소는 "근거 없는 기호"로 남긴다: `rooftop_`의 B·a, `airhockey_`의 T·C·B, `arcade_`의 a, `bbarena_`의 a.

---

### Task 1: 테마 기준 전환

**Files:**
- Create: `scripts/tilesets.cjs`, `tests/tilesets.test.cjs`
- Modify: `scripts/layout.py`, `scripts/make_maps.py`, `scripts/appearance.cjs`, `scripts/render.cjs`, `scripts/test_layout.py`, `scripts/test_make_maps.py`, `tests/appearance.test.cjs`, `tests/render.test.cjs`, `SKILL.md`(30~46행)
- Delete: `scripts/base_theme.py`, `scripts/test_base_theme.py`, `references/base-themes.json`, `references/theme-history.json`

**Interfaces:**
- Produces (레이아웃 JSON): `environment`는 이벤트의 `LocationTheme`. `themeArt`는 `{tileSet, floor, ball, goal, gemSpawn}`이고 `tileSet`은 그 테마 행의 `TileSetPrefix`(기본 타일 세트는 `""`), `floor`는 `[r, g, b]` 또는 `None`. `baseTheme`, `baseThemeStep`, `themeArt.sky`는 없다.
- Produces (Python): `GameData(csv_directory)`. `MissingBaseTheme`은 없다.
- Produces (`tilesets.cjs`): `lookFor(tileSet, environment) -> {style} | null`, `missingArt(tileSet, environment, symbols) -> string | null`.
- Produces (`appearance.cjs`): `appearance(layout, modeTheme) -> {theme, source, environment, tileSet?, floor?}`. `source`는 `'tile-set'` 또는 `'mode'`. `styleOf`와 `fallbackTheme`은 없다.
- Produces (렌더 결과와 매니페스트): 그림 없는 타일 세트는 이슈 `{kind: 'missing-tile-art', reason: 'No art for tile set puzzleworld_'}`. 매니페스트 항목에 `tileSet`.
- Produces (make_maps): 스크린샷으로만 읽은 레이아웃에 이슈 `{kind: 'screenshot-only', reason: 'Layout read from a screenshot alone'}`.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

`tests/tilesets.test.cjs`:

```js
const test = require('node:test');
const assert = require('node:assert/strict');
const { lookFor, missingArt } = require('../scripts/tilesets.cjs');

test('each drawn tile set names its style', () => {
  const names = ['', 'mine_', 'hub_', 'oasis_', 'bbarena_', 'arcade_', 'rooftop_', 'coinfactory_', 'airhockey_'];
  assert.deepEqual(names.map(name => lookFor(name, 'Any').style),
    ['canyon', 'mine', 'rooftopPink', 'stadium', 'stadiumModern', 'arcade', 'rooftop', 'factory', 'glacier']);
});

test('the default tile set keeps wheat grass for showdown themes only', () => {
  for (const theme of ['DefaultShowdown', 'IslandShowdown', 'DefaultLargeShowdown']) assert.equal(lookFor('', theme).style, 'badlands');
  assert.equal(lookFor('', 'Default').style, 'canyon');
});

test('a tile set without art is not guessed', () => {
  assert.equal(lookFor('puzzleworld_', 'PuzzleWorld'), null);
  assert.equal(missingArt('puzzleworld_', 'PuzzleWorld', 'M.F'), 'No art for tile set puzzleworld_');
  assert.equal(missingArt('', 'Default', 'MXTYCFBa'), null);
});
```

`tests/appearance.test.cjs`는 통째로 바꾼다:

```js
const test = require('node:test');
const assert = require('node:assert/strict');
const { appearance } = require('../scripts/appearance.cjs');

test('the tile set picks the look and the theme row gives the floor', () => {
  assert.deepEqual(appearance({ sourceType: 'game-csv', environment: 'Hub', themeArt: { tileSet: 'hub_', floor: [158, 85, 113] } }, 'mine'),
    { theme: 'rooftopPink', source: 'tile-set', environment: 'Hub', tileSet: 'hub_', floor: ['#96516b', '#9e5571'] });
});

test('a tile set without art keeps the theme floor on the default elements', () => {
  assert.deepEqual(appearance({ sourceType: 'game-csv', environment: 'PuzzleWorld', themeArt: { tileSet: 'puzzleworld_', floor: [68, 70, 154] } }, 'mine'),
    { theme: 'canyon', source: 'tile-set', environment: 'PuzzleWorld', tileSet: 'puzzleworld_', floor: ['#414392', '#44469a'] });
});

test('a missing preview colour keeps the look’s own floor', () => {
  assert.deepEqual(appearance({ sourceType: 'game-csv', environment: 'Mine', themeArt: { tileSet: 'mine_', floor: null } }, 'canyon'),
    { theme: 'mine', source: 'tile-set', environment: 'Mine', tileSet: 'mine_' });
});

test('a layout without theme art falls back to the mode look', () => {
  assert.deepEqual(appearance({ sourceType: 'screenshot', environment: 'unknown' }, 'stadium'),
    { theme: 'stadium', source: 'mode', environment: 'unknown' });
});
```

`tests/render.test.cjs`에 더한다(`renderTo`는 그 파일의 기존 도우미다):

```js
test('a tile set without art is reported and still drawn', async () => {
  const result = await renderTo({ id: 7, modeId: 0, mode: 'GemGrab', sourceType: 'game-csv', environment: 'PuzzleWorld',
    themeArt: { tileSet: 'puzzleworld_', floor: [68, 70, 154], ball: 'classic', goal: 'classic', gemSpawn: 'spawn_hole' },
    rows: ['M.', '..'], legend: { M: 'wall', '.': 'ground' }, objects: [], issues: [] });
  assert.deepEqual(result.issues.filter(i => i.kind === 'missing-tile-art'),
    [{ kind: 'missing-tile-art', reason: 'No art for tile set puzzleworld_' }]);
  assert.equal(result.theme, 'canyon');
});
```

같은 파일의 기존 픽스처에서 `baseTheme`, `baseThemeStep`을 지우고 `themeArt.tileSet`을 넣는다: Rooftop은 `'rooftop_'`, Default와 IslandShowdown은 `''`, BBArena는 `'bbarena_'`, Hub는 `'hub_'`.

`scripts/test_layout.py`: `THEME_COLUMNS`를 `"Name TileSetPrefix MapPreviewBGColorRed MapPreviewBGColorGreen MapPreviewBGColorBlue MapPreviewBallExportName MapPreviewGoal1ExportName MapPreviewGemGrabSpawnHoleExportName"`으로 바꾸고, `fixture`에서 `base_themes` 인자를 없애고 `theme="Rink"` 인자(모든 이벤트의 `LocationTheme`)를 더한다. 기본 테마 테스트 다섯 개(`test_layout_carries_base_theme_and_its_preview_art`부터 `test_event_without_a_base_theme_is_refused`까지)를 아래로 바꾼다:

```python
    def test_layout_carries_the_current_theme_and_its_tile_set(self):
        themes = [("Hub", "hub_", "158", "85", "113", "icon_hud_brawl_ball", "brawl_ball_goal_red", "hub_spawn_hole")]
        layout = self.event(self.fixture(["1234"], ["Showdown"], themes=themes, theme="Hub"))
        self.assertEqual(layout["environment"], "Hub")
        self.assertEqual(layout["themeArt"], {"tileSet": "hub_", "floor": [158, 85, 113], "ball": "classic",
                                              "goal": "classic", "gemSpawn": "hub_spawn_hole"})
        self.assertNotIn("baseTheme", layout)
        self.assertNotIn("baseThemeStep", layout)

    def test_blank_theme_cells_mean_the_default_tile_set_and_classic_art(self):
        layout = self.event(self.fixture(["1234"], ["Showdown"]))
        self.assertEqual(layout["themeArt"], {"tileSet": "", "floor": None, "ball": "classic",
                                              "goal": "classic", "gemSpawn": "spawn_hole"})

    def test_partial_colour_and_airhockey_ball(self):
        themes = [("Rink", "airhockey_", "131", "", "235", "icon_hud_brawl_ball_airhockey",
                   "brawl_ball_goal_football_red", "airhockey_spawn_hole")]
        art = self.event(self.fixture(["1234"], ["Showdown"], themes=themes))["themeArt"]
        self.assertEqual((art["floor"], art["ball"], art["goal"]), (None, "airhockey", "football"))

    def test_theme_missing_from_the_theme_table_is_an_error(self):
        data = self.fixture(["1234"], ["Showdown"], themes=[("Other",) + ("",) * 7])
        with self.assertRaisesRegex(ValueError, "Theme Rink is missing from location_themes.csv"):
            self.event(data)
```

`scripts/test_make_maps.py`: `MissingBaseThemeTest`를 `ThemeTest`로 바꾼다. 그 클래스의 `build_items` 도우미는 그대로 쓴다.

```python
    def test_a_screenshot_only_layout_always_goes_to_review(self):
        item = self.build_items({"imageSha256": "0" * 64, "version": "70.648"})
        self.assertEqual(item["status"], "review")
        self.assertIn({"kind": "screenshot-only", "reason": "Layout read from a screenshot alone"}, item["issues"])

    def test_a_csv_layout_has_no_such_issue_and_records_its_tile_set(self):
        item = self.build_items({"themeArt": {"tileSet": "hub_", "floor": [158, 85, 113]}})
        self.assertNotIn("screenshot-only", [issue["kind"] for issue in item["issues"]])
        self.assertEqual(item["tileSet"], "hub_")

    def test_a_theme_missing_from_the_table_is_an_input_error_and_the_run_continues(self):
        # event 2's layout() raises ValueError("Theme Ghost is missing from location_themes.csv"); events 1 and 3 render
        items = self.build_three(fail=2, error=ValueError("Theme Ghost is missing from location_themes.csv"))
        self.assertEqual([item["status"] for item in items.values()], ["ready", "error", "ready"])
        self.assertEqual(items[2]["issues"], [{"kind": "input-error",
                                               "reason": "Theme Ghost is missing from location_themes.csv"}])
```

`build_three`는 기존 `test_build_records_the_event_as_missing_and_keeps_going`의 준비 코드를 도우미로 뽑은 것이다. 그 테스트는 지운다.

- [ ] **Step 2: 테스트가 실패하는지 확인한다**

Run: `node --test .claude/skills/map-render/tests/*.test.cjs; (cd .claude/skills/map-render/scripts && python3 -B -m unittest)`
Expected: `tilesets.test.cjs`는 모듈이 없어 실패, 새 appearance·layout·make_maps 테스트 실패.

- [ ] **Step 3: `scripts/tilesets.cjs`를 만든다**

타일 세트 이름 → `{style}` 표와 두 함수를 둔다. 표의 값은 Step 1의 첫 테스트와 같다. 기본 타일 세트(`''`)는 테마 이름에 `Showdown`이 들어가면 `badlands`, 아니면 `canyon`이다. 이 예외는 이 파일에만 둔다. `missingArt`는 표에 없는 타일 세트에 `No art for tile set <이름>`을, 그 밖에는 `null`을 돌려준다(`symbols`는 Task 2에서 쓴다).

- [ ] **Step 4: `scripts/layout.py`와 `scripts/make_maps.py`를 고친다**

- `theme_art(row)`는 `{"tileSet": row["TileSetPrefix"], "floor", "ball", "goal", "gemSpawn"}`을 돌려준다. 하늘색은 읽지 않는다. 테마 표의 필수 열에 `TileSetPrefix`를 더하고 하늘색 열을 뺀다.
- `GameData.__init__(self, csv_directory)`. `layout()`은 `location["LocationTheme"]`으로 `theme_art`를 찾고, 없으면 `ValueError(f"Theme {name} is missing from location_themes.csv")`를 던진다.
- `make_maps.py`: `MissingBaseTheme` 분기와 `missing-base-theme` 이슈를 지운다. `source == "screenshot"`인 레이아웃에 `screenshot-only` 이슈를 붙인다. 스크린샷으로만 읽은 레이아웃은 `--data`가 있고 그 `environment`가 테마 표에 있으면 `themeArt`를 그 테마 행으로 채운다. 매니페스트 항목에 `tileSet=layout.get("themeArt", {}).get("tileSet")`을 적는다.

- [ ] **Step 5: `scripts/appearance.cjs`와 `scripts/render.cjs`를 고친다**

- `appearance(layout, modeTheme)`: `layout.themeArt`에 `tileSet`이 있으면(빈 문자열 포함) `lookFor`로 스타일을 찾고, 없는 타일 세트면 `canyon`으로 그린다. 그 밖에는 `{theme: modeTheme, source: 'mode', environment}`. 바닥색 계산(미리보기 색과 그 0.95배, 반올림)은 지금과 같다. 테마 이름을 스타일에 잇던 `styles`·`environments` 표를 지운다.
- `render.cjs`: `sourceType === 'game-csv'`이고 `themeArt.tileSet`이 있는 레이아웃에서 `missingArt(tileSet, environment, 격자에 나온 문자들)`이 문자열이면 `issues`에 `{kind: 'missing-tile-art', reason}`을 넣는다.

- [ ] **Step 6: 기본 테마 파일을 지우고 `SKILL.md`를 고친다**

`git rm` 대상은 위 Files의 Delete 네 개다. `SKILL.md` 30~46행(기본 테마 설명과 `base_theme.py` 명령)을 다음 내용으로 바꾼다: 외형은 최신 게임 데이터에 적힌 그 맵의 테마(`environment`)와 그 테마의 타일 세트로 정한다. 테마가 바뀌면 그림도 바뀐다. 타일 세트 그림이 없으면 `missing-tile-art`로 검토 상태가 된다. 스크린샷으로만 읽은 맵은 `screenshot-only`로 검토 상태가 된다.

- [ ] **Step 7: 전체 테스트가 통과하는지 확인한다**

Run: Step 2와 같은 명령. Expected: 실패 0.

- [ ] **Step 8: 커밋한다**

```bash
git add -A .claude/skills/map-render
git commit -m "feat(skills): 맵의 외형을 게임 데이터의 현재 테마와 타일 세트로 정한다"
```

---

### Task 2: 근거 없는 요소와 그림 없는 맵 막기

**Files:**
- Modify: `scripts/tilesets.cjs`, `scripts/upload_maps.py`, `scripts/review_sheets.cjs`, `tests/tilesets.test.cjs`, `tests/render.test.cjs`, `tests/review-sheets.test.cjs`, `scripts/test_upload_maps.py`, `SKILL.md`(교체 절차)

**Interfaces:**
- Consumes: Task 1의 `lookFor`, `missingArt`, 매니페스트 항목의 `environment`·`issues`·`appearance.tileSet`.
- Produces (`tilesets.cjs`): `lookFor(...) -> {style, unverified}`. `unverified`는 근거 없는 기호를 이은 문자열. `missingArt(tileSet, environment, symbols)`는 `symbols`에 근거 없는 기호가 있으면 `No verified art for B, T in tile set airhockey_`처럼 기호를 문자 코드 순으로 적는다.
- Produces (`upload_maps.py`): `plan_uploads`가 `ValueError("Ids without tile art: [2]")`.
- Produces (`review_sheets.cjs`): `classify(items, registered, hashOf) -> [{id, name, group, tileSet, environment, status, change, file, noArt}]`. `group`은 타일 세트 이름이고 기본 타일 세트는 `'default'`. `counts(changes) -> {group: {new, changed, same, noArt}}`. `themeChanges(items, previousItems) -> [{id, from, to}]`. CLI에 `--previous <manifest.json>`.

이 태스크가 끝났을 때 `unverified`의 값:

| 타일 세트 | unverified |
|---|---|
| `''` | `''` |
| `mine_` | `'a'` |
| `hub_` | `'MXTYCBa'` |
| `oasis_` | `'X'` |
| `bbarena_` | `'XTBa'` |
| `arcade_` | `'XTCa'` |
| `rooftop_` | `'MXBa'` |
| `coinfactory_` | `'MXTYCBaW'` |
| `airhockey_` | `'TCBa'` |

뒤 태스크가 요소를 그릴 때마다 이 표에서 기호를 지운다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

`tests/tilesets.test.cjs`에 더한다:

```js
test('elements not yet matched to evidence are named in character order', () => {
  assert.equal(missingArt('airhockey_', 'AirHockey', 'TB.M'), 'No verified art for B, T in tile set airhockey_');
  assert.equal(missingArt('airhockey_', 'AirHockey', 'MXYF.'), null);
  assert.equal(lookFor('', 'Default').unverified, '');
});
```

`tests/render.test.cjs`에 더한다:

```js
test('an element without verified art sends a game-data map to review, never a screenshot map', async () => {
  const layout = { id: 8, modeId: 5, mode: 'BrawlBall', environment: 'BBArena',
    themeArt: { tileSet: 'bbarena_', floor: [60, 150, 87], ball: 'football', goal: 'football', gemSpawn: 'retropolis_spawn_hole' },
    rows: ['a.', '..'], legend: { a: 'rope-fence', '.': 'ground' }, objects: [], issues: [] };
  const kinds = async sourceType => (await renderTo({ ...layout, sourceType })).issues.filter(i => i.kind === 'missing-tile-art');
  assert.deepEqual(await kinds('game-csv'), [{ kind: 'missing-tile-art', reason: 'No verified art for a in tile set bbarena_' }]);
  assert.deepEqual(await kinds('screenshot'), []);
});
```

`scripts/test_upload_maps.py`에 더한다:

```python
    def test_an_approved_map_without_tile_art_stops_the_whole_run(self):
        manifest = {"items": [
            {"id": 1, "status": "ready", "file": "event/map/1.webp", "issues": []},
            {"id": 2, "status": "review", "file": "review/event/map/2.webp",
             "issues": [{"kind": "missing-tile-art", "reason": "No art for tile set puzzleworld_"}]}]}
        with self.assertRaisesRegex(ValueError, r"Ids without tile art: \[2\]"):
            plan_uploads(manifest, [1, 2])
        self.assertEqual(plan_uploads(manifest, [1]), [(1, Path("event/map/1.webp"))])
```

`tests/review-sheets.test.cjs`의 기존 테스트를 새 필드에 맞추고 아래를 더한다:

```js
test('maps are grouped by tile set and maps without tile art are set apart', () => {
  const items = [
    { id: 1, name: 'A', status: 'ready', file: 'event/map/1.webp', environment: 'Default', issues: [], appearance: { tileSet: '' } },
    { id: 2, name: 'B', status: 'review', file: 'review/event/map/2.webp', environment: 'PuzzleWorld',
      issues: [{ kind: 'missing-tile-art', reason: 'No art for tile set puzzleworld_' }], appearance: { tileSet: 'puzzleworld_' } },
  ];
  const changes = classify(items, {}, () => 'x');
  assert.deepEqual(changes.map(c => [c.id, c.group, c.noArt, c.environment]),
    [[1, 'default', false, 'Default'], [2, 'puzzleworld_', true, 'PuzzleWorld']]);
  assert.deepEqual(counts(changes), { default: { new: 1, changed: 0, same: 0, noArt: 0 },
    puzzleworld_: { new: 0, changed: 0, same: 0, noArt: 1 } });
});

test('a previous manifest names the maps whose theme changed', () => {
  const now = [{ id: 1, environment: 'Default' }, { id: 2, environment: 'PuzzleWorld' }, { id: 3, environment: 'Hub' }];
  const before = [{ id: 1, environment: 'Default' }, { id: 2, environment: 'Hub' }];
  assert.deepEqual(themeChanges(now, before), [{ id: 2, from: 'Hub', to: 'PuzzleWorld' }]);
});
```

- [ ] **Step 2: 테스트가 실패하는지 확인한다**

Run: 전체 테스트 명령. Expected: 위 다섯 테스트 실패.

- [ ] **Step 3: 구현한다**

- `tilesets.cjs`: 표의 각 항목에 `unverified`를 더한다(값은 위 표). `missingArt`는 표에 없는 타일 세트를 먼저 보고, 다음으로 `symbols` 중 `unverified`에 든 것을 모아 문장을 만든다.
- `upload_maps.py`: `plan_uploads`에서 "렌더되지 않은 id" 검사 뒤에, 승인된 항목 중 `issues`에 `missing-tile-art`가 있는 id를 모아 있으면 `ValueError`를 던진다.
- `review_sheets.cjs`: 묶는 키를 `appearance.baseTheme`에서 `appearance.tileSet`으로 바꾼다. `noArt`인 맵의 비교본은 `sheets/no-art/<group>-<n>.png`에, 그 밖의 달라진 맵은 지금처럼 `sheets/<group>-<n>.png`에 쓴다. `--previous`를 주면 `themeChanges` 결과를 `theme-changes.json`으로 쓴다.
- `SKILL.md`의 교체 절차(104행 근처): 비교본이 타일 세트별로 묶이고 그림 없는 맵이 `no-art` 폴더로 가며 업로드 도구가 거부한다는 것, 새 게임 데이터를 받았을 때 `--previous`로 테마가 바뀐 맵을 본다는 것을 적는다.

- [ ] **Step 4: 전체 테스트가 통과하는지 확인한다**

- [ ] **Step 5: 커밋한다**

```bash
git commit -am "feat(skills): 근거 없는 요소의 맵을 검토로 보내고 업로드에서 막는다"
```

---

### Task 3: 경기장 밖을 게임처럼 그린다

**Files:**
- Modify: `scripts/render.cjs`, `tests/render.test.cjs`

**Interfaces:**
- Consumes: `field.cjs`의 `outOfField(rows) -> {cells, crop}`(바꾸지 않는다).
- Produces: 격자 너비가 21 이하인 맵은 경기장 밖 칸의 바닥을 그리지 않아 그 자리가 투명한 WebP. 너비가 21을 넘는 맵은 `#1f97df`. `themeArt.sky`와 기본 하늘색은 쓰지 않는다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

`tests/render.test.cjs`의 `outside cells take the sky colour and whole outside rows are cropped`를 아래 네 개로 바꾼다. `rgba(result)`는 결과 파일을 `ensureAlpha().raw()`로 읽어 `(x, y) => [r, g, b, a]`를 돌려주는 도우미로 새로 둔다. 좌표는 픽셀이고 칸은 32px다.

```js
const outside = { id: 1, modeId: 22, mode: 'BasketBrawl', sourceType: 'game-csv', environment: 'Rooftop',
  themeArt: { tileSet: 'rooftop_', floor: [50, 44, 79], ball: 'classic', goal: 'classic', gemSpawn: 'retropolis_spawn_hole' },
  legend: { J: 'solid-wall', '.': 'ground', M: 'wall' }, objects: [], issues: [] };

test('outside cells are transparent on a map up to 21 cells wide, and whole outside rows are cropped', async () => {
  const result = await renderTo({ ...outside, rows: ['JJJ', 'J.J', '...', 'J.J'] });
  assert.deepEqual(result.crop, { left: 0, top: 1, width: 3, height: 3, headroom: 16 });
  const at = await rgba(result);
  assert.equal(at(16, 16 + 16)[3], 0, 'the corner outside the field');
  assert.equal(at(48, 16 + 16)[3], 255, 'the field');
});

test('outside cells are #1f97df on a wider map', async () => {
  const row = 'J' + '.'.repeat(20) + 'J';
  const at = await rgba(await renderTo({ ...outside, rows: [row, '.'.repeat(22), row] }));
  assert.deepEqual(at(16, 16), [31, 151, 223, 255]);
});

test('a raised tile below a transparent cell still covers its lower half', async () => {
  const at = await rgba(await renderTo({ ...outside, rows: ['J.J', 'M.M', '...'] }));
  assert.equal(at(16, 6)[3], 0, 'above the wall top');
  assert.equal(at(16, 26)[3], 255, 'the wall top rising into the cell');
});

test('a map without outside cells has no transparent pixel', async () => {
  const at = await rgba(await renderTo({ ...outside, rows: ['...', '.M.', '...'] }));
  for (let y = 0; y < 96; y += 8) for (let x = 0; x < 96; x += 8) assert.equal(at(x, y)[3], 255);
});
```

`a raised tile in the first kept row keeps its top in the headroom strip`의 "neighbouring columns stay plain sky" 단언은 "이웃 열은 투명하다"로 바꾼다. `a football-themed 3v3 pitch draws white-netted goals in its goal areas`에 골대 틀이 경기장 밖 칸 위에서도 불투명하다는 단언(골대 왼쪽 기둥 자리의 알파 255)을 더한다.

- [ ] **Step 2: 테스트가 실패하는지 확인한다**

- [ ] **Step 3: `render.cjs`를 고친다**

경기장 밖 칸의 바닥을 격자 너비로 가른다. 투명한 칸이 있는 맵은 바탕 이미지를 알파 채널과 함께 만들어야 한다. 솟은 타일의 윗부분, 목표물 층, 자르기와 위 여백은 지금 순서를 유지한다. `defaultSky`와 `themeArt.sky`를 읽는 코드를 지운다.

- [ ] **Step 4: 전체 테스트가 통과하는지 확인한다**

- [ ] **Step 5: 커밋한다**

```bash
git commit -am "feat(skills): 경기장 밖을 작은 맵은 투명하게, 큰 맵은 게임의 고정색으로 그린다"
```

---

### Task 4: 위쪽 축구 골대와 하키 퍽

**Files:**
- Modify: `scripts/tiles.cjs`(`goalNet`의 빨강 팀 분기, `puckArt`), `tests/object-art.test.cjs`

**근거:** `$A/2026-11-24-map-element-audit/img/goals.webp`(위에서부터 하키 위 골대, 하키 아래 골대, 브롤볼 위 골대, 퍽. 각 줄의 맨 오른쪽이 게임), `$A/2026-11-24-map-audit/screens/11.webp`, `screens/1.webp`, `$A/2026-11-24-bmm-reference/assets/AirHockey/Hockey Puck.png`. 구현 전에 열어 본다.

**Interfaces:**
- Produces: `goalNet({team: 'red', axis, length}, backing)`의 그림이 뒷모습이다. 원점, 길이, 차지하는 높이(0~66 단위 안)는 지금과 같다. `puckArt()`의 원판 중심 `(12, 8.3)`과 바깥 반지름 14.4는 그대로다.

게임의 위쪽 골대: 두 기둥이 위에서 아래로 갈수록 바깥으로 벌어진다. 가로대는 기둥의 중간 높이에 있고, 그물은 가로대 위를 채운다. 가로대 아래로는 기둥 사이에 바닥이 보인다.

게임의 퍽: 가운데가 붉은 원판, 그 둘레에 가는 노란 고리, 바깥 띠는 빨강과 파랑이 번갈아 네 구간이다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

`tests/object-art.test.cjs`의 `the hockey puck is red with a gold centre, whatever the theme ball says`를 바꾸고 골대 테스트를 더한다. `raster(svg, box)`는 그 파일의 기존 래스터 도우미를 쓰고, 없으면 `box`(단위 좌표)의 SVG를 단위당 1px로 그려 `(x, y) => [r, g, b, a]`를 돌려주는 도우미를 둔다.

```js
test('the upper football goal is seen from behind', async () => {
  const width = 6 * 24;
  const at = await raster(goalNet({ team: 'red', length: 6 }), { left: -12, top: 0, width: width + 24, height: 66 });
  const red = ([r, g, b, a]) => a > 200 && r > 150 && g < 100 && b < 110;
  const leftmost = y => { for (let x = -12; x < width / 2; x++) if (red(at(x, y))) return x; return Infinity; };
  assert.ok(leftmost(56) < leftmost(8) - 3, 'the posts spread outwards towards the ground');
  assert.ok([...Array(20)].some((_, i) => red(at(width / 2, 26 + i))), 'a bar joins the posts at mid height');
  assert.ok(![...Array(14)].some((_, i) => red(at(width / 2, 2 + i))), 'the net, not a crossbar, is at the top');
  assert.ok(at(width / 2, 58)[3] < 130, 'below the bar only a soft shadow lies between the posts');
});

test('the hockey puck has a red centre, a yellow ring and a rim of red and blue', async () => {
  const at = await raster(objectArt({ kind: 'puck' }, 0, 'glacier', { ball: 'football' }), { left: -6, top: -10, width: 36, height: 40 });
  const [r, g, b] = at(12, 8);
  assert.ok(r > 150 && g < 120 && b < 120, 'red centre');
  const ring = [...Array(8)].map((_, i) => at(12 + 6 + i, 8));
  assert.ok(ring.some(([r, g, b]) => r > 200 && g > 150 && b < 120), 'yellow ring');
  const rim = [0, 45, 90, 135, 180, 225, 270, 315].map(d => at(Math.round(12 + 12.4 * Math.cos(d * Math.PI / 180)), Math.round(8.3 + 12.4 * Math.sin(d * Math.PI / 180))));
  assert.ok(rim.some(([r, g, b]) => b > 150 && b > r + 40), 'a blue stretch of the rim');
  assert.ok(rim.some(([r, g, b]) => r > 150 && r > b + 40), 'a red stretch of the rim');
});
```

- [ ] **Step 2: 테스트가 실패하는지 확인한다**

- [ ] **Step 3: `goalNet`의 빨강 팀 그림과 `puckArt`를 다시 그린다**

그물의 불투명한 바탕(`backing`)은 가로대 위쪽에만 둔다. 아래쪽 파랑 팀 골대는 바꾸지 않는다.

- [ ] **Step 4: 눈으로 확인한다**

`rows`가 21×33이고 `modeId` 45, `mode` `AirHockey`, 위·아래 골 기준점이 있는 레이아웃이 필요하면 `$A/2026-11-24-map-render-v5/layouts/15001222.json`을 복사해 `baseTheme`·`baseThemeStep`을 지우고 `themeArt`를 `{tileSet: 'airhockey_', floor: [131, 182, 235], ball: 'airhockey', goal: 'football', gemSpawn: 'airhockey_spawn_hole'}`로 바꿔 렌더한다. 결과를 열어 근거 그림과 나란히 보고, 위쪽 골대와 퍽이 게임과 같은 모양인지 보고서에 적는다.

- [ ] **Step 5: 전체 테스트가 통과하는지 확인하고 커밋한다**

```bash
git commit -am "fix(skills): 위쪽 축구 골대를 뒷모습으로, 퍽을 게임의 색으로 그린다"
```

---

### Task 5: 시험판 도구와 근거 문서

**Files:**
- Create: `scripts/board.py`, `scripts/test_board.py`
- Modify: `SKILL.md`, `references/sources.md`

**Interfaces:**
- Produces: `board(tile_set: str, environment: str, floor: list[int] | None) -> dict`. 렌더러가 바로 읽는 레이아웃(21칸 × 20줄, `sourceType` `game-csv`, `modeId` 0, `mode` `GemGrab`, `objects`와 `issues`는 빈 목록). CLI: `python3 -B scripts/board.py --tile-set hub_ --environment Hub --floor 158,85,113 --out board.json`.

시험판의 배치(0부터 세는 줄, 열):
- 1줄: `M X T Y C F B D I N`을 열 1, 3, 5, … 19에 하나씩.
- 4줄: `a E W o v w z b`를 열 1, 3, … 15에 하나씩.
- 8~9줄: 위가 뒤이고 아래가 앞인 쌍 `(F,M) (M,F) (F,Y) (Y,F) (W,M) (M,W) (N,F) (F,N) (F,C) (C,F)`를 열 1, 3, … 19에.
- 12~14줄: 3×3 덩어리 `M F W Y X`를 열 1~3, 5~7, 9~11, 13~15, 17~19에.
- 17~18줄: 17줄 열 1~7에 F, 18줄 열 2~6에 M. 17줄 열 9~15에 M, 18줄 열 10~14에 F.

`legend`는 `layout.py`의 `TERRAIN`에서 가져온다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```python
import unittest
from board import board

class BoardTest(unittest.TestCase):
    def test_board_isolates_each_element_and_keeps_the_theme(self):
        layout = board("hub_", "Hub", [158, 85, 113])
        rows = layout["rows"]
        self.assertEqual((len(rows), {len(row) for row in rows}), (20, {21}))
        self.assertEqual(rows[1], ".M.X.T.Y.C.F.B.D.I.N.")
        self.assertEqual(rows[4], ".a.E.W.o.v.w.z.b.....")
        self.assertEqual((rows[8][1], rows[9][1], rows[8][3], rows[9][3]), ("F", "M", "M", "F"))
        self.assertEqual([rows[13][x] for x in (2, 6, 10, 14, 18)], list("MFWYX"))
        self.assertEqual((layout["environment"], layout["themeArt"]["tileSet"], layout["themeArt"]["floor"]),
                         ("Hub", "hub_", [158, 85, 113]))
        self.assertEqual((layout["legend"]["M"], layout["legend"]["a"], layout["legend"]["."]), ("wall", "rope-fence", "ground"))
        self.assertEqual((layout["sourceType"], layout["objects"], layout["issues"]), ("game-csv", [], []))
```

- [ ] **Step 2: 테스트가 실패하는지 확인한다**

- [ ] **Step 3: `scripts/board.py`를 쓴다**

`$A/2026-11-24-map-theme-check/tools/board.py`가 같은 배치를 다른 입력 형식으로 만든다. 배치만 참고한다.

- [ ] **Step 4: 문서를 고친다**

- `SKILL.md`에 "타일 세트를 그리거나 고칠 때" 절을 더한다: 시험판을 만들어 렌더하고(`board.py` → `render.cjs`), 근거 그림과 나란히 놓고 본다. 요소를 그렸으면 `tilesets.cjs`의 `unverified`에서 그 기호를 지운다.
- `references/sources.md`: 근거의 순서(게임 화면, 게임 타일 폴더에 있는 그림, 같은 테마로 확인된 Brawlify)를 적는다. 참고 출처 표의 BetterMapMaker 행에 "테마 폴더는 `location_themes.csv`의 `TileSetPrefix`와 짝이다. 폴더에 그림이 없으면 Default로 대신 그리므로 근거가 아니다"를 더한다. 게임 화면 행에 "정보 창의 배경은 `#0f5de4`다. 21×33 맵의 경기장 밖은 칠해지지 않아 이 색이 비친다"를 더한다.

- [ ] **Step 5: 전체 테스트가 통과하는지 확인하고 커밋한다**

```bash
git add .claude/skills/map-render && git commit -m "feat(skills): 타일 세트를 대조하는 시험판 도구와 근거의 순서를 더한다"
```

---

타일 세트 태스크(6~10)의 공통 절차. 각 태스크의 Step에서 "시험판 확인"이라고 적은 것은 이 절차다.

```bash
A="$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/.assets"
S=.claude/skills/map-render/scripts; T=$A/2026-11-24-map-theme-check/tools; O=$A/2026-11-24-map-theme-check/boards-plan1
mkdir -p $O && python3 -B $S/board.py --tile-set <타일 세트> --environment <테마> --floor <r,g,b> --out $O/<이름>.json
echo '[{"layout":"'$O/<이름>.json'","output":"'$O/<이름>.webp'"}]' > $O/jobs.json && node $S/render.cjs $O/jobs.json
node $T/bmm.cjs $O/<이름>.json <게임 타일 폴더> $O/<이름>-game.png 32
node $T/pair.cjs $O/<이름>.webp $O/<이름>-game.png $O/<이름>-pair.png
```

`<이름>-pair.png`를 열어 왼쪽(우리)과 오른쪽(게임 타일)을 요소마다 비교한다. 오른쪽은 폴더에 그림이 없는 요소를 Default 그림으로 대신 그린다. 이 계획이 "게임 타일 폴더에 있는 것"으로 적은 요소만 비교한다. 색 테스트의 도우미는 `tests/materials.test.cjs`에 한 번만 둔다:

```js
// Share of an element's own opaque pixels within `tolerance` (per channel) of an evidence colour.
async function share(kind, theme, symbol, [r, g, b], tolerance = 48, mask = 15) {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24">' + terrainArt(kind, theme, mask, 0, symbol, 0, 0, true) + '</svg>';
  const data = await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer();
  let own = 0, near = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 200) continue;
    own++;
    if (Math.abs(data[i] - r) <= tolerance && Math.abs(data[i + 1] - g) <= tolerance && Math.abs(data[i + 2] - b) <= tolerance) near++;
  }
  return own ? near / own : 0;
}
```

### Task 6: 울타리

**Files:**
- Modify: `scripts/materials.cjs`(`fence`, `ropeFence`), `scripts/tilesets.cjs`, `tests/materials.test.cjs`, `tests/tilesets.test.cjs`

**근거:** `$A/2026-11-24-bmm-reference/assets/Default/Fence/Fence_{북동남서}.png`(이름의 1은 그쪽이 이어짐), `Mine/mine_rope_fence_{pole,horizontal,vertical}.png`, `Hub/hub_rope_fence_*.png`, `CoinFactory/coinfactory_rope_fence_*.png`, `AirHockey/airhockey_rope_fence_*.png`. 한눈에 보려면 `$A/2026-11-24-map-element-audit/img/pieces.webp`와 `fences.webp`.

**Interfaces:**
- Consumes: Task 2의 `unverified` 표, 위의 `share` 도우미.
- Produces: `mine_`, `hub_`, `coinfactory_`, `airhockey_`의 `unverified`에서 `a`가 빠진다.

게임의 울타리(N): 세로로 이어진 구간은 양 끝에 기둥이 있고 그 사이를 가는 세로 가로대가 잇는다. 가로 구간은 지금 모양이 맞다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```js
test('a fence running north to south is a thin rail between its end posts', async () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24">' + terrainArt('fence', 'canyon', 10, 0, 'N', 0, 0, true) + '</svg>';
  const data = await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer();
  const alpha = (x, y) => data[(y * 24 + x) * 4 + 3];
  assert.equal(alpha(2, 12), 0); assert.equal(alpha(21, 12), 0);
  assert.equal(alpha(12, 12), 255);
});

test('each tile set has its own rope fence', async () => {
  const rope = (theme, colour) => share('rope-fence', theme, 'a', colour, 48, 5);   // 5: joined east and west
  assert.ok(await rope('mine', [68, 68, 85]) > .2, 'mine: dark grey posts');
  assert.ok(await rope('mine', [51, 51, 136]) > .05, 'mine: blue rope');
  assert.ok(await rope('rooftopPink', [102, 51, 0]) > .1, 'hub: brown-gold posts');
  assert.ok(await rope('rooftopPink', [238, 102, 34]) > .04, 'hub: orange rope');
  assert.ok(await rope('factory', [34, 51, 85]) > .15, 'coin factory: navy posts and rope');
  assert.ok(await rope('glacier', [170, 51, 68]) > .06, 'air hockey: red posts');
  assert.ok(await rope('glacier', [221, 85, 119]) > .02, 'air hockey: pink rope');
  assert.ok(await rope('canyon', [51, 51, 136]) < .01, 'the default rope stays gold');
});
```

`tests/tilesets.test.cjs`에 더한다:

```js
test('rope fences are drawn for the tile sets with evidence', () => {
  for (const name of ['mine_', 'hub_', 'coinfactory_', 'airhockey_']) assert.ok(!lookFor(name, 'Any').unverified.includes('a'), name);
  for (const name of ['bbarena_', 'arcade_', 'rooftop_']) assert.ok(lookFor(name, 'Any').unverified.includes('a'), name);
});
```

- [ ] **Step 2: 테스트가 실패하는지 확인한다**
- [ ] **Step 3: 구현한다.** `rooftop` 스타일의 울타리(상자)와 `rooftopPink`의 낮은 난간, `scrapyard`의 관은 바꾸지 않는다.
- [ ] **Step 4: 시험판 확인.** 타일 세트 `''`(테마 `Default`, 바닥 `249,166,117`, 폴더 `Default`)와 `mine_`(테마 `Mine`, `96,68,84`, 폴더 `Mine`)로 본다. 게임 타일 쪽은 로프 울타리를 테마별로 그리지 못하므로 로프는 `pieces.webp`와 비교한다.
- [ ] **Step 5: 전체 테스트가 통과하는지 확인하고 커밋한다**

```bash
git commit -am "fix(skills): 세로 울타리를 가는 가로대로 잇고 타일 세트별 로프 울타리를 그린다"
```

---

### Task 7: 허브 타일 세트

**Files:**
- Modify: `scripts/materials.cjs`, `scripts/tilesets.cjs`, `tests/materials.test.cjs`, `tests/tilesets.test.cjs`

**근거:** `$A/2026-11-24-bmm-reference/assets/Hub/{Wall 1,Wall 2,Decoration Wall,Crate,Barrel,Fragile Decoration}.png`, 게임 화면 `$A/2026-11-24-map-audit/screens2/22.png`(던전 열차), 비교본 `$A/2026-11-24-map-element-audit/img/board-hub.webp`.

**Interfaces:**
- Produces: 스타일 `rooftopPink`의 M, X, T, Y, C, B가 허브의 그림이다. `hub_`의 `unverified`는 `''`.

게임의 허브: 벽1은 분홍 돌 블록, 벽2는 무늬가 새겨진 분홍 블록, 장식벽은 남색 우체통, 상자는 분홍 상자, 통은 남색·보라 통, 깨지는 장식은 갈색·주황 상자다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```js
test('the hub tile set is pink stone, pink boxes, navy mailboxes and bins', async () => {
  const hub = (kind, symbol, colour) => share(kind, 'rooftopPink', symbol, colour);
  assert.ok(await hub('wall', 'M', [238, 136, 153]) > .25, 'wall 1');
  assert.ok(await hub('wall', 'X', [238, 153, 170]) > .15, 'wall 2');
  assert.ok(await hub('wall', 'T', [40, 30, 120]) > .15, 'mailbox');
  assert.ok(await hub('crate', 'Y', [255, 153, 170]) > .15, 'box');
  assert.ok(await hub('barrel', 'C', [51, 34, 119]) > .15, 'bin');
  assert.ok(await hub('fragile', 'B', [119, 34, 0]) > .12, 'chest');
  const art = symbol => terrainArt('wall', 'rooftopPink', 15, 0, symbol, 0, 0, true);
  assert.notEqual(art('M'), art('X'));
  assert.ok(await share('wall', 'canyon', 'M', [238, 136, 153]) < .05, 'the default wall is not pink');
});
```

`tests/tilesets.test.cjs`: `assert.equal(lookFor('hub_', 'Hub').unverified, '')`를 테스트로 더한다.

- [ ] **Step 2: 테스트가 실패하는지 확인한다**
- [ ] **Step 3: 여섯 요소를 그리고 `unverified`를 비운다.** 다른 스타일의 그림은 바꾸지 않는다.
- [ ] **Step 4: 시험판 확인.** 타일 세트 `hub_`, 테마 `Hub`, 바닥 `158,85,113`, 폴더 `Hub`. 여섯 요소 각각이 오른쪽과 같은 물건으로 보이는지 보고서에 적는다.
- [ ] **Step 5: 전체 테스트가 통과하는지 확인하고 커밋한다**

```bash
git commit -am "fix(skills): 허브 타일 세트의 벽·상자·통·장식을 게임의 그림으로 다시 그린다"
```

---

### Task 8: 코인 공장 타일 세트

**Files:**
- Modify: `scripts/materials.cjs`, `scripts/tilesets.cjs`, `tests/materials.test.cjs`, `tests/tilesets.test.cjs`

**근거:** `$A/2026-11-24-bmm-reference/assets/CoinFactory/{Wall 1,Wall 2,Decoration Wall,Crate,Barrel,Fragile Decoration}.png`, `CoinFactory/Water/Water_11111111.png`, 비교본 `$A/2026-11-24-map-element-audit/img/board-factory.webp`.

**Interfaces:**
- Produces: 스타일 `factory`의 M, X, T, Y, C, B와 물이 코인 공장의 그림이다. `coinfactory_`의 `unverified`는 `''`.

게임의 코인 공장: 벽1은 얼굴이 찍힌 금화를 쌓은 기둥, 벽2는 무지개빛이 도는 연분홍 알, 장식벽은 남색 화분에 심은 보라 식물, 상자는 주황 상자에 담긴 보라 보석, 통은 받침 위의 분홍 구슬, 깨지는 장식은 노란 램프다. 물은 남색(`#002244`)이다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```js
test('the coin factory tile set is coin stacks, gem boxes, orbs and navy water', async () => {
  const factory = (kind, symbol, colour) => share(kind, 'factory', symbol, colour);
  assert.ok(await factory('wall', 'M', [238, 170, 34]) > .2, 'coin stack');
  assert.ok(await factory('wall', 'X', [238, 187, 238]) > .08, 'pale egg');
  assert.ok(await factory('wall', 'X', [238, 170, 34]) < .1, 'the egg is not gold');
  assert.ok(await factory('wall', 'T', [34, 51, 85]) > .08, 'navy pot');
  assert.ok(await factory('crate', 'Y', [170, 68, 204]) > .08, 'purple gems');
  assert.ok(await factory('crate', 'Y', [221, 119, 17]) > .06, 'orange box');
  assert.ok(await factory('barrel', 'C', [221, 85, 221]) > .08, 'pink orb');
  assert.ok(await factory('fragile', 'B', [255, 187, 85]) > .06, 'lamp');
  const water = await tile('water', 'factory', 0);
  const [r, g, b] = pixel(water, 12, 12);
  assert.ok(r < 40 && g < 70 && b > 40 && b < 110, 'navy water');
});
```

`tests/tilesets.test.cjs`: `assert.equal(lookFor('coinfactory_', 'CoinFactory').unverified, '')`.

- [ ] **Step 2: 테스트가 실패하는지 확인한다**
- [ ] **Step 3: 요소를 그리고 `unverified`를 비운다.** `workshop` 스타일은 `factory`를 그대로 가리킨다.
- [ ] **Step 4: 시험판 확인.** 타일 세트 `coinfactory_`, 테마 `CoinFactory`, 바닥 `127,53,83`, 폴더 `CoinFactory`.
- [ ] **Step 5: 전체 테스트가 통과하는지 확인하고 커밋한다**

```bash
git commit -am "fix(skills): 코인 공장 타일 세트를 게임의 그림으로 다시 그린다"
```

---

### Task 9: 아케이드와 옥상

**Files:**
- Modify: `scripts/materials.cjs`, `scripts/tilesets.cjs`, `tests/materials.test.cjs`, `tests/tilesets.test.cjs`

**근거:** `$A/2026-11-24-bmm-reference/assets/Arcade/{Wall 2,Decoration Wall,Barrel}.png`, `Rooftop/{Wall 1,Wall 2}.png`, 비교본 `$A/2026-11-24-map-element-audit/img/board-arcade.webp`, `board-rooftop.webp`.

**Interfaces:**
- Produces: 스타일 `arcade`의 X, T, C와 `rooftop`의 M, X가 게임의 그림이다. `arcade_`의 `unverified`는 `'a'`, `rooftop_`은 `'Ba'`.

게임의 아케이드: 벽2는 노란 기계(등받이가 있는 노란 좌석 모양), 장식벽은 화살표가 그려진 주황 상자, 통은 주황빛 내용물이 담긴 갈색 바구니다. 지금은 셋 다 금화 더미다. 게임의 옥상: 벽1은 남보라 몸체에 노란 송풍구가 달린 실외기, 벽2는 갈색 화분에 담긴 분홍 꽃이다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```js
test('arcade machines, arrow boxes and baskets are three different things', async () => {
  const arcade = (kind, symbol, colour) => share(kind, 'arcade', symbol, colour);
  assert.ok(await arcade('wall', 'X', [238, 153, 0]) > .15, 'yellow machine');
  assert.ok(await arcade('wall', 'T', [255, 102, 0]) > .12, 'orange arrow box');
  assert.ok(await arcade('barrel', 'C', [136, 68, 0]) > .12, 'brown basket');
  const art = [['wall', 'X'], ['wall', 'T'], ['barrel', 'C']].map(([kind, symbol]) => terrainArt(kind, 'arcade', 15, 0, symbol, 0, 0, true));
  assert.equal(new Set(art).size, 3);
});

test('rooftop walls are air conditioners and flower pots', async () => {
  assert.ok(await share('wall', 'rooftop', 'M', [102, 102, 187]) > .14, 'blue-violet unit');
  assert.ok(await share('wall', 'rooftop', 'M', [238, 136, 0]) > .04, 'yellow fan');
  assert.ok(await share('wall', 'rooftop', 'X', [221, 102, 170]) > .12, 'pink flowers');
  assert.ok(await share('wall', 'rooftop', 'X', [119, 34, 0]) > .05, 'brown pot');
});
```

`tests/tilesets.test.cjs`: `assert.equal(lookFor('arcade_', 'ArcadeShowdown').unverified, 'a')`, `assert.equal(lookFor('rooftop_', 'Rooftop').unverified, 'Ba')`.

- [ ] **Step 2: 테스트가 실패하는지 확인한다**
- [ ] **Step 3: 요소를 그리고 `unverified`를 고친다.** `stadiumModern`과 `scrapyard`가 함께 쓰는 통·벽 분기는 그 스타일의 모양이 바뀌지 않게 가른다.
- [ ] **Step 4: 시험판 확인.** `arcade_`(테마 `ArcadeShowdown`, 바닥 `50,44,79`, 폴더 `Arcade`)와 `rooftop_`(테마 `Rooftop`, `50,44,79`, 폴더 `Rooftop`).
- [ ] **Step 5: 전체 테스트가 통과하는지 확인하고 커밋한다**

```bash
git commit -am "fix(skills): 아케이드의 기계·상자·바구니와 옥상의 실외기·화분을 그린다"
```

---

### Task 10: 잔디 구장과 브롤볼 경기장

**Files:**
- Modify: `scripts/materials.cjs`, `scripts/tilesets.cjs`, `tests/materials.test.cjs`, `tests/tilesets.test.cjs`

**근거:** `$A/2026-11-24-bmm-reference/assets/Oasis/Wall 2.png`, `BBArena/Fragile Decoration.png`, Brawlify의 같은 테마 그림 `$A/2026-11-23-map-render-references/event/map/15000236.png`(벽2는 칸 (4,13)~(4,15), 장식벽은 칸 (18,6). 그림은 칸당 30px이고 바깥에 한 칸 테두리가 있다).

**Interfaces:**
- Produces: 스타일 `stadium`의 X, `stadiumModern`의 X·T·B가 게임의 그림이다. `oasis_`의 `unverified`는 `''`, `bbarena_`는 `'a'`.

게임의 잔디 구장 벽2는 초록 잎이 덮인 나무 상자다. 브롤볼 경기장의 벽2는 검은 타이어를 쌓은 더미, 장식벽은 연보라 화분에 심은 네모난 초록 관목, 깨지는 장식은 주황 콘이다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```js
test('the grass field has leafy crates and the arena has tyres, shrubs and cones', async () => {
  assert.ok(await share('wall', 'stadium', 'X', [34, 170, 51]) > .15, 'leaves');
  assert.ok(await share('wall', 'stadium', 'X', [153, 85, 51]) > .05, 'crate under the leaves');
  assert.ok(await share('wall', 'stadiumModern', 'X', [40, 40, 55]) > .35, 'black tyres');
  assert.ok(await share('wall', 'stadiumModern', 'T', [34, 153, 51]) > .3, 'green shrub');
  assert.ok(await share('wall', 'stadiumModern', 'T', [153, 153, 255]) > .08, 'lavender pot');
  assert.ok(await share('fragile', 'stadiumModern', 'B', [221, 119, 0]) > .1, 'orange cone');
  assert.ok(await share('wall', 'stadiumModern', 'M', [40, 40, 55]) < .1, 'wall 1 stays lavender stone');
});
```

`tests/tilesets.test.cjs`: `assert.equal(lookFor('oasis_', 'Grassfield').unverified, '')`, `assert.equal(lookFor('bbarena_', 'BBArena').unverified, 'a')`.

- [ ] **Step 2: 테스트가 실패하는지 확인한다**
- [ ] **Step 3: 요소를 그리고 `unverified`를 고친다.**
- [ ] **Step 4: 시험판 확인.** `oasis_`(테마 `Grassfield`, 바닥 `60,150,87`, 폴더 `Oasis`)와 `bbarena_`(테마 `BBArena`, `60,150,87`, 폴더 `BBArena`). 브롤볼 경기장의 벽2와 장식벽은 게임 타일 폴더에 없으므로 Brawlify 그림의 해당 칸과 비교한다.
- [ ] **Step 5: 전체 테스트가 통과하는지 확인하고 커밋한다**

```bash
git commit -am "fix(skills): 잔디 구장의 잎사귀 상자와 브롤볼 경기장의 타이어·관목·콘을 그린다"
```

---

### Task 11: 다시 그리고 승인받아 교체한다

코드를 바꾸지 않는 실행 단계다. 조정하는 쪽이 직접 한다.

- [ ] **Step 1: 716개를 다시 그린다**

```bash
python3 -B .claude/skills/map-render/scripts/make_maps.py --inventory $A/2026-11-24-map-audit/inventory-716.json \
  --data $A/2026-11-23-map-render-study/game-data-70.648 --provenance $A/2026-11-23-map-render-study/provenance.json \
  --checks $A/2026-11-23-map-depth-review/render-checks.json --out $A/2026-11-25-map-render-v6
```

- [ ] **Step 2: 결과를 검사한다**
  - 누락과 오류가 0이다.
  - 모든 항목의 `environment`가 `locations.csv`의 그 이벤트의 `LocationTheme`과 같다.
  - 같은 `tileSet`의 항목은 `theme`이 같다. 기본 타일 세트만 `canyon`과 `badlands` 둘이다.
  - `missing-tile-art`가 붙은 항목은 모두 `review`다. 타일 세트 그림이 없는 13개 타일 세트의 맵 200개와 `bbarena_`의 로프 울타리를 쓰는 15001330이 여기에 든다.
  - 경기장 밖이 있는 21칸 너비 맵은 투명한 픽셀이 있고, 경기장 밖이 없는 맵은 없다.
  - 게임 화면이 있는 15001054, 15001222, 15001266, 15000390은 우리 그림의 바닥색이 화면과 같다.
- [ ] **Step 3: 타일 세트 9개의 시험판 비교본을 만들어 직접 본다**
- [ ] **Step 4: 운영 이미지와 비교한다.** 운영 이미지는 `$A/2026-11-24-map-live/`에 있다. `review_sheets.cjs`로 타일 세트별 달라진 맵과 그림 없는 맵을 나눈다.
- [ ] **Step 5: 타일 세트별로 묶은 검토 페이지를 만들어 사용자에게 보이고 멈춘다.** 승인받은 묶음만 다음 단계로 간다.
- [ ] **Step 6: 승인받은 id를 `upload_maps.py --dry-run`으로 확인한 뒤 올리고, CDN에서 확인한다.** 운영 core-admin이 떠 있어야 한다.
