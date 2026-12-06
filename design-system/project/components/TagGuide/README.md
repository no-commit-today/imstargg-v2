# TagGuide

플레이어 태그와 클럽 태그를 게임 어디에서 찾는지 그림으로 보이는 안내다. 글자 버튼 하나로 열고 `Dialog` 안에 담는다.

## 여는 버튼

- `<button class="isg-btn isg-btn--text" type="button" aria-haspopup="dialog">` 안에 `circle-question-mark` 아이콘과 글자 "태그 찾는 법".
- 검색 칸 아래에 하나만 둔다. 둘 곳은 홈, 통합 검색 결과, 플레이어·클럽 없음 화면이다.
- 버튼 옆이나 아래에 설명 문장을 두지 않는다.

## 창 안에 넣는 것

- 제목은 "태그 찾는 법" 이다.
- 단계 그림에 보이는 게임 닉네임 · 태그는 서비스 운영자 본인 계정이라 가리지 않는다(사람 확인 2026-12-07).
- `<div class="isg-guide">` 안에 순서대로:
  - 고르는 묶음 `SegmentedControl`(`aria-label="태그 종류"`): "플레이어 태그", "클럽 태그".
  - 단계 `<ol class="isg-guide__steps">`. 단계 하나는 `<li class="isg-guide__step">` 이고 문구 `<p class="isg-guide__cap"><span class="isg-guide__num" aria-hidden="true">1</span>문구</p>` 와 그림 `<img class="isg-guide__img" width height alt="그림이 보이는 것">` 이다.

## 문구와 그림

| 종류 | 단계 | 문구 | 그림 |
|---|---|---|---|
| 플레이어 태그 | 1 | 로비 왼쪽 위 프로필을 눌러요 | `tag-guide-player-1.webp` |
| 플레이어 태그 | 2 | 프로필 사진 아래가 플레이어 태그예요 | `tag-guide-player-2.webp` |
| 클럽 태그 | 1 | 로비 오른쪽 클럽을 눌러요 | `tag-guide-club-1.webp` |
| 클럽 태그 | 2 | 오른쪽 위 인원수를 눌러요 | `tag-guide-club-2.webp` |
| 클럽 태그 | 3 | 클럽 태그를 확인해요 | `tag-guide-club-3.webp` |

## 규칙

- 처음 열리는 쪽은 플레이어 태그다. 클럽 없음 화면에서 열 때만 클럽 태그다.
- 그림은 2:1 이고 창 폭을 채운다. 누를 곳 주변만 잘라 낸 게임 화면이라 360 폭에서도 태그가 읽힌다.
- 그림 안의 노란 테두리는 게임 화면에 그려 넣은 표시다. 화면의 노랑 규칙(로고, 핵심 지표 띠, S 티어)과 따로 본다.
- 단계 번호는 `ink` 동그라미에 `on-ink` 숫자다. 번호는 목록 순서가 전하므로 낭독에서 뺀다(`aria-hidden`).
- 그림마다 무엇이 보이는지 `alt` 로 적는다.
- 단계 사이에 선을 긋지 않는다.
