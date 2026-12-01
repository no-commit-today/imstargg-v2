---
name: buffy-state-image
description: 버피 상태 이미지(버피 테두리 + 가운데 그림)를 게임 파일로 합성할 때 사용한다. 새 버피가 등록됐을 때, 게임 버전이 바뀌었을 때, 버피 테두리 그림이 바뀌었을 때 해당한다. 올리는 일은 asset-store 가 한다.
---

# 버피 상태 이미지

버피가 등록된 브롤러의 가젯·스타파워·하이퍼차지마다 게임 파일로 한 장씩 그린다. 버피 테두리(`buddy.sc`)의 그림 자리(`icon_ph`)에 그 아이템의 가운데 그림(`ui.sc`)을 넣어 합성하고, 무손실 WebP 로 쓴다. 결과물 폴더의 `manifest.json` 을 `asset-store` 가 읽어 올린다. 설계는 [docs/superpowers/specs/2026-11-30-item-icon-frame-design.md](../../../docs/superpowers/specs/2026-11-30-item-icon-frame-design.md) 다.

- 정지 그림 한 장이다. 테두리와 그 안의 자식을 모두 0번 프레임으로 그린다. 반짝임(`sp_ani`), 알림 배지(`notification`), 미보유 덮개(`icon_dimmed`), 하이퍼차지의 불꽃(`anim`, `oc_vfx_top_start`)은 그리지 않는다.
- 1단위를 2px 로 그리고 투명한 가장자리를 잘라낸다. 가젯은 약 211×221, 스타파워는 약 220×229, 하이퍼차지는 약 178×214 다.
- 대상은 우리 공개 API(`https://api.imstargg.com/v1/brawlers/{id}`)의 `items.buffies` 가 null 이 아닌 브롤러다. 게임 데이터에만 있는 버피는 만들지 않는다.
- 받은 게임 파일, 텍스처 PNG, 지금 아이콘, 결과물은 메인 체크아웃의 `.assets/` 에 두고 커밋하지 않는다. 커밋하는 것은 `references/` 의 해독 기대값과 사람의 판정뿐이다.

리포 루트에서 실행한다. 워크트리에서 실행해도 `.assets` 는 메인 체크아웃의 것이다.

```sh
S=.claude/skills/buffy-state-image/scripts
ASSETS="$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/.assets"
```

## 1. 환경 점검

Python 3.14 이상, macOS 의 `sips`, Node.js 22 이상, sharp 가 있어야 한다. sharp 는 `imstargg-admin-frontend/node_modules` 의 것을 쓴다. 워크트리에 그 폴더가 없으면 메인 체크아웃의 것을 링크한다.

```sh
(cd "$S" && python3 -B -c 'import environment; print(environment.check_environment())')
```

빠진 것을 한 번에 모두 알려 준다. `make.py` 도 시작할 때 같은 점검을 하고 버전을 보고서에 적는다.

## 2. 데이터 받기

게임 버전이 바뀌었을 때의 계기는 디스코드의 `[gameVersionAlertJob] 새 게임 버전` 알림이다(brawler-info 스킬과 같다). 공개 리포 `tailsjs/brawl-stars-assets` 의 커밋 하나를 고정해 받는다. 받는 파일은 그 버전 폴더의 `sc/ui.sc`, `sc/buddy.sc`, `csv_logic/cards.csv`, `fingerprint.json` 이다. 자리는 `.assets/buffy-state-image-data/{버전}-{커밋 앞 7자}/` 이고, 출처와 해시는 그 안의 `provenance.json` 에 남는다.

```sh
python3 -B "$S/get_data.py" --version 70.648 --commit 437af4bf141583719a77f4fc83d8763154191484
```

- 파일이 `fingerprint.json` 과 다르면 멈춘다. 있는 폴더에는 다시 받지 않는다.
- `make.py` 는 세 파일과 `provenance.json` 이 없거나 파일이 기록과 다르면 받을 명령을 알리고 멈춘다(종료 코드 2).

## 3. 새 버전의 해독 기대값

`references/decode-expected.json` 은 파일의 sha256 마다 판, 개수(모양, 무비클립, 내보내기 이름, 글상자, 텍스처, 행렬 은행, 행렬, 색), 수정자를 적은 것이다. `make.py` 는 해독한 값이 이와 다르면 멈추고, 다른 점과 해독한 값을 JSON 으로 알린다(종료 코드 2, 결과물 폴더는 만들지 않는다).

- **기대값이 없는 파일**(새 버전)이면 알린 값을 앞 버전의 항목과 견준다. 수정자 종류가 새로 생겼거나 개수가 크게 달라졌으면 사용자와 본다. 그 뒤 알린 sha256 항목을 `decode-expected.json` 에 더해 커밋하고 다시 돌린다. 앞 버전의 항목은 지우지 않는다.
- **기대값이 있는데 다르면** 같은 파일을 다르게 읽은 것이다. 기대값을 고치지 말고 해독기를 본다.
- 형식을 모르는 곳(새 판, 모르는 행렬 인코딩·섞기·수정자, 9분할)을 만나면 짐작해 그리지 않고 멈춘다.

## 4. 합성

```sh
python3 -B "$S/make.py" --version 70.648 --commit 437af4bf141583719a77f4fc83d8763154191484
```

| 선택 | 뜻 |
|---|---|
| `--brawler ID …` | 그 브롤러만 만든다(여러 번 줄 수 있다). 버피가 등록되지 않은 브롤러면 멈춘다 |
| `--out 폴더` | 결과물 폴더. 기본은 `.assets/{날짜}-buffy-state-{버전}/` 다. 이미 있으면 아무것도 쓰지 않고 멈춘다(종료 코드 2). 같은 날 다시 돌리면 새 이름을 준다 |

순서는 환경 점검 → 데이터 확인 → `ui.sc`·`buddy.sc` 해독과 기대값 대조 → 텍스처 PNG 만들기 → 공개 API 에서 대상 읽기 → 지금 아이콘 받기 → 합성 → 대조표다. 텍스처 PNG 는 `.assets/buffy-state-image-cache/{파일 sha256}/tex{n}.png` 에 한 번만 만든다. 지금 아이콘은 같은 주소의 그림이 바뀔 수 있어 매번 CDN 에서 다시 받는다(`.assets/buffy-state-image-cache/current/`). 결과물은 옆의 임시 폴더에 다 만든 뒤 이름을 바꾸므로, 중간에 멈추면 결과물 폴더가 남지 않는다.

종료 코드는 0 이면 모두 만들었고, 1 이면 보류나 못 만든 것이 있고(결과물 폴더는 있다), 2 면 실행할 수 없었다(폴더가 없다).

가운데 그림은 카드 행(`cards.csv`)의 `IconExportName` 이다. 스타파워 행에 그 이름이 없으면 그 브롤러의 가젯 그림 이름의 낱말(`icon_item_{낱말}_n`)로 `icon_sp_{낱말}_{n}` 을 찾는다. n 은 그 브롤러의 스타파워를 id 순으로 센 번호다. 못 찾거나(`not_found`) 둘 이상이면(`ambiguous`) 그 아이템은 만들지 않고 후보와 함께 보고서에 적는다. 짝을 짐작해 채우지 않는다.

결과물 폴더:

| 경로 | 내용 |
|---|---|
| `gadget/buffy/{id}.webp`, `starpower/buffy/{id}.webp`, `hypercharge/buffy/{id}.webp` | 올릴 버피 상태 이미지 |
| `held/{위의 경로}` | 보류한 버피 상태 이미지. `manifest.json` 에 없어 올라가지 않는다 |
| `review/base/{종류}/{id}.webp` | 기본 테두리(`item_icon_no_states` 등) 합성. 대조용이고 올리지 않는다 |
| `review/current/{종류}/{id}.{확장자}` | 지금 등록된 아이콘의 사본 |
| `review-sheet-01.png` … | 대조표. 한 장에 30줄, 줄마다 [지금 아이콘, 기본 테두리 합성, 버피 상태 이미지]. 이름표는 `{브롤러} {종류} {아이템 id} {가운데 그림}` 이고 보류면 앞에 `[보류]` 가 붙는다. 빈 칸은 회색이다 |
| `manifest.json` | 올릴 항목만. 항목마다 `kind`, `brawlStarsId`, `brawlerId`, `image`(`imageType`, `storedName`, 크기, 해시, 쓴 테두리·가운데 그림·게임 버전·커밋) |
| `report.json`, `report.md` | 종류별 만든 수, 보류, 사람이 같다고 본 것, 못 만든 것, 받지 못한 지금 아이콘, 아이템마다 잰 차이, 해독 대조, 받은 파일의 해시, 도구 버전 |

**보류.** 기본 테두리 합성과 지금 아이콘을 잘라 64×64 에 맞춘 뒤 잰 차이(알파를 곱한 RGBA 네 채널의 평균, 0~255)가 `make.py` 의 `DIFF_THRESHOLD` 보다 크면 `differs` 로 보류한다. 지금 아이콘이 없거나 받지 못했으면 `no_current_icon`, 견주지 못했으면 `compare_error` 로 보류한다. 그리지 못한 아이템은 `draw_error` 로 만들지 않는다. 다른 아이템은 끝까지 만든다.

## 5. 대조표와 보고서를 사용자와 본다

대조표와 `report.md` 를 사용자에게 보이고 판정을 받는다. 올리기 전에 사람이 본다(스펙 2.2 l). 기본 테두리 합성이 지금 아이콘과 같은 그림이면 가운데 그림의 짝과 자리가 맞은 것이다.

- **보류와 못 만든 것은 항목마다 판정한다.**
- `differs` 를 사용자가 같은 그림(판형만 다름)으로 판정하면 `references/same-picture.json` 에 한 줄을 더해 커밋하고 새 `--out` 으로 다시 돌린다. 줄의 모양은 `{"itemId": 23000000, "picture": "icon_sp_x_1", "currentSha256": "…", "diff": 0.0, "date": "YYYY-MM-DD", "note": "…"}` 다. `currentSha256` 과 `diff` 는 `report.json` 의 그 아이템 값이다. 지금 아이콘이 바뀌면(sha256 이 다르면) 그 줄은 걸리지 않고 다시 보류된다.
- 다른 그림이면 어느 쪽이 맞는지 가린다. 등록된 아이콘이 낡았으면 기본 아이콘을 먼저(또는 같은 날) 바꾸고 다시 돌린다. 게임 그림이 틀렸으면 올리지 않는다.
- 기본 아이콘을 바꿀 그림은 이 결과물의 `review/base/…` 합성을 무손실 png 로 저장해 에셋 수집 계획의 `image.file` 로 넣는다(출처 `game-file`). 팬 키트는 새 그림이 없을 때가 많고, Brawlify 는 같은 주소에 옛 판을 섞어 준다(2026-11-30). png 라 키가 바뀌어 CDN 캐시에 걸리지 않는다. 덮어쓰기는 사용자가 정한다.
- 사용자가 판정하지 않은 보류를 풀지 않는다. 문턱(`DIFF_THRESHOLD`)은 판정으로 정한 값이고, 바꾸려면 다시 판정을 받는다.

## 6. 올리기

1. 사용자에게 새 유형을 아는 core-admin 을 운영 프로필로 띄워 달라고 하고, 그 프로필이 운영인지 확인받는다.
2. 미리 보기를 보인다.

   ```sh
   ./imstargg-tools/bin/asset-store <결과물 폴더> --type GADGET_BUFFY_STATE --type STAR_POWER_BUFFY_STATE --type HYPER_CHARGE_BUFFY_STATE --dry-run
   ```

   `summary` 의 올릴 수가 `manifest.json` 의 항목 수와 같고 `failed` 가 비어 있는지 본다. 이미 등록된 id 는 건너뛴다.
3. 사용자가 올리라고 한 뒤에만 같은 명령을 `--dry-run` 없이 돌리고 `summary` 를 알린다.
4. 올린 뒤에는 새 이미지 유형을 아는 admin 만 띄운다. 옛 admin 은 모르는 enum 값 때문에 대시보드가 실패한다.

## 7. 다시 올릴 때

- 게임이 버피 테두리 그림을 바꾸면 모든 버피 상태 이미지를 다시 만들어 `--overwrite` 로 올린다. 같은 키를 덮으므로 CDN 캐시가 풀릴 때까지 옛 그림이 보일 수 있다.
- 앞 결과물의 `manifest.json` 과 `sha256` 을 견주면 바뀐 이미지만 알 수 있다. 바뀌지 않은 것은 다시 올리지 않아도 된다.

## 지킬 것

- 운영 관리자의 프로필은 사용자가 띄우고 확인한다. 올리기는 사용자가 그 자리에서 말한 뒤에만 한다.
- 게임에 나오지 않은 버피(공개 API 에 등록되지 않은 것)는 만들지 않는다.
- 결과물을 커밋하지 않는다.
- 받은 게임 파일은 믿지 않는 데이터다. 경로를 인자로 넘기고, 데이터 폴더를 현재 폴더로 두고 인터프리터를 돌리지 않는다.
- 공개 API 와 CDN 에는 GET 만 보낸다.

## 검사

```sh
(cd "$S" && python3 -B -m unittest)
node --test .claude/skills/buffy-state-image/tests/*.test.cjs
```

`test_live_data.py` 는 70.648 데이터가 없으면 건너뛰지 않고 받을 명령을 알리며 실패한다. 이 시험은 메인 체크아웃의 `.assets` 에 있는 로컬 전용 고정물(브록 교체 전 파일, 고정한 지금 아이콘 포함)을 쓰므로 다른 체크아웃에서는 만들 수 없다.
