# 버피 상태 이미지 합성 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 게임 파일(`ui.sc`, `buddy.sc`, `cards.csv`)에서 버피가 등록된 브롤러의 가젯·스타파워·하이퍼차지마다 버피 상태 이미지(버피 테두리 + 가운데 그림)를 만들고, 대조표·보고서와 함께 `asset-store` 가 올릴 수 있는 결과물로 낸 뒤, 사용자와 확인해 운영에 반영한다.

**Architecture:** 새 스킬 `.claude/skills/buffy-state-image/` 를 만든다. Python(표준 라이브러리)이 고정 커밋의 게임 파일을 받고, SC2 v5·v6 를 해독하고(v6 의 바깥 행렬 은행 포함), 테두리 무비클립을 자식 행렬·색 변환·마스크까지 펴서 그림 자리(`icon_ph`)에 가운데 그림을 넣은 삼각형 목록을 만든다. Node(sharp)가 그 목록을 그려 무손실 WebP 로 쓰고, 지금 등록된 아이콘과의 차이를 잰다. `make.py` 가 대상(공개 API)·그림 찾기(`cards.csv`)·그리기를 묶어 `.assets/{날짜}-buffy-state-{버전}/` 에 이미지, `manifest.json`, 대조표, 보고서를 낸다. 올리기는 기존 `imstargg-tools/bin/asset-store` 가 한다.

**Tech Stack:** Python 3.14(`compression.zstd`, unittest), macOS `sips`(KTX ASTC → PNG), Node 22(`node:test`), sharp(`imstargg-admin-frontend/node_modules`).

**Spec:** [docs/superpowers/specs/2026-11-30-item-icon-frame-design.md](../specs/2026-11-30-item-icon-frame-design.md). 2.2 a·c·d·e·f·g·l·m, 4.3(기준값), 5장(합성), 8장, 9장(함께 고치는 문서), 10장의 합성 검증을 구현한다. 저장·API·화면은 [저장·API·화면 계획](2026-11-30-buffy-state-image-serve.md)이 한다. Task 1~8 은 그 계획을 기다리지 않는다. Task 9(운영 반영)는 그 계획이 끝난 뒤다.

## Global Constraints

- **게임 데이터:** 70.648, 공개 리포 `tailsjs/brawl-stars-assets` 커밋 `437af4bf141583719a77f4fc83d8763154191484`. 받는 파일은 그 버전 폴더의 `sc/ui.sc`, `sc/buddy.sc`, `csv_logic/cards.csv`, `fingerprint.json` 이다. 세 파일 모두 `fingerprint.json` 의 SHA-1 과 그대로(`raw`) 맞는다.
- **자리:** 받은 데이터는 `.assets/buffy-state-image-data/{버전}-{커밋 앞 7자}/`, 해독 캐시(텍스처 PNG, 지금 아이콘)는 `.assets/buffy-state-image-cache/`, 결과물은 `.assets/{YYYY-MM-DD}-buffy-state-{버전}/` 이다. `.assets` 는 메인 체크아웃의 것이다(워크트리에서도 `git rev-parse --path-format=absolute --git-common-dir` 의 부모). 모두 커밋하지 않는다. 받은 데이터 폴더를 현재 폴더로 두고 인터프리터를 돌리지 않는다.
- **다른 스킬을 고치거나 import 하지 않는다 (스펙 2.2 e).** map-render 의 `sc2.py`·`compose.cjs`, brawler-info 의 `tables.py` 는 참고만 한다. 탐색 도구 `.assets/2026-11-30-item-icon-frame/tools/`(`scui.py` 의 `load_external`, `flat.py`, `raster.cjs`)와 SupercellFlash(MIT)의 `sc2_schemas/*.fbs`, `MatrixBank::load_external`, `ShapeDrawBitmapCommand::sort_advanced_vertices` 가 형식의 근거다.
- **그리는 규칙 (스펙 2.2 a, 5.2):**
  - 루트 무비클립과 모든 자식을 0번 프레임으로 그린다.
  - 그리지 않는 자식 이름: `sp_ani`, `notification`, `icon_dimmed`, `anim`, `oc_vfx_top_start`. 그림 자리 이름: `icon_ph`.
  - 자식 행렬 `[a, b, c, d, tx, ty]` 는 `(x, y) → (a·x + c·y + tx, b·x + d·y + ty)` 이고 부모의 행렬을 바깥에 곱한다. 색 변환 7값은 `(r_mul, g_mul, b_mul, a_mul, r_add, g_add, b_add)`(0~255)이고, 안쪽을 먼저 걸고 바깥을 나중에 건다.
  - 꼭짓점은 4점을 포함해 모두 삼각형 띠 순서다(삼각형 `(i, i+1, i+2)`). map-render `compose.cjs` 와 SupercellFlash `sort_advanced_vertices` 와 같다. 부채꼴로 나누면 버피 스타파워·하이퍼차지 테두리에 회색 반투명 띠가 생긴다(2026-11-30 확인. 탐색 도구가 처음에 그렇게 그렸다가 고쳤다).
  - 글상자(텍스트 필드) 자식은 아무것도 그리지 않고 넘어간다. `icon_overcharge_*` 에는 모두 글상자 자식이 있다.
  - 텍스처는 알파가 곱해져 있다. 쌍선형으로 표본을 뜬다. 알파를 나눈 색에 `rgb' = min(1, rgb·mul/255 + add/255)`, `a' = a·a_mul/255` 를 건 뒤 다시 알파를 곱해 섞는다.
  - 섞기 0 은 보통(위에 얹기), 8 은 더하기다. 다른 값은 멈춘다. 마스크 수정자 38(마스크 시작)·39(내용 시작)·40(끝)은 마스크 모양의 알파로 내용을 자른다. 겹친 마스크, 다른 수정자 종류, 9분할(무비클립 필드 11)을 만나면 멈춘다.
  - 1단위를 2px 로 그리고, 완전히 투명한 가장자리 행·열을 잘라 무손실 WebP 로 쓴다.
- **이름:** Task 1 이 사전에 올린 말을 쓴다. 테두리 border, 가운데 그림 picture, 합성 compose, 프레임 frame, 해독 decode, 텍스처 texture, 행렬 matrix, 대조표 review sheet, 버피 상태 이미지 buffy state image. `hypercharge`, `starpower`, `overcharge` 는 코드의 이름에 쓰지 않는다(게임 그림 이름과 저장 경로의 문자열은 예외다). 결과물의 종류·유형·경로는 다음과 같다.

| 아이템 | `manifest.json` 의 `kind` | `imageType` | 결과물 안의 경로 | 버피 테두리 | 기본 테두리(대조용) |
|---|---|---|---|---|---|
| 가젯 | `gadgetBuffyState` | `GADGET_BUFFY_STATE` | `gadget/buffy/{id}.webp` | `buddy_gadget_icon` | `item_icon_no_states` |
| 스타파워 | `starPowerBuffyState` | `STAR_POWER_BUFFY_STATE` | `starpower/buffy/{id}.webp` | `buddy_starpower_icon` | `star_power_icon_no_states` |
| 하이퍼차지 | `hyperChargeBuffyState` | `HYPER_CHARGE_BUFFY_STATE` | `hypercharge/buffy/{id}.webp` | `buddy_hypercharge_icon` | `overcharge_icon_no_states` |

- **대상 (스펙 2.2 g):** 우리 공개 API(`https://api.imstargg.com`)의 `/v1/brawlers` 와 `/v1/brawlers/{id}` 에서 `items.buffies` 가 null 이 아닌 브롤러의 `gadgets`, `starPowers`, `hyperCharge` 다. 70.648 에서 33명, 165개(66·66·33)다.
- **운영에 쓰지 않는다.** Task 1~8 은 운영 DB·운영 관리자·운영 스토리지에 아무것도 쓰지 않는다. 공개 API 와 CDN 은 GET 만 보낸다. Task 9 의 올리기는 사용자가 그 자리에서 말한 뒤에만 한다.
- **검사:** `(cd .claude/skills/buffy-state-image/scripts && python3 -B -m unittest)` 와 `node --test .claude/skills/buffy-state-image/tests/*.test.cjs`. `test_live_data.py` 는 70.648 데이터가 없으면 건너뛰지 않고 받을 명령을 알리며 실패한다(map-render 와 같다).
- **커밋:** Conventional Commits, 한국어 서술형. 메시지 끝에 빈 줄을 두고 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` 를 붙인다. 평일 09~18시(KST)에 커밋하게 되면 그날 08시 이전의 지난 시각으로 적는다(미래 시각 금지, 08~09시 경계도 피한다). push 와 PR 은 하지 않는다.

## Review Focus

1. 바깥 행렬 은행을 하나라도 틀리게 풀면 테두리 안의 그림이 어긋나지만 그림은 "그럴듯하게" 나온다. 그림 자리 행렬 여섯 개(스펙 4.3)와 탐색 때의 거스 합성이 고정 시험이다. → Task 3, 4, 7
2. 새 게임 버전에서 형식이 달라지는 경우(판 7, 모르는 행렬 인코딩, 모르는 섞기·수정자, 머리의 개수와 실제 개수가 다름, 기대값이 없는 파일). 추측해 그리지 않고 멈추며 까닭을 낸다. → Task 3, 4, 7
3. 가운데 그림 규칙에 걸리지 않거나 후보가 둘인 아이템. 만들지 않고 보고서에 후보와 함께 적는다. 다른 아이템은 끝까지 만든다. → Task 6, 7
4. 합성이 지금 등록된 아이콘과 다른 그림(70.648 의 브록 23000079). `manifest.json` 에서 빼고 보류로 둔다. 지금 아이콘을 받지 못한 아이템도 대조할 수 없으므로 보류다. 반대로 판형만 달라 차이가 크게 재진 같은 그림은 사람이 같다고 적어 두면(`references/same-picture.json`) 보류가 풀리고, 지금 아이콘이 바뀌면 그 판정은 다시 걸리지 않는다. → Task 7
5. 같은 날 같은 버전으로 다시 돌리는 경우. 있는 결과물 폴더를 덮어쓰지 않고 멈춘다(새 이름은 `--out`). → Task 7

## 파일 구성

모든 경로는 `.claude/skills/buffy-state-image/` 아래다(표의 "문서" 줄 제외).

| 파일 | 하는 일 |
|---|---|
| `SKILL.md` | 사용법과 절차(스펙 8장) |
| `references/decode-expected.json` | 파일의 sha256 별 해독 기대값 |
| `references/same-picture.json` | 차이는 한계를 넘지만 사람이 같은 그림으로 판정한 아이템 |
| `scripts/environment.py` | `.assets` 자리, 환경 점검 |
| `scripts/get_data.py` | 고정 커밋의 파일 받기, `provenance.json` |
| `scripts/sc.py` | SC2 v5·v6 해독, 바깥 행렬 은행, 기대값 대조 |
| `scripts/scene.py` | 무비클립 한 프레임을 삼각형 목록으로 펴기, 그림 자리에 가운데 그림 넣기 |
| `scripts/cards.py` | `cards.csv` 읽기, 가운데 그림 찾기 |
| `scripts/registered.py` | 공개 API 에서 대상 읽기 |
| `scripts/make.py` | 합성 실행, 결과물·대조표·보고서 |
| `scripts/sharp.cjs`, `scripts/render.cjs`, `scripts/sheet.cjs` | sharp 찾기, 그리기·차이 재기, 대조표 그리기 |
| `scripts/test_*.py`, `tests/*.test.cjs` | 시험 |
| 문서 | `docs/superglossary/glossary.md`, `.claude/skills/asset-collect/references/source-terms.md`, `imstargg-tools/AGENTS.md` |

---

### Task 1: 용어 등록

**Files:**
- Modify: `docs/superglossary/glossary.md`

- [ ] **Step 1: `superglossary:glossary` 스킬로 아홉 낱말을 등록한다**

| 한글 | 영문 | 설명 |
|---|---|---|
| 테두리 | border | 아이템 아이콘의 바깥 모양. 게임 파일의 테두리 무비클립(`item_icon_no_states`, `buddy_gadget_icon` 등). 기본 테두리와 버피 테두리가 있다 |
| 가운데 그림 | picture | 아이템 아이콘에서 테두리 안의 그림 자리(`icon_ph`)에 놓이는 게임 파일의 그림(`icon_item_*`, `icon_sp_*`, `icon_overcharge_*`) |
| 합성 | compose | 테두리와 가운데 그림을 게임이 놓는 자리 그대로 겹쳐 한 장으로 그림 |
| 프레임 | frame | 게임 파일 무비클립의 한 장면. 테두리(border)와 구분한다 |
| 해독 | decode | 게임 파일(SC)을 읽어 모양·무비클립·행렬·텍스처로 푸는 일 |
| 텍스처 | texture | 게임 파일의 그림판(KTX). 모양이 그 좌표를 가리킨다 |
| 행렬 | matrix | 자식을 놓는 2×3 변환 `[a, b, c, d, tx, ty]` |
| 대조표 | review sheet | 사람이 눈으로 견주도록 그림을 나란히 놓은 한 장 |
| 버피 상태 이미지 | buffy state image | 아이템이 버피 상태일 때의 아이콘 이미지(버피 테두리 + 가운데 그림). 키는 아이템 id 다. 버피 카드의 그림(버피의 이미지, 키는 브롤러 id)과 다르다 |

스킬이 기존 낱말과 부딪친다고 하면(예: `아이콘 icon` 의 좁은 설명) 스킬의 안내대로 정리하되, 위 아홉 낱말의 영문은 바꾸지 않는다.

- [ ] **Step 2: 커밋한다**

```bash
git add docs/superglossary/glossary.md
git commit -m "docs: 버피 상태 이미지 합성의 용어를 사전에 올린다"
```

### Task 2: 데이터 받기와 환경

**Files:**
- Create: `scripts/environment.py`, `scripts/get_data.py`, `scripts/sharp.cjs`, `scripts/test_environment.py`, `scripts/test_get_data.py`

**Interfaces:**
- Produces:
  - `environment.assets_root() -> Path`, `environment.data_dir(version: str, commit: str) -> Path`(`… / "buffy-state-image-data" / f"{version}-{commit[:7]}"`), `environment.cache_dir() -> Path`(`… / "buffy-state-image-cache"`), `environment.out_dir(date: str, version: str) -> Path`(`… / f"{date}-buffy-state-{version}"`).
  - `environment.check_environment(run=subprocess.run, which=shutil.which, version_info=sys.version_info) -> dict` 이 Python 3.14+와 `compression.zstd`, `sips`, Node 22+, sharp 를 보고 빠진 것을 한 번에 담은 `EnvironmentError` 를 낸다. map-render 의 `environment.check_environment` 와 같은 모양이다.
  - `get_data.FILES = ("sc/ui.sc", "sc/buddy.sc", "csv_logic/cards.csv")`, `get_data.download(commit: str, version: str, out: Path, fetch=fetch_bytes) -> dict`(provenance). brawler-info 의 `get_data.download` 와 같은 규칙이다(커밋 40자·버전 숫자 확인, 있는 폴더 거절, `fingerprint` 대조 `raw`/`crlf`/`none`/`absent`, `none` 이면 멈춤, 임시 폴더에 쓰고 끝에 이름 바꾸기, `provenance.json` 의 파일마다 `path`·`url`·`blob`·`sha256`·`bytes`·`fingerprint`). CLI `python3 -B get_data.py --version 70.648 --commit <40자> [--out]` 가 폴더 경로를 출력한다.
  - `sharp.cjs` 는 map-render 의 `scripts/sharp.cjs` 와 같은 찾기 순서(`imstargg-admin-frontend` 먼저)다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

`test_get_data.py` 는 가짜 `fetch` 로 다음을 고정한다. 세 파일과 `fingerprint.json` 이 저장되고 `provenance.json` 의 `sha256` 이 내용과 같다. SHA-1 이 어느 쪽으로도 맞지 않는 파일이 있으면 `ValueError` 이고 폴더가 남지 않는다. 있는 폴더는 `FileExistsError` 다. 40자가 아닌 커밋은 `ValueError` 다. `test_environment.py` 는 가짜 `run`·`which` 로 `sips` 가 없고 Node 가 20 이면 두 까닭을 함께 담은 `EnvironmentError` 를 낸다.

- [ ] **Step 2: 실패를 확인한다** — Run: `(cd .claude/skills/buffy-state-image/scripts && python3 -B -m unittest test_get_data test_environment)` / Expected: FAIL(모듈 없음).
- [ ] **Step 3: 두 모듈과 `sharp.cjs` 를 만든다.**
- [ ] **Step 4: 통과를 확인한다** — 같은 명령 / Expected: PASS.
- [ ] **Step 5: 70.648 을 받는다** — Run: `python3 -B .claude/skills/buffy-state-image/scripts/get_data.py --version 70.648 --commit 437af4bf141583719a77f4fc83d8763154191484` / Expected: `.assets/buffy-state-image-data/70.648-437af4b` 가 출력되고 세 파일의 `fingerprint` 가 모두 `raw` 다.
- [ ] **Step 6: 커밋한다** — `git add .claude/skills/buffy-state-image && git commit -m "feat: 버피 상태 이미지 스킬이 게임 파일을 받는다"`

### Task 3: SC 해독

**Files:**
- Create: `scripts/sc.py`, `scripts/test_sc.py`, `scripts/test_live_data.py`, `references/decode-expected.json`

**Interfaces:**
- Produces (`sc.py`):
  - `class DecodeError(ValueError)`.
  - `Command(texture: int, vertices: tuple[tuple[float, float, float, float], ...])` — `(x, y, u, v)`, `u`·`v` 는 0~1(정수 ÷ 65535).
  - `Movie(children: tuple[int, ...], child_names: tuple[str | None, ...], blends: tuple[int, ...], frame_counts: tuple[int, ...], element_offset: int, bank: int, scale_grid: bool)`.
  - `Bank(matrices: tuple[tuple[float, ...], ...], colors: tuple[tuple[int, ...], ...])` — 행렬 `(a, b, c, d, tx, ty)`, 색 `(r_mul, g_mul, b_mul, a_mul, r_add, g_add, b_add)`.
  - `Library`: `version: int`, `sha256: str`, `exports: dict[str, int]`(같은 이름이 같은 id 로 여러 번이면 하나), `duplicate_exports: dict[str, tuple[int, ...]]`(같은 이름이 다른 id), `shapes: dict[int, tuple[Command, ...]]`, `movies: dict[int, Movie]`, `elements: tuple[int, ...]`, `banks: list[Bank]`, `modifiers: dict[int, int]`, `text_fields: frozenset[int]`, `textures: list[bytes]`(텍스처 묶음마다 고해상도 KTX), `counts: dict[str, int]`(`shapes`, `movies`, `exports`, `textFields`, `textures`, `banks`, `matrices`, `colors`). 메서드 `export_id(name) -> int`(없거나 `duplicate_exports` 에 있으면 `DecodeError`), `frame_elements(movie_id, frame) -> list[tuple[int, int, int]]`(자식 번호, 행렬 번호, 색 번호. 없음은 `0xFFFF`).
  - `read_sc(raw: bytes) -> Library`, `decode_external_banks(chunk: bytes) -> list[Bank]`, `check_expected(library: Library, expected: dict) -> list[str]`(다른 점, 기대값이 없으면 "no expected values for <sha256>" 한 줄).
- 형식:
  - 판 5 는 `SC`, 판(4바이트), 머리 길이(4바이트) 순이다. 판 6 은 판 뒤에 2바이트(0)가 더 있고 머리 길이가 8번째 바이트부터다. 머리는 flatbuffer `Header` 다(필드 0·1 정밀도, 2 모양 수, 3 무비클립 수, 4 텍스처 수, 5 글상자 수, 8 `resources_offset`, 11 본문 크기, 12 바깥 행렬 은행 크기).
  - 본문은 필드 11 이 있으면 그 길이, 없으면 끝까지다. zstd 프레임 뒤의 채움 바이트는 무시한다. 바깥 행렬 은행은 본문 바로 뒤의 필드 12 바이트다.
  - 본문 안의 행렬 은행: 실수 행렬은 그대로 쓴다. 짧은 행렬은 정밀도 2 이면 이동 ÷20, 3 이면 크기 ÷1024 이고 다른 값이면 멈춘다(map-render `sc2.py` 와 같다). 바깥 행렬 은행이 있으면 본문 안의 은행 대신 그것을 쓴다(크기 ÷1024, 이동 ÷20 고정).
  - 무비클립 필드는 0~12 를 안다. 필드 11 은 `scale_grid=True` 로만 적는다. 그 밖의 필드는 멈춘다.
  - 머리의 개수와 실제 개수가 다르면, 같은 id 가 모양·무비클립·글상자 사이에 겹치면, 텍스처가 바깥 파일을 가리키면 멈춘다.
- `decode-expected.json`: `{"<sha256>": {"gameVersion": "70.648", "file": "sc/ui.sc", "version": 6, "counts": {...}, "modifiers": {"1208": 38, "1209": 39, "1210": 40}}, …}`. 두 파일의 값은 스펙 4.3 의 표 그대로다.

- [ ] **Step 1: 실패하는 단위 시험을 쓴다**

`test_sc.py`:
- 바깥 행렬 은행의 인코딩 여덟 갈래(차분 없음 `flags & 3 == 0`, 1, 2, 3, 5, 6, 7, 15)마다, 기준 행렬 하나와 그 갈래의 차분 하나를 담은 은행을 손으로 만들어 `decode_external_banks` 가 기준 + 차분을 내는지 본다. 비트 배치는 SupercellFlash `MatrixBank::load_external` 그대로다. 실수 행렬과 짧은 행렬이 그 앞에 있는 은행도 하나 만든다. 결과는 크기 ÷1024, 이동 ÷20 이다.
- 갈래 4 의 기록은 `DecodeError("unknown matrix encoding 4")` 다.
- `SC` 로 시작하지 않으면, 판이 7 이면 `DecodeError` 다.

- [ ] **Step 2: 실패하는 실데이터 시험을 쓴다**

`test_live_data.py` 의 `DATA = environment.data_dir("70.648", "437af4bf141583719a77f4fc83d8763154191484")`. 없으면 `self.fail(f"python3 -B get_data.py --version 70.648 --commit … 로 {DATA} 를 받는다")`. 시험 클래스에 `libraries(self) -> tuple[Library, Library]`(`ui.sc`, `buddy.sc` 를 한 번만 해독해 클래스에 담아 두고 돌려준다)를 둔다. 뒤 태스크의 실데이터 시험이 이것을 쓴다.

```python
def test_decode_matches_spec_4_3(self):
    expected = json.loads((REFERENCES / "decode-expected.json").read_text())
    for name, sha in (("ui.sc", "5d84a93ecfd3b61710cb1f44a198dd0544a8839e98e03523c91d3140138fc812"),
                      ("buddy.sc", "9f54d2067fe07aa6e724b8e8f3c7821b32b24bf4f730b505be48e2094297a9da")):
        library = sc.read_sc((DATA / "sc" / name).read_bytes())
        self.assertEqual(library.sha256, sha)
        self.assertEqual(sc.check_expected(library, expected), [])
    ui = sc.read_sc((DATA / "sc" / "ui.sc").read_bytes())
    self.assertEqual((ui.counts["banks"], ui.counts["matrices"], ui.counts["colors"]), (38, 2448338, 97249))
```

- [ ] **Step 3: 실패를 확인한다** — Run: `(cd .claude/skills/buffy-state-image/scripts && python3 -B -m unittest test_sc test_live_data)` / Expected: FAIL.
- [ ] **Step 4: `sc.py` 와 `decode-expected.json` 을 만든다.** flatbuffer 읽기 도우미는 map-render `sc2.py` 의 `_Table` 을 옮겨 적는다(import 하지 않는다).
- [ ] **Step 5: 통과를 확인한다** — 같은 명령 / Expected: PASS.
- [ ] **Step 6: 커밋한다** — `git commit -m "feat: SC2 v5·v6 와 바깥 행렬 은행을 해독한다"`

### Task 4: 펴기와 그림 자리

**Files:**
- Create: `scripts/scene.py`, `scripts/test_scene.py`
- Modify: `scripts/test_live_data.py`

**Interfaces:**
- Consumes: Task 3 의 `Library`, `DecodeError`.
- Produces (`scene.py`):
  - `SKIP_NAMES = frozenset({"sp_ani", "notification", "icon_dimmed", "anim", "oc_vfx_top_start"})`, `PLACEHOLDER = "icon_ph"`.
  - `Source(library: Library, atlas: str)` — `atlas` 는 텍스처 묶음의 이름(`"ui"`, `"buddy"`).
  - `flatten(source: Source, export: str, picture: tuple[Source, str] | None = None, skip: frozenset[str] = SKIP_NAMES) -> list[dict]`. 그리기 항목은 `{"atlas": "buddy", "texture": 0, "points": [[x, y, u, v], …], "color": [7개 실수], "blend": 0 | 8}`, 마스크 묶음은 `{"mask": [항목…], "content": [항목…]}` 이다. `picture` 를 주면 이름이 `icon_ph` 인 자식 대신 그 내보내기를 그 자식의 행렬·색으로 편다. `picture` 를 줬는데 `icon_ph` 가 없으면 `DecodeError`.
  - `placeholder_matrix(library: Library, export: str) -> tuple[float, ...]` — 루트 0번 프레임의 `icon_ph` 행렬(없음이면 단위 행렬).
- 글상자 id(`library.text_fields`)인 자식은 항목 없이 넘어간다.
- 멈추는 경우(`DecodeError`): 섞기 0·8 이 아닌 자식을 그림, 수정자 종류가 38·39·40 이 아님, 마스크 안의 마스크, `scale_grid` 인 무비클립을 그림, 모양·무비클립·글상자·수정자 어디에도 없는 id, 깊이 32 초과.

- [ ] **Step 1: 실패하는 시험을 쓴다**

`test_scene.py` 는 `Library` 를 직접 만든 작은 장면으로 다음을 고정한다.
- 부모 `[2, 0, 0, 2, 10, 0]` 아래 자식 `[1, 0, 0, 1, 5, 5]` 의 꼭짓점 `(1, 1)` 은 `(22, 12)` 가 된다.
- 바깥 색 `(255, 255, 255, 128, 10, 0, 0)` 안의 색 `(128, 255, 255, 255, 0, 20, 0)` 은 `(128, 255, 255, 128, 10, 20, 0)` 이다.
- 이름이 `notification` 인 자식은 빠진다.
- 38 → 모양 A → 39 → 모양 B → 40 순서는 `[{"mask": [A], "content": [B]}]` 가 된다.
- `picture` 를 주면 `icon_ph` 의 자식들 대신 그림이 `icon_ph` 의 행렬(예: `[0.5, 0, 0, 0.5, 3, 4]`)로 놓이고 그림 항목의 `atlas` 는 그림 쪽 이름이다.
- 글상자 자식은 항목을 내지 않는다.
- 섞기 3, 수정자 41, `scale_grid`, `icon_ph` 없음은 각각 `DecodeError` 다.

`test_live_data.py` 에 더한다(스펙 4.3).

```python
def test_placeholder_matrices(self):
    ui, buddy = self.libraries()
    expected = {(ui, "item_icon_no_states"): (1, 0, 0, 1, 0, 0),
                (ui, "star_power_icon_no_states"): (0.6992, 0, 0, 0.6992, 0, -3.0),
                (ui, "overcharge_icon_no_states"): (1, 0, 0, 1, 0.4, 6.65),
                (buddy, "buddy_gadget_icon"): (0.9824, 0, 0, 0.9824, -0.5, 0.5),
                (buddy, "buddy_starpower_icon"): (0.7051, 0, 0, 0.7051, -0.65, -1.7),
                (buddy, "buddy_hypercharge_icon"): (0.6367, 0, 0, 0.6367, -0.95, -0.95)}
    for (library, export), matrix in expected.items():
        for got, want in zip(scene.placeholder_matrix(library, export), matrix):
            self.assertAlmostEqual(got, want, delta=1e-3)
```

- [ ] **Step 2: 실패를 확인한다** — Run: `(cd .claude/skills/buffy-state-image/scripts && python3 -B -m unittest test_scene test_live_data)` / Expected: FAIL.
- [ ] **Step 3: `scene.py` 를 만든다.**
- [ ] **Step 4: 통과를 확인한다** — 같은 명령 / Expected: PASS.
- [ ] **Step 5: 커밋한다** — `git commit -m "feat: 테두리 무비클립을 펴고 그림 자리에 가운데 그림을 넣는다"`

### Task 5: 그리기와 대조표 (Node)

**Files:**
- Create: `scripts/render.cjs`, `scripts/sheet.cjs`, `tests/render.test.cjs`, `tests/sheet.test.cjs`

**Interfaces:**
- Consumes: Task 4 의 그리기 항목 모양.
- Produces:
  - `render.cjs`: `loadAtlas(pngPath) -> Promise<{width, height, data}>`(알파가 곱해진 RGBA 그대로), `renderItems(items, atlases, {scale = 2} = {}) -> {width, height, data}`(곧은 RGBA 8비트, 투명한 가장자리를 자른 것. `atlases` 의 키는 `` `${atlas}:${texture}` ``), `writeWebp(image, path) -> Promise<{width, height, bytes, sha256}>`(무손실), `difference(pathA, pathB, size = 64) -> Promise<number>`(두 그림을 각자 가장자리를 자르고 `size`×`size` 투명 바탕에 비율을 지켜 넣은 뒤, 알파를 곱한 RGBA 의 채널 평균 절대 차이, 0~255).
  - `render.cjs` 의 CLI: `node render.cjs <작업.json>`. 작업 파일은 `{"atlases": {"buddy:0": "/…/tex0.png", …}, "jobs": [{"id": …, "items": […], "out": "/…/x.webp"}], "compare": [{"id": …, "a": "/…", "b": "/…"}]}` 이고, 표준 출력에 `{"jobs": [{"id", "width", "height", "bytes", "sha256"}], "compare": [{"id", "difference"}]}` 를 쓴다. 실패한 작업은 `{"id", "error"}` 로 적고 나머지를 이어 간다.
  - `sheet.cjs`: `renderSheet(rows, out, {cell = 120} = {}) -> Promise<void>`. `rows` 는 `[{label, cells: [path | null, path | null, path | null]}]` 이고 한 줄에 칸 셋(지금 아이콘, 기본 테두리 합성, 버피 상태 이미지)을 흰 바탕에 놓고 왼쪽에 이름표를 쓴다. 빈 칸은 회색 상자다. CLI `node sheet.cjs <rows.json> <out.png>`.

- [ ] **Step 1: 실패하는 시험을 쓴다**

`tests/render.test.cjs` 는 map-render `tests/render.test.cjs` 처럼 몇 텍셀짜리 합성 아틀라스(알파가 곱해진 값)로 다음을 고정한다.
- 불투명 흰 텍셀 사각형이 그 자리에 그려지고 가장자리가 잘린다(4단위 사각형 → 8×8).
- 색 변환 `(0, 0, 0, 255, 35, 0, 68)` 를 건 흰 텍셀은 `(35, 0, 68, 255)` 다.
- 반투명 텍셀 `(128, 0, 0, 128)` 은 곧은 색 `(255, 0, 0)`, 알파 128 로 나온다.
- 마스크 묶음은 마스크 사각형 밖의 내용을 지운다.
- 섞기 8 은 아래 색에 더한다(넘치면 255).
- 삼각형 띠 순서의 5점 명령이 세 삼각형을 모두 채운다.
- `writeWebp` 로 쓴 파일을 다시 읽으면 화소가 같다(무손실).
- `difference` 는 같은 그림에 0, 흰 사각형과 검은 사각형에 200 이상이다.

`tests/sheet.test.cjs` 는 두 줄짜리 대조표의 크기가 줄 수와 칸 크기로 정해지고 빈 칸이 있어도 그려지는지 본다.

- [ ] **Step 2: 실패를 확인한다** — Run: `node --test .claude/skills/buffy-state-image/tests/*.test.cjs` / Expected: FAIL.
- [ ] **Step 3: 두 모듈을 만든다.** 래스터화는 map-render `compose.cjs` 의 상단-왼쪽 규칙과 쌍선형 표본을 옮겨 적는다.
- [ ] **Step 4: 통과를 확인한다** — 같은 명령 / Expected: PASS.
- [ ] **Step 5: 커밋한다** — `git commit -m "feat: 펼친 삼각형을 그려 무손실 WebP 와 대조표를 만든다"`

### Task 6: 대상과 가운데 그림 찾기

**Files:**
- Create: `scripts/cards.py`, `scripts/registered.py`, `scripts/test_cards.py`, `scripts/test_registered.py`
- Modify: `scripts/test_live_data.py`

**Interfaces:**
- Produces:
  - `cards.CARD_ID_BASE = 23000000`. `cards.read_cards(path: Path) -> dict[int, dict[str, str]]` — 첫 줄이 열 이름, 둘째 줄이 형, 이름이 빈 줄은 위 행의 이어짐이다. 카드 id 는 `CARD_ID_BASE + 이름 있는 행의 순번`(이어지는 줄은 세지 않는다)이고, 값은 이름 있는 줄의 칸이다(brawler-info `tables.py` 와 같은 규칙).
  - `cards.PictureFinding(export: str | None, reason: str | None, candidates: tuple[str, ...])` — `reason` 은 `None`, `"not_found"`, `"ambiguous"`.
  - `cards.find_picture(kind: str, item_id: int, gadget_ids: Sequence[int], star_power_ids: Sequence[int], cards: dict, exports: Collection[str]) -> PictureFinding`. 규칙(스펙 2.2 f): 가젯·하이퍼차지는 그 카드의 `IconExportName` 이 `exports` 에 있으면 그것, 아니면 `not_found`. 스타파워는 `IconExportName` 이 있으면 같다. 없으면 `n = sorted(star_power_ids).index(item_id) + 1`, 낱말은 그 브롤러 가젯 카드의 `IconExportName` 이 `icon_item_(.+)_\d+` 에 맞는 것의 `(.+)` 이고, 후보는 `icon_sp_{낱말}_{n}` 가운데 `exports` 에 있는 것이다. 후보가 0개면 `not_found`, 둘 이상이면 `ambiguous` 다.
  - `registered.Target(brawler_id: int, brawler_name: str, kind: str, item_id: int, image_url: str | None, gadget_ids: tuple[int, ...], star_power_ids: tuple[int, ...])` — `kind` 는 `"gadget"`, `"starPower"`, `"hyperCharge"`. `registered.load(fetch=fetch_json, brawler_ids: set[int] | None = None) -> list[Target]` — `items.buffies` 가 null 이 아닌 브롤러만, `(brawler_id, kind 순서 gadget→starPower→hyperCharge, item_id)` 순. 목록이나 상세를 못 읽거나 모양이 다르면 `registered.RegisteredUnavailable(reason)`(brawler-info `registered.py` 와 같은 모양).

- [ ] **Step 1: 실패하는 시험을 쓴다**

`test_cards.py`(시험 안에서 작은 `cards.csv` 를 쓴다):
- 이어지는 줄이 있어도 셋째 이름 있는 행의 id 가 `23000002` 다.
- 가젯과 하이퍼차지는 `IconExportName` 그대로, `exports` 에 없으면 `not_found` 다.
- 스타파워 둘(id 23000511, 23000512, `IconExportName` 비어 있음)과 가젯 `icon_item_gus_1`·`icon_item_gus_2` 면 23000512 는 `icon_sp_gus_2` 다.
- `IconExportName` 이 있는 스타파워는 규칙을 쓰지 않는다.
- 가젯 낱말이 둘(`a`, `b`)이고 `icon_sp_a_1`·`icon_sp_b_1` 이 다 있으면 `ambiguous` 이고 후보 둘을 담는다.

`test_registered.py`(가짜 `fetch`): 버피가 null 인 브롤러는 빠진다. 하이퍼차지가 없는 버피 브롤러는 가젯·스타파워만 나온다. 상세 하나가 HTTP 500 이면 `RegisteredUnavailable` 이고 까닭에 주소가 있다. `brawler_ids` 를 주면 그 브롤러만 읽는다.

`test_live_data.py` 에 더한다.

```python
def test_pictures_of_gus_and_brock(self):
    cards_ = cards.read_cards(DATA / "csv_logic" / "cards.csv")
    exports = self.libraries()[0].exports
    cases = {("gadget", 23000513): "icon_item_gus_1", ("gadget", 23000514): "icon_item_gus_2",
             ("starPower", 23000511): "icon_sp_gus_1", ("starPower", 23000512): "icon_sp_gus_2",
             ("hyperCharge", 23000919): "icon_overcharge_gus_1"}
    for (kind, item_id), name in cases.items():
        self.assertEqual(cards.find_picture(kind, item_id, [23000513, 23000514], [23000511, 23000512], cards_, exports).export, name)
    for item_id, name in ((23000079, "icon_sp_brock_1"), (23000150, "icon_sp_brock_2")):
        self.assertEqual(cards.find_picture("starPower", item_id, [23000245, 23000316], [23000079, 23000150], cards_, exports).export, name)
```

- [ ] **Step 2: 실패를 확인한다** — Run: `(cd .claude/skills/buffy-state-image/scripts && python3 -B -m unittest test_cards test_registered test_live_data)` / Expected: FAIL.
- [ ] **Step 3: 두 모듈을 만든다.**
- [ ] **Step 4: 통과를 확인한다** — 같은 명령 / Expected: PASS.
- [ ] **Step 5: 커밋한다** — `git commit -m "feat: 버피 상태 이미지의 대상과 가운데 그림을 찾는다"`

### Task 7: 합성 실행과 결과물

**Files:**
- Create: `scripts/make.py`, `scripts/test_make.py`, `SKILL.md`, `references/same-picture.json`(`[]`)
- Modify: `scripts/test_live_data.py`

**Interfaces:**
- Consumes: Task 2~6 의 모든 것.
- Produces:
  - `make.KINDS` — Global Constraints 표의 종류마다 `(manifest_kind, image_type, folder, buffy_border, base_border)`.
  - `make.DIFFERENCE_LIMIT: float` — Step 5 에서 정한다.
  - `make.compose(targets, ui: Source, buddy: Source, cards, render, current_icons: dict[int, Path | None], same_picture: list[dict], out: Path) -> dict` — 부작용은 `out` 아래 파일과 `render`(작업 목록을 받아 Task 5 CLI 의 결과 모양을 돌려주는 함수) 호출뿐이다. 시험에서 가짜 `render` 를 넣는다.
  - `make.main(argv=None) -> int` — CLI `python3 -B make.py --version 70.648 --commit <40자> [--brawler <id> …] [--out <폴더>]`. 순서: 환경 점검 → 데이터 폴더(없으면 받을 명령을 알리고 2) → `ui.sc`·`buddy.sc` 해독과 `decode-expected.json` 대조(다르면 다른 점을 알리고 2) → 텍스처를 `sips -s format png` 로 `cache_dir()/<파일 sha256>/tex{n}.png` 에 바꿔 두기(있으면 다시 하지 않는다) → 대상 읽기(`RegisteredUnavailable` 이면 2) → 지금 아이콘을 `cache_dir()/current/` 에 받기(못 받으면 그 아이템은 `None`) → `compose` → 대조표. 결과물 폴더가 이미 있으면 2. 종료 코드는 보류·못 만든 것이 없으면 0, 있으면 1, 실행할 수 없으면 2 다.
- 결과물 폴더 안:
  - 올릴 이미지: `gadget/buffy/{id}.webp` 등(Global Constraints 표).
  - `review/base/{kind}/{id}.webp`(기본 테두리 합성), `review/current/{kind}/{id}.{확장자}`(지금 아이콘 사본), `held/{결과물 안의 경로}`(보류한 버피 상태 이미지).
  - `review-sheet-01.png` …: 한 장에 30줄. 이름표는 `{brawler_name} {kind} {item_id} {가운데 그림}` 이고 보류면 앞에 `[보류]` 를 붙인다.
  - `manifest.json`: `{"gameVersion", "commit", "items": [{"kind", "brawlStarsId", "brawlerId", "image": {"imageType", "storedName", "format": "webp", "width", "height", "bytes", "sha256", "source": {"border", "picture", "gameVersion", "commit"}}, "review": []}], "notes": []}`. `storedName` 은 결과물 폴더 안의 경로다(`asset-store` 가 그 파일을 읽는다). 보류·못 만든 아이템은 `items` 에 넣지 않는다.
  - `report.json`, `report.md`: 종류별로 만든 수, 보류(`differs` 와 차이 값, `no_current_icon`), 못 만든 것(`not_found`·`ambiguous` 와 후보, 그리기 오류), 아이템마다 잰 차이, 해독 대조 결과, `provenance.json` 의 파일 해시.
- 보류 규칙(스펙 2.2 m): `difference(review/base/…, review/current/…) > DIFFERENCE_LIMIT` 이면 `differs`, 지금 아이콘이 없으면 `no_current_icon` 이다. 단, `references/same-picture.json` 에 그 아이템의 줄이 있고 줄의 `picture` 가 이번 가운데 그림과 같고 `currentSha256` 이 이번에 받은 지금 아이콘 파일의 sha256 과 같으면 `differs` 로 보류하지 않는다. 보고서에는 "사람이 같다고 본 것"으로 차이 값과 함께 적는다.
- `references/same-picture.json` 의 모양: `[{"itemId": 23000000, "picture": "icon_sp_x_1", "currentSha256": "…", "difference": 0.0, "date": "YYYY-MM-DD", "note": "…"}]`. 처음에는 `[]` 이다. 줄은 사람이 대조표를 보고 같은 그림이라고 판정한 것만 더하고 커밋한다.

- [ ] **Step 1: 실패하는 시험을 쓴다**

`test_make.py` 는 작은 `Library` 둘(Task 4 시험의 장면 모양)과 가짜 `render` 로 `compose` 를 부른다.
- 대상 셋(가젯·스타파워·하이퍼차지)이 각자 결과물 안의 경로에 쓰이고 `manifest.json` 의 `imageType`·`storedName`·`kind` 가 Global Constraints 표대로다.
- 가짜 `render` 가 한 아이템의 차이를 `DIFFERENCE_LIMIT + 1` 로 돌려주면 그 아이템은 `held/` 아래에 있고 `manifest.json` 에 없고 보고서의 보류에 `differs` 로 있다.
- 지금 아이콘이 `None` 인 아이템은 `no_current_icon` 보류다.
- 같은 아이템이 `same-picture.json` 에 그 지금 아이콘의 sha256 으로 있으면 보류되지 않고 `manifest.json` 에 있다. sha256 이 다르면(지금 아이콘이 바뀌었으면) 다시 `differs` 보류다.
- 가운데 그림이 `ambiguous` 인 아이템은 파일이 없고 보고서에 후보와 함께 있다. 다른 아이템은 만들어진다.
- `main` 에 이미 있는 `--out` 을 주면 2 이고 아무것도 쓰지 않는다.
- `main` 이 해독한 파일의 기대값이 `decode-expected.json` 과 다르면(시험에서는 기대값 파일을 바꿔 넣는다) 2 이고 결과물 폴더를 만들지 않는다.

- [ ] **Step 2: 실패를 확인한다** — Run: `(cd .claude/skills/buffy-state-image/scripts && python3 -B -m unittest test_make)` / Expected: FAIL.
- [ ] **Step 3: `make.py` 를 만든다.**
- [ ] **Step 4: 통과를 확인한다** — 같은 명령 / Expected: PASS.

- [ ] **Step 5: 33명 전체의 차이를 재서 한계를 정한다**

이 단계는 사용자의 판정이 필요하다. 서브에이전트가 실행하면 3번에서 멈추고 대조표와 값을 조정자에게 넘긴다. 조정자가 사용자에게 묻고 답을 돌려준다.

브록 23000079 의 지금 아이콘은 별도 세션이 교체하고 있다. 기준은 CDN 이 아니라 교체 전 파일 `.assets/2026-11-30-item-icon-frame/current-icons/starpower-23000079-before-2026-11-30.webp`(sha256 `1b23f2832165ce31898a2c7b89e1ab316630462cc71bf23fb005131d00e660b2`)다.
1. `DIFFERENCE_LIMIT` 를 임시로 크게(예: 255) 두고 전체를 돌린다. Run: `python3 -B .claude/skills/buffy-state-image/scripts/make.py --version 70.648 --commit 437af4bf141583719a77f4fc83d8763154191484 --out <스크래치 폴더>`
2. 그 결과물의 브록 23000079 기본 테두리 합성과 위 교체 전 파일의 차이 `b` 를 `render.cjs` 의 `difference` 로 잰다.
3. 보고서의 165개 차이를 큰 순으로 늘어놓고, `b` 이상인 것과 위에서 열 개를 대조표로 사용자에게 보인다. 사용자가 항목마다 "같은 그림"인지 "다른 그림"인지 판정한다.
4. "다른 그림"의 최솟값을 `d`(없으면 `b`), "같은 그림"의 최댓값을 `s` 라 한다. `s < d` 이면 `DIFFERENCE_LIMIT = (s + d) / 2` 다. `s ≥ d` 이면 `DIFFERENCE_LIMIT = d - 0.5` 로 두고, 한계를 넘는 "같은 그림"을 `same-picture.json` 에 더한다. `d` 는 언제나 한계보다 커야 한다.
5. 정한 값과 `s`, `d`, `b`, 날짜를 상수 위 주석에 적는다. 판정 결과는 보고서와 함께 사용자에게 남긴다.

- [ ] **Step 6: 실데이터 시험을 더한다**

`test_live_data.py` 에 거스 다섯을 합성해 탐색 때의 합성과 견주는 시험을 더한다. 기준 그림은 `.assets/2026-11-30-item-icon-frame/reference-gus/` 의 `bfull_gadget_gus_1.png`(23000513), `bfull_sp_gus_1.png`(23000511), `bfull_hc_gus_1_noanim.png`(23000919)와 `full_gadget_gus_1.png`, `full_sp_gus_1.png`, `full_hc_gus_1_noanim.png`(기본 테두리 합성)다. 모두 띠 순서로 그린 것이다(2026-11-30 오전에 다시 그렸다. 그 폴더의 `README.md`). 기준 그림이 없으면 경로를 알리며 실패한다. 단언은 `difference(합성, 기준) <= 6` 이다. 브록 23000079 의 기본 테두리 합성과 교체 전 파일(Step 5)의 차이가 `DIFFERENCE_LIMIT` 보다 크다는 것도 단언한다.

- [ ] **Step 7: 통과를 확인한다** — Run: 두 검사 명령(Global Constraints) / Expected: 모두 PASS.

- [ ] **Step 8: `SKILL.md` 를 쓴다**

머리의 `description` 은 "버피 상태 이미지(버피 테두리 + 가운데 그림)를 게임 파일로 합성할 때 사용한다. 새 버피가 등록됐을 때, 게임 버전이 바뀌었을 때, 버피 테두리 그림이 바뀌었을 때 해당한다. 올리는 일은 asset-store 가 한다." 로 쓴다. 본문은 스펙 8장의 순서다: 환경 점검, 데이터 받기, 새 버전의 해독 기대값(`make.py` 가 기대값이 없는 파일에서 멈추고 그 파일의 개수를 알리면, 앞 버전의 값과 견준 뒤 `decode-expected.json` 에 그 sha256 항목을 더한다. 앞 버전의 항목은 지우지 않는다), `make.py` 실행, 대조표와 보고서를 사용자와 보기(보류와 못 만든 것은 항목마다 판정. 같은 그림으로 판정한 보류는 `references/same-picture.json` 에 지금 아이콘의 sha256 과 함께 더해 커밋하고 다시 돌린다), `asset-store --dry-run` 을 보이고 확인받은 뒤 `--type GADGET_BUFFY_STATE --type STAR_POWER_BUFFY_STATE --type HYPER_CHARGE_BUFFY_STATE` 로 올리기, 다시 올릴 때의 `--overwrite` 와 CDN 캐시. 지킬 것: 운영 관리자의 프로필은 사용자가 띄우고 확인한다, 게임에 나오지 않은 버피는 만들지 않는다, 결과물을 커밋하지 않는다.

- [ ] **Step 9: 커밋한다** — `git commit -m "feat: 버피 상태 이미지를 합성해 결과물·대조표·보고서를 낸다"`

### Task 8: 출처 문서와 올리기 안내

**Files:**
- Modify: `.claude/skills/asset-collect/references/source-terms.md`
- Modify: `imstargg-tools/AGENTS.md`

- [ ] **Step 1: 출처 문서에 6장을 더한다**

제목 "6. 버피 상태 이미지(게임 파일 합성)". 읽은 날짜, 스펙 링크, 다음을 적는다(스펙 9장).
- 게임 파일 `ui.sc`·`buddy.sc` 의 그림 두 장(버피 테두리, 가운데 그림)을 게임이 놓는 자리 그대로 겹쳐 서비스에 직접 올린다(2026-11-30 사용자 결정, 스펙 2.1 의 3). 양은 70.648 에서 165장이다. 형식과 크기 외에는 고치지 않는다.
- 확인하지 못한 것: 팬 콘텐츠 정책의 "명시적 허락 없이 에셋을 고치지 않는다"와 합성의 관계, 이용약관의 정보 취득 조항과의 관계. 법률 판단이 아니라 운영자의 판단이다. map-render 출처 문서와 5.4 의 "확인 필요"와 같은 자리다.
- 1장의 표에 "게임 파일(ui.sc, buddy.sc) | 버피 상태 이미지 | 6장 | 6장" 줄을 더한다.

- [ ] **Step 2: `imstargg-tools/AGENTS.md` 의 "에셋 저장"을 고친다**

"크기를 정하지 않은 유형은 적지 않는다" 줄 뒤에 다음 뜻의 줄을 더한다: 버피 상태 이미지 유형(`GADGET_BUFFY_STATE`, `STAR_POWER_BUFFY_STATE`, `HYPER_CHARGE_BUFFY_STATE`)은 버피 상태 이미지 스킬이 크기를 정해 만든 것이라 받은 그대로 올린다. 결과물 폴더는 `.assets/{날짜}-buffy-state-{버전}/` 이고, 보류한 이미지는 `manifest.json` 에 없어 올라가지 않는다.

- [ ] **Step 3: 커밋한다** — `git add .claude/skills/asset-collect/references/source-terms.md imstargg-tools/AGENTS.md && git commit -m "docs: 버피 상태 이미지의 출처 판단과 올리기 안내를 적는다"`

### Task 9: 운영 반영 (사용자와 함께)

이 태스크는 코드를 쓰지 않는다. 단계마다 사용자의 답을 받고 다음으로 간다. 답 없이 넘어가지 않는다.

- [ ] **Step 1: 앞선 일을 확인한다**
  - [저장·API·화면 계획](2026-11-30-buffy-state-image-serve.md)이 끝났고, 그 core-api 가 운영에 배포됐는지 사용자에게 묻는다(배포 확인은 `reference_deploy_verification` 메모의 방법). 배포 전에 올려도 옛 백엔드는 새 유형을 읽지 않으므로 화면은 그대로다. 다만 확인은 배포 뒤에만 된다.
  - 브록 23000079 의 기본 아이콘 교체(별도 세션)가 끝났는지 본다. 끝나지 않았으면 브록 23000079 는 보류로 남는다.
- [ ] **Step 2: 게임 화면 한 장을 받는다 (스펙 4.2, 10장)**
  버피를 가진 계정의 아이템 화면 한 장(가젯·스타파워·하이퍼차지 가운데 하나)을 사용자에게 받아, 같은 아이템의 버피 상태 이미지와 나란히 보인다. 가운데 그림과 테두리 안의 크기·위치가 다르면 올리지 않고 설계로 돌아간다(반짝임·불꽃은 일부러 뺐으니 견주지 않는다).
- [ ] **Step 3: 전체를 합성한다**
  Run: `python3 -B .claude/skills/buffy-state-image/scripts/make.py --version 70.648 --commit 437af4bf141583719a77f4fc83d8763154191484`
  Expected: 종료 코드 0 또는 1. 보고서의 만든 수와 보류·못 만든 것을 사용자에게 보이고, 대조표를 `SendUserFile` 로 보낸다. 사용자가 165장(보류 제외)을 보고 판정한다. 보류 가운데 사용자가 같은 그림이라고 판정한 것은 `references/same-picture.json` 에 더해 커밋하고 다시 돌린다. 브록 23000079 의 기본 아이콘이 바뀌었으면 그 보류가 풀리는지 본다(`--brawler 16000003 --out <새 폴더>`).
- [ ] **Step 4: 미리 보기를 확인받는다**
  사용자에게 운영 프로필의 core-admin(새 코드)을 띄워 달라고 한다. 그 프로필이 운영인지 사용자에게 확인받는다.
  Run: `./imstargg-tools/bin/asset-store <결과물 폴더> --type GADGET_BUFFY_STATE --type STAR_POWER_BUFFY_STATE --type HYPER_CHARGE_BUFFY_STATE --dry-run`
  Expected: `summary` 의 올릴 수가 manifest 의 항목 수와 같고 `failed` 가 비어 있다. 결과를 보이고 올려도 되는지 묻는다.
- [ ] **Step 5: 올린다** — 사용자가 올리라고 한 뒤에만 같은 명령을 `--dry-run` 없이 돌린다. Expected: 종료 코드 0. 결과의 `summary` 를 보고한다.
- [ ] **Step 6: 확인한다**
  5분 뒤 `https://api.imstargg.com/v1/brawlers/16000061` 의 `items.gadgets[*].buffyStateImageUrl` 에 주소가 있는지 본다(core-api 가 배포됐을 때). 프런트가 배포된 뒤, 버피를 가진 플레이어의 화면에서 버피 테두리가 보이는지 사용자에게 확인받는다. 프런트와 core-api 의 릴리스는 `/release` 가 한다.
