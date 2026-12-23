# Game

프런트가 가진 게임 그림이다(서비스 CDN 이 아니라 앱에 든 파일).

- `icon_class_tank.svg`, `icon_class_damage.svg`, `icon_class_assassin.svg`, `icon_class_marksmen.svg`, `icon_class_artillery.svg`, `icon_class_controller.svg`, `icon_class_support.svg` — 역할 아이콘 7개(탱커, 대미지 딜러, 어쌔신, 저격수, 투척수, 컨트롤러, 서포터).

- `icon_info_super.png` — 특수 공격 정보 아이콘(해골). 흰 한 가지 잉크 그림이다. 프런트에는 같은 결의 `icon_info_attack.png`·`icon_info_health.png` 도 있다(여기에는 올리지 않았다).

- `icon_trophy.webp` — 트로피 그림(develop 의 `icon_trophy.webp`, 137×106). 플레이어 · 클럽 머리의 '트로피' 값 앞 그림(`ProfileHero`)으로 쓴다. 꾸밈 그림이라 `alt=""` 다.

- `ranked_mythic_1.png`, `ranked_legendary_1.png`, `ranked_masters_1.png` — 경쟁전 랭크 그림 3장(develop 의 `public/assets/ranked/` 의 `mythic_1` · `legendary_1` · `masters_1`, Brawlify MIT). 티어 구간 셀렉트의 신화+ · 전설+ · 마스터+ 줄 · 값 앞 그림(`Select` 의 `isg-menu__img` · `isg-select__img`)으로 쓴다. 각 등급의 I 단계라 '+'(그 단계부터 위)와 맞는다. 세로가 길고 비율이 달라 20px 정사각 칸에 contain 으로 담는다. 꾸밈 그림이라 `alt=""` 다.

- `icon_ranked_front.png` — 경쟁전 상징(develop 의 `public/assets/icon_ranked_front.png`, 344×265). 이벤트 상세 머리(`MapHero`)의 '경쟁전 맵' 상태 칩(`isg-tag__img`)에 쓴다. 꾸밈 그림이라 `alt=""` 다. 트로피 구간은 `icon_trophy.webp` 를 셀렉트와 칩이 함께 쓴다.

- `tag-guide-player-1.webp`, `tag-guide-player-2.webp`, `tag-guide-club-1.webp`, `tag-guide-club-2.webp`, `tag-guide-club-3.webp` — 태그 찾는 법의 단계 그림 5장(develop 의 `public/assets/tag-guide/`). 누를 곳 주변만 잘라 낸 게임 화면이고 노란 테두리가 그려져 있다. `TagGuide` 가 쓴다.

- `edgar_sad_pin.png`, `otis_pin.png`, `leon_phew_pin.png`, `spike_facepalm_pin.png`, `crow_phew_pin.png` — 팬 키트 Pins 의 브롤러 기본 감정 핀 5장(에드거 우는 · 오티스 기본 · 레온 식은땀 · 스파이크 이마 짚는 · 크로우 식은땀). 쪽 전체 상태(`StateView` 의 쪽 모양) 그림 자리에 화면마다 하나씩 쓴다. 꾸밈 그림이라 `alt=""` 다.
- `poco_sad_pin.png`, `shelly_phew_pin.png`, `8bit_sad_pin.png`, `sandy_pin.png`, `mortis_facepalm_pin.png` — 팬 키트 Pins 의 감정 핀 5장(포코 우는 · 쉘리 식은땀 · 8비트 우는 · 샌디 기본 · 모티스 이마 짚는). 목록 · 표 자리의 상태(`StateView` 의 `isg-state__pin`)에 상태마다 하나씩 쓴다. 실패는 위의 `leon_phew_pin.png` 를 함께 쓴다. 꾸밈 그림이라 `alt=""` 다(사람 결정 2026-12-20, 시안 결정 기록 76장).

- `colt_default.webp`(460×720), `shelly_default.webp`(332×720), `spike_default.webp`(618×560) — 팬 키트의 캐릭터 전신 그림 3장. 스킨 없는 기본 모습이고 바탕이 투명하다. 홈의 양옆(`HomeHero`: 쉘리 · 스파이크)과 브롤러 목록의 머리(`PageHead`: 셋 모두)에 쓴다. 자르거나 눌러 그리거나 색을 바꾸지 않는다. 꾸밈 그림이라 `alt=""` 다(사람 결정 2026-12-23).
- `treasure_map_pin.webp`(430×440), `champie_trophy_pin.webp`(440×440) — 팬 키트 Pins 의 보물 지도 핀과 트로피를 든 핀. 이벤트 목록 · 랭킹의 머리(`PageHead`)에 쓴다. 꾸밈 그림이라 `alt=""` 다(사람 결정 2026-12-23).

역할 아이콘은 검은 한 가지 잉크로 그린 선 그림이다. 밝은 바탕에는 그대로 두고, 어두운 테마와 잉크로 채운 칸 안에서는 뒤집어 흰 그림으로 쓴다(`--mark-filter`). 색을 입히지 않는다(역할에는 색이 없다). 흰 그림인 정보 아이콘은 `isg-mark isg-mark--white` 로 밝은 테마에서 검게 뒤집는다.
- `icon_leaderboards.png` — 순위표 그림(게임 메뉴의 '순위표', 팬 키트 `icon_leaderboards`, 151×141). 플레이어 머리의 '상위 N%' 작은 줄 앞(`ProfileHero` 의 `isg-profile__sub-icon`)과 랭킹 화면 제목 앞(`PageHead` 의 `isg-pagehead__icon`, 744 이상)에 쓴다. 꾸밈 그림이라 `alt=""` 다(사람 지시 2026-12-13, 시안 결정 기록 69장).
- `icon_club_league_masters.webp` — 고정 클럽 그림(develop 의 `public/assets/icon_club_league_masters.webp`). 플레이어 머리의 클럽 링크 앞(`ProfileHero`)에 쓴다. 꾸밈 그림이라 `alt=""` 다.
