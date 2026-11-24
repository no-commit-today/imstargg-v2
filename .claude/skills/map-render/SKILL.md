---
name: map-render
description: 브롤스타즈 맵을 게임 격자 또는 사용자가 제공한 스크린샷에서 판독해 자체 SVG 타일로 그린 WebP를 제작한다. 서비스 맵 이미지 생성·갱신, 새 모드·타일 확인, 시즌 테마와 기능 변경 구분, 누락 지도의 검토에 사용한다.
---

# 브롤스타즈 맵 제작

이벤트 ID로 배치를 읽고 자체 SVG로 게임 화면과 가까운 WebP를 만든다. 충돌·은신·득점 위치는 게임 데이터에서 읽는다. 수풀의 층, 벽의 앞면, 목표물의 크기와 기준점은 [근거의 순서](references/sources.md)대로 확인한다. 이름이나 참고 PNG가 필요하면 `asset-collect`를 사용한다.

지형은 `scripts/materials.cjs`, 스폰·목표물·골문은 `scripts/tiles.cjs`에서 그린다. 일반 맵은 칸당 32px, 큰 맵은 긴 쪽 최대 1600px다. 상자·수풀·금고·점프대·골문은 여러 칸에 걸쳐 보일 수 있다. 경기 구역은 맵의 첫 칸부터 마지막 칸까지 출력한다. 가장자리와 이어진 보이지 않는 벽(J)은 경기장 밖이다. 너비가 21칸 이하인 맵은 경기장 밖을 투명으로 두므로 결과 WebP에 투명 영역이 있을 수 있고, 더 넓은 맵은 고정 파랑(`#1f97df`)으로 칠한다. 통째로 빈 가장자리 줄은 자른다(자른 범위는 매니페스트의 `crop`에 남는다. 위쪽을 잘랐으면 첫 줄의 솟은 타일이 잘리지 않도록 칸 크기의 절반만큼 위 여백 `crop.headroom`을 더해 출력하며, 이미지 높이는 `crop.height`×칸 크기에 이 값을 더한 값이다). 가장자리와 이어지지 않은 J와 물(V)은 지면과 같게 표시한다. 섬 맵의 바다는 장식 칸의 네모와 그림 가장자리의 둑 없이 물로 이어서 그린다. 확인된 일반 경기장에서는 골문 그림과 연결된 부활 지점을 중복 표시하지 않는다. 실제 충돌 칸과 부활 좌표는 `layouts/{id}.json`에서 확인한다.

발판이 벽이나 수풀 옆에 있으면 앵커 좌표와 그림이 걸친 이웃 칸을 함께 확인한다. 점프대·텔레포터·회복 발판은 바닥 그림자 위에 놓이며 앞줄 지형이 그 위를 가린다. 파워 큐브 상자는 선 줄에 따라 뒷줄 수풀을 가리고 앞줄 수풀에 가려진다. 핫존 점령 원과 팀 스폰은 지형 위의 표식으로 표시한다.

## 게임 데이터에서 제작

저장소 루트에서 실행한다. Python 3.11 이상과 Node.js, sharp가 필요하다. 이 저장소에서는 관리자 프론트엔드에 설치된 sharp를 사용할 수 있다. 아래 예시는 조사 때 확인한 게임 버전으로 맵 하나를 재현한다.

```sh
skill=.claude/skills/map-render/scripts
study=.assets/2026-11-23-map-render-study
python3 -B "$skill/make_maps.py" \
  --inventory "$study/inventory.json" \
  --data "$study/game-data-70.648" --provenance "$study/provenance.json" \
  --checks .assets/2026-11-23-map-depth-review/render-checks.json \
  --id 15000007 --out .assets/map-render-15000007
```

`--id`를 반복하면 여러 맵을 선택할 수 있다. 생략하면 인벤토리 전체를 처리한다. 인벤토리는 서비스에 등록된 이벤트 목록을 사용한다. 최소 형식은 `[{"id":15000007,"modeId":0,"mapName":"Hard Rock Mine"}]`이다. `modeId`는 서비스의 숫자 ID다. 맵 이름이 같아도 이벤트 ID가 다르면 별개로 처리한다.

외형은 최신 게임 데이터에 적힌 그 맵의 테마(`environment`)와 그 테마의 타일 세트로 정한다. 테마가 바뀌면 그림도 바뀐다. 레이아웃의 `themeArt`에 있는 미리보기 바닥색이 바닥의 두 색을 정한다. 참고 PNG는 외형을 고르는 데 쓰지 않으며 `--references` 옵션과 작업 파일의 `reference` 칸은 없다(`reference` 칸이 있으면 오류다). 타일 세트 그림이 없으면 `missing-tile-art`로 검토 상태가 된다. 스크린샷으로만 읽은 맵은 `screenshot-only`로 검토 상태가 된다. `--checks`에 기록하는 독립 출처 검증은 별도로 적용한다.

## 외형 변경 검증

이전판과 개선판의 배치가 같은지 확인한 뒤, 일반 참고 PNG의 바깥 한 칸을 제외하고 비교한다. 아래 명령은 정렬을 확인한 맵의 RGB 평균 절대 오차와 타일별 밝기 SSIM을 계산하며, 벽·수풀·목표물 안쪽의 오차도 따로 낸다. 점수가 낮은 맵은 버전·범퍼·트랙·모드 목표물처럼 차이를 만든 셀을 확대해 본다. 공개 참고본이 더 오래된 것으로 확인된 이벤트는 `--exclude`로 지정한다.

```sh
node .claude/skills/map-render/scripts/compare.cjs \
  --baseline .assets/2026-11-23-map-render-v2 --candidate .assets/2026-11-23-map-render-v3 \
  --reference .assets/2026-11-23-map-render-references --exclude 15001229 --out /tmp/map-scores.json
```

참고 PNG와의 점수는 판정 기준이 아니고 이전판과 개선판을 견줄 때만 쓴다. 참고본과 역할이 다른 표식은 게임 데이터와 실제 경기 자료를 우선한다. 아레나 포탑·본진과 페인트 브롤의 공이 대표적인 사례다.

연구 폴더가 없는 환경에서는 공개된 CSV 버전과 그 버전을 포함한 커밋을 고른다. 스크립트가 6개 표와 출처·SHA-256을 담은 `provenance.json`을 같은 폴더에 저장한다. `--data`에 그 폴더를, `--provenance`에 해당 파일을 전달한다. 새 패치의 작업이면 최신 공개판이 대상 이벤트의 실제 배치와 맞는지 확인한다.

```sh
python3 -B .claude/skills/map-render/scripts/get_data.py \
  --version 70.648 --commit 437af4bf141583719a77f4fc83d8763154191484 \
  --out .assets/game-data-70.648
```

## 타일 세트를 그리거나 고칠 때

타일 세트의 요소를 그리거나 고치기 전에 시험판을 만든다. 시험판은 모든 지형 기호를 하나씩 따로, 앞뒤로 겹친 쌍과 3×3 덩어리로 놓은 작은 레이아웃이다. 렌더하고 근거 그림과 나란히 놓고 요소마다 본다. 근거의 순서는 [참고 출처](references/sources.md)를 따른다. 시험판에는 그림이 확인되지 않은 기호가 들어 있어 `missing-tile-art`가 나오지만 그대로 그려진다.

```sh
python3 -B .claude/skills/map-render/scripts/board.py --tile-set hub_ --environment Hub --floor 158,85,113 \
  --out .assets/board-hub/board.json
echo '[{"layout":".assets/board-hub/board.json","output":".assets/board-hub/board.webp"}]' > .assets/board-hub/jobs.json
node .claude/skills/map-render/scripts/render.cjs .assets/board-hub/jobs.json
```

`--tile-set`은 `location_themes.csv`의 `TileSetPrefix`(기본 타일 세트는 빈 값), `--environment`는 `LocationTheme`, `--floor`는 같은 표의 미리보기 바닥색이다. 요소를 근거에 맞게 그렸으면 `scripts/tilesets.cjs`의 그 타일 세트 `unverified`에서 그 기호를 지운다.

## 확인이 필요한 입력

- **새 모드 또는 새 기호.** `layouts/{id}.json`의 좌표·원문 문자와 추가 좌표 정보를 본다. 왼쪽 위가 (0,0)이다. 목표물인지, 경기 중에만 생기는 아이템인지, 지형인지 실제 화면·모드 설명과 대조한다. 새 기능이 확인되면 판독 규칙과 SVG 기호를 함께 추가하고 해당 모드의 맵을 다시 그린다.
- **환경·계절 변경.** 이전 버전과 격자, 목표물, 좌표 정보, 타일의 기능을 비교한다. 외형만 바뀌면 새 테마의 타일 세트 그림으로 다시 그리고, 그 그림이 없으면 `missing-tile-art`로 검토한다. 같은 격자를 공유하는 솔로·듀오·트리오 쇼다운은 각각 사용할 스폰 위치가 다를 수 있다.
- **비주류·이벤트 모드.** 맵 ID와 버전을 특정하고 Brawlify 이외의 독립 출처에서 지형과 목표물을 확인한다. BrawlAPI의 Brawlify 이미지 주소나 그 이미지의 전재는 하나의 출처다. 확인 범위와 충돌을 `--checks`에 기록한다. [근거 파일 형식](references/sources.md)
- **CSV 누락·이미지와 충돌.** 사용자가 제공한 게임 화면이나 이용 가능한 참고 이미지를 보정한 뒤 `--screenshots <폴더>`를 준다. CSV도 있으면 같은 이벤트의 지형·오브젝트와 대조한다. CSV가 없으면 이미지 판독 결과로 검토본을 만든다. [스크린샷 보정 방법](references/screenshot.md)

## 결과 읽기

| 경로 | 내용 |
|---|---|
| `event/map/{id}.webp` | 적용된 판독·검증 기준을 통과한 배포 후보 |
| `review/event/map/{id}.webp` | 미확인 요소, 출처 충돌 또는 추가 확인이 필요한 지도 |
| `layouts/{id}.json` | 원본 격자, 문자별 지형, 목표물 좌표, 모드와 환경, 개별 검토 근거 |
| `manifest.json` | 대상별 상태, 이미지 경로와 크기·해시, 이슈, 원본 데이터 버전 |

인계할 때 후보·검토·입력 누락·오류 개수를 각각 보고한다. 주요 모드와 새 모드에서 WebP를 열어 방향, 장애물 무늬와 목표물 위치를 확인한다. 근거의 범위도 함께 알린다. 기존 폴더와 내용이 같은 재실행은 허용된다. 입력이나 판독 결과가 바뀌면 새 `--out`으로 만들고 매니페스트를 대조한다.

## 관리자 API로 등록

사용자가 등록을 요청하면 `manifest.json`에서 해당 이벤트의 `status`가 `ready`인지 확인하고 `file`에 적힌 자체 제작 WebP를 사용한다. 실행 중인 `core-admin`의 프로필이 대상 DB와 스토리지를 결정한다. 예를 들어 저장소 루트에서 레이어 케이크 한 장을 등록하는 요청은 다음과 같다.

```sh
curl --fail --request PUT \
  --form 'file=@.assets/2026-11-23-map-render-v4/event/map/15000082.webp;type=image/webp' \
  http://localhost:8080/events/15000082/image
```

등록 후에는 `GET /images?type=BATTLE_EVENT_MAP`의 `imageUrl`로 저장 결과를 확인한다. `GET /images/unregistered?type=BATTLE_EVENT_MAP`은 이미지가 필요한 이벤트 ID를 반환한다. 같은 이벤트에 다시 PUT하면 기존 이미지가 교체된다.

### 묶음 교체

여러 맵을 한꺼번에 바꿀 때는 아래 순서를 따른다. 모든 스크립트는 `scripts/`에 있다.

1. `python3 registered.py --admin http://localhost:8080 --out REG` — 등록된 이벤트 목록(`inventory.json`)과 운영 이미지(`event/map/{id}.webp`, `registered.json`)를 받는다. GET만 보낸다.
2. 인벤토리로 전체를 다시 만든다(`make_maps.py`).
3. `node review_sheets.cjs --candidate OUT --registered REG [--screens DIR] [--previous OLD/manifest.json] --out REVIEW` — 달라진 맵만 타일 세트별 비교본(`REVIEW/sheets/`, 기본 타일 세트는 `default-n.png`)과 `changes.json`으로 만든다. 왼쪽부터 운영 이미지, 새 그림, 게임 화면이며 검토 상태인 맵은 새 그림에 빨간 테두리가 있다. 렌더에 실패한 맵(`error`, `missing`)은 비교본에 없고 `changes.json`의 `failed`에 id와 상태로 남는다. 그림이 없는 타일 세트나 근거 없는 요소를 쓰는 맵(`missing-tile-art`)은 `REVIEW/sheets/no-art/`에 따로 모이고, 승인 목록에 넣어도 `upload_maps.py`가 거부한다. 새 게임 데이터를 받았을 때는 이전 매니페스트를 `--previous`로 주면 테마가 바뀐 맵이 `theme-changes.json`에 `{id, from, to}`로 남으니 그 맵부터 본다.
4. 비교본을 사용자에게 보여 주고, 사용자가 승인한 id만 한 줄에 하나씩 파일에 적는다. 사용자가 승인하지 않은 id는 올리지 않는다.
5. `python3 upload_maps.py --manifest OUT/manifest.json --approved IDS.txt --dry-run`으로 계획을 확인한 뒤 `--dry-run`을 빼고 올린다. 맵마다 `PUT /events/{id}/image`를 보내고 CDN에서 다시 받아 sha256을 견주며, 하나라도 실패하면 나머지를 계속 처리한 뒤 실패한 id를 적고 종료 코드 2로 끝난다. 연결된 `core-admin`은 운영 스토리지를 바꾼다. 기존 이미지를 교체한 직후의 해시 불일치는 CDN 캐시 지연일 수 있다. 실패한 id만 승인 목록에 남겨 도구를 다시 돌리면 그 맵을 다시 올린 뒤 검사한다.
