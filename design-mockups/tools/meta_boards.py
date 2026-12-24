"""브롤러 목록 보드 두 장(MetaDesktop·MetaMobile)을 만든다.

usage: python3 -I design-mockups/tools/meta_boards.py
두 보드는 디자인 시스템 DataTable 의 같은 표 마크업을 쓴다(V22: 행 링크 + 펼침 단추).
표 마크업은 이 파일 한 곳에서 만들어 두 보드가 어긋나지 않게 한다. 열 폭은 디자인 시스템의 고정 폭 표(isg-table--fixed)가 맡는다.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # -I 는 스크립트 폴더를 경로에 넣지 않는다
import parts  # noqa: E402
import state_pins  # noqa: E402
import tips  # noqa: E402

PROJECT = Path(__file__).resolve().parent.parent / "project"


def icon(paths, cls="isg-icon"):
    return ('<svg class="%s" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" '
            'stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" '
            'aria-hidden="true">%s</svg>') % (cls, paths)


CHEVRON_DOWN = '<path d="m6 9 6 6 6-6"></path>'
CHEVRONS_UP_DOWN = '<path d="m7 15 5 5 5-5"></path><path d="m7 9 5-5 5 5"></path>'
SEARCH = '<path d="m21 21-4.34-4.34"></path><circle cx="11" cy="11" r="8"></circle>'
# lucide circle-dashed. 상대 칸 '데이터 부족' 표시(결정 기록 12장, 사람 선택 2026-12-06)
CIRCLE_DASHED = ('<path d="M10.1 2.182a10 10 0 0 1 3.8 0"></path><path d="M13.9 21.818a10 10 0 0 1-3.8 0"></path>'
                 '<path d="M17.609 3.721a10 10 0 0 1 2.69 2.7"></path><path d="M2.182 13.9a10 10 0 0 1 0-3.8"></path>'
                 '<path d="M20.279 17.609a10 10 0 0 1-2.7 2.69"></path><path d="M21.818 10.1a10 10 0 0 1 0 3.8"></path>'
                 '<path d="M3.721 6.391a10 10 0 0 1 2.7-2.69"></path><path d="M6.391 20.279a10 10 0 0 1-2.69-2.7"></path>')
X = '<path d="M18 6 6 18"></path><path d="m6 6 12 12"></path>'


def sort_button(label):
    return ('<button class="isg-table__sort" type="button">%s%s%s</button>'
            % (label, icon(CHEVRONS_UP_DOWN, "isg-icon isg-icon--sm isg-table__sort-idle"),
               icon(CHEVRON_DOWN, "isg-icon isg-icon--sm isg-table__sort-on")))


def select(sr, value, pic=None):
    img = '<img class="isg-select__img" src="%s" alt="">' % pic if pic else ''
    return ('<button class="isg-select" type="button" aria-haspopup="listbox" aria-expanded="false">'
            '<span class="isg-sr">%s </span>%s<span class="isg-select__value">%s</span>%s</button>' % (sr, img, value, icon(CHEVRON_DOWN)))


def pins(href, indent, names):
    # 데스크탑 상대 열은 핀만 둔다(사람 결정 2026-12-03). 이름은 링크 이름(aria-label)과 툴팁(title)으로만 둔다.
    # 모바일 펼친 행은 핀 + 이름이다(누를 대상 44px, 포인터 툴팁이 없다).
    pad = " " * indent
    # 핀 그림은 CDN 에서 받은 파일(img/brawler/pin)이다. CDN 에 없는 핀(스튜)은 디자인 시스템 규칙대로 원 테두리 안 첫 글자다.
    face = ('<sc-if value="{{c.hasPin}}" hint-placeholder-val="{{true}}"><span class="isg-avatar isg-avatar--24 isg-avatar--pin">'
            '<img class="isg-avatar__img" src="{{c.pin}}" alt=""></span></sc-if>'
            '<sc-if value="{{c.noPin}}" hint-placeholder-val="{{false}}"><span class="isg-avatar isg-avatar--24 isg-avatar--pin">'
            '<span class="isg-avatar__initial" aria-hidden="true">{{c.initial}}</span></span></sc-if>')
    if names:
        link = '<a class="isg-table__pin" href="%s">%s{{c.name}}</a>' % (href, face)
    else:
        link = '<a class="isg-table__pin" href="%s" aria-label="{{c.name}}" title="{{c.name}}">%s</a>' % (href, face)
    return (pad + '<sc-if value="{{r.hasCounters}}" hint-placeholder-val="{{true}}">\n'
            + pad + '  <span class="isg-table__pins%s"><sc-for list="{{r.counters}}" as="c" hint-placeholder-count="3">' % ("" if names else " isg-table__pins--bare")
            + link + '</sc-for></span>\n'
            + pad + '</sc-if>\n'
            + pad + '<sc-if value="{{r.noCounters}}" hint-placeholder-val="{{false}}">\n'
            + pad + ('  <span class="isg-table__empty">데이터가 부족해요</span>\n' if names else
                     # 결정 기록 12장(사람 제안·선택), 디자인 시스템 DataTable 반영: 데스크탑은 문구 대신 점선 원 아이콘, 마우스를 올리면 문구(title)
                     '  <span class="isg-table__empty isg-table__hint" role="img" aria-label="데이터가 부족해요" title="데이터가 부족해요">'
                     + icon(CIRCLE_DASHED) + '</span>\n')
            + pad + '</sc-if>\n')


# 이름 칸의 역할: 744 이상은 그림 + 이름, 미만은 그림만 보인다(마크업은 같다)
ROLE = ('<span class="isg-table__rolename" title="{{r.role}}"><img class="isg-mark isg-table__role" src="{{r.roleIcon}}" alt="">'
        '<span class="isg-table__role-name">{{r.role}}</span></span>')


def table(shape, label, href):
    return f'''    <sc-if value="{{{{showTable}}}}" hint-placeholder-val="{{{{true}}}}">
    <div class="isg-table-wrap">
      <table class="isg-table isg-table--fixed" data-shape="{shape}" aria-label="{label}" aria-busy="{{{{busy}}}}">
        <thead>
          <tr>
            <th class="isg-col-rank isg-col-desktop" scope="col">순위</th>
            <th class="isg-col-name" scope="col">브롤러</th>
            <th class="isg-col-tier" scope="col" aria-sort="descending">{sort_button("티어")}</th>
            <th class="isg-col-num isg-num" scope="col">{sort_button("승률")}</th>
            <th class="isg-col-num isg-num" scope="col">{tips.sort(sort_button("픽률"), "픽률", tips.PICK)}</th>
            <th class="isg-col-wide isg-col-ban isg-num l-ban" scope="col">{tips.sort(sort_button("밴률"), "밴률", tips.BAN)}</th>
            <th class="isg-col-wide isg-col-star isg-num" scope="col">{tips.sort(sort_button("스타플레이어"), "스타플레이어", tips.STAR)}</th>
            <th class="isg-col-wide isg-num" scope="col">{sort_button("전투")}</th>
            <th class="isg-col-toggle" scope="col"><span class="isg-sr">더 보기</span></th>
          </tr>
        </thead>
        <tbody>
          <sc-for list="{{{{rows}}}}" as="r" hint-placeholder-count="14">
            <tr class="isg-table__row">
              <td class="isg-table__rank isg-col-desktop">{{{{r.rank}}}}</td>
              <td>
                <div class="isg-table__who"><span class="isg-avatar" data-rarity="{{{{r.rarity}}}}"><span class="isg-avatar__initial" aria-hidden="true">{{{{r.initial}}}}</span><img class="isg-avatar__img" src="{{{{r.portrait}}}}" alt=""></span><div class="isg-table__name"><span class="isg-table__title">{{{{r.name}}}}</span><span class="isg-table__sub">{ROLE}</span></div></div>
                <a class="isg-table__link" href="{href}" aria-label="{{{{r.name}}}}"></a>
              </td>
              <td><span class="isg-tier {{{{r.tierClass}}}}" role="img" aria-label="{{{{r.tierLabel}}}}">{{{{r.tier}}}}</span></td>
              <td class="isg-num"><span class="isg-table__strong">{{{{r.win}}}}</span></td>
              <td class="isg-num">{{{{r.pick}}}}</td>
              <td class="isg-col-wide isg-num l-ban">{{{{r.ban}}}}</td>
              <td class="isg-col-wide isg-num">{{{{r.star}}}}</td>
              <td class="isg-col-wide isg-num">{{{{r.games}}}}</td>
              <td class="isg-col-toggle"><button class="isg-table__toggle" type="button" aria-label="{{{{r.name}}}} 더 보기" aria-expanded="{{{{r.expanded}}}}" aria-controls="{{{{r.detailId}}}}">{icon(CHEVRON_DOWN)}</button></td>
            </tr>
            <tr class="isg-table__detail" id="{{{{r.detailId}}}}" hidden="{{{{r.collapsed}}}}">
              <td colspan="5">
                <dl class="isg-table__dl">
                  <div class="l-ban"><dt class="l-help">{tips.word("밴률", tips.BAN, "start")}</dt><dd>{{{{r.ban}}}}</dd></div>
                  <div><dt>전투</dt><dd>{{{{r.games}}}}</dd></div>
                  <div class="isg-table__dl-full"><dt>상대하기 어려운 브롤러</dt><dd>
{pins(href, 20, True)}                  </dd></div>
                </dl>
              </td>
            </tr>
          </sc-for>
        </tbody>
      </table>
    </div>
    </sc-if>
    <sc-if value="{{{{noMatch}}}}" hint-placeholder-val="{{{{false}}}}">
    <div class="isg-card"><div class="isg-state" data-type="no-result">
      {state_pins.pin("no-result")}
      <p class="isg-state__msg" role="status">‘가나다’와 일치하는 브롤러가 없어요</p>
      <button class="isg-btn isg-btn--secondary" type="button">검색어 지우기</button>
    </div></div>
    </sc-if>
    <sc-if value="{{{{noResult}}}}" hint-placeholder-val="{{{{false}}}}">
    <div class="isg-card"><div class="isg-state" data-type="no-result">
      {state_pins.pin("no-result")}
      <p class="isg-state__msg" role="status">해당 조건에 통계 데이터가 없어요</p>
      <button class="isg-btn isg-btn--secondary" type="button">초기화</button>
    </div></div>
    </sc-if>
    <sc-if value="{{{{noData}}}}" hint-placeholder-val="{{{{false}}}}">
    <div class="isg-card"><div class="isg-state" data-type="preparing">
      {state_pins.pin("preparing")}
      <p class="isg-state__msg" role="status">통계를 준비하고 있어요</p>
    </div></div>
    </sc-if>
'''


SCRIPT = '''<script type="text/x-dc" data-dc-script data-props='{"theme":{"editor":"enum","options":["light","dark"],"default":"light"},"state":{"editor":"enum","options":["normal","no-match","no-result","no-data","busy"],"default":"normal"},"range":{"editor":"enum","options":["trophy","ranked"],"default":"trophy"},"$preview":{"width":%(w)d,"height":%(h)d}}'>
class Component extends DCLogic {
  renderVals() {
    // 예시 데이터: 와이어프레임 Meta 보드와 같다. %(note)s
    // state: normal(표) · no-match(이름 칸 '가나다' 로 0건, 이름 거르기 문구 + 검색어 지우기) · no-result(이름 칸이 빈 채 필터로 0건, 해당 조건 문구 + 초기화)
    //        · no-data(통계 준비 중) · busy(필터를 바꾸는 중, 표 aria-busy). 이름 칸에 글자가 있으면 원인은 이름이다(디자인 시스템 StateView, 2026-12-07 점검 F13)
    const state = this.props.state ?? 'normal';
    // range: trophy 트로피 1,000+(기본, 밴률 열 · 줄 없음) · ranked 마스터+(밴률 열 · 펼친 줄 첫 항목, 결정 기록 70장).
    // 밴률은 와이어프레임 SPEC 6장의 예시 값이다(승률 · 픽률과 같은 구간의 실제 값이 아니다).
    const range = this.props.range ?? 'trophy';
    // 이름·희귀도·역할·번호는 서비스 값이다(imstargg.com/brawlers, 2026-12-05). 그림은 CDN 에서 받은 파일이다.
    const ids = { '쉘리': '16000000', '콜트': '16000001', '불': '16000002', '브록': '16000003', '스파이크': '16000005', '엘 프리모': '16000010',
      '모티스': '16000011', '크로우': '16000012', '파이퍼': '16000015', '팸': '16000016', '대릴': '16000018', '프랭크': '16000020', '틱': '16000022',
      '레온': '16000023', '비비': '16000026', '엠즈': '16000030', '게일': '16000035', '바이런': '16000042', '에드거': '16000043', '스튜': '16000045', '맨디': '16000065' };
    const noPinOnCdn = { '16000045': true };
    // 그림은 캔버스 자산(/_blob/…)이다. 캔버스는 상대 경로 그림을 내주지 않는다. 번호 → 주소는 tools/asset_map.json.
    const blobs = {"portrait":{"16000000":"/_blob/cb1124665329603a3ec7a1abd94cf205","16000001":"/_blob/bd847ea44a5c4430ff2b78735eba6866","16000003":"/_blob/c982c1a20988d3cb99c2713c0fe832fd","16000011":"/_blob/ead41d5954889a2f7e9b39539e8b8c22","16000015":"/_blob/1767f43794f0ecb3cce294f7e3957e9b","16000016":"/_blob/f096072bbd17b68c5823fc955c31839f","16000020":"/_blob/6a7a2599273bd5a3c83613127f2a7cbf","16000022":"/_blob/914de757d18d02ab9dc009c6f8bd8247","16000026":"/_blob/c1f029f81fee03fb5d9264daad07ae7a","16000030":"/_blob/fe0b3c484d18eb9005bb156fb66a79cd","16000035":"/_blob/6cc05a9c2f736d79a24ce192e3b65270","16000042":"/_blob/6ad62a8b88b3139af9cf27f8625cb0bc","16000045":"/_blob/5161018afff98dbec80a4e7f68fb0e3d","16000065":"/_blob/8e062bb5976743bf0f5753fa3da8394f"},"pin":{"16000000":"/_blob/8583b8386dfbb3c008455f7645b4e004","16000001":"/_blob/b97d84e4891f3af85fffb91599c0356b","16000002":"/_blob/49afc3b2f34d2d17ec35a59109430771","16000003":"/_blob/e2de248e713df90029a78a54a45a40c7","16000005":"/_blob/e29147c17ac1270055d874bb74c32344","16000010":"/_blob/500552ceca565c580db3ac5b9c79328f","16000011":"/_blob/302e1b0ce21e88eebe3ebe9f1319c735","16000012":"/_blob/fa3ce24368dde52ae02395744fbcb170","16000015":"/_blob/621e101141ab2516fa8f89109b87dd19","16000018":"/_blob/476b4be7edc1b0a77a185452966d8af5","16000020":"/_blob/7c8ccc897b95d8e9e6d2bce321dd719a","16000022":"/_blob/c4a96f83d2a50f825599675a161d9344","16000023":"/_blob/c651fc34ded31a49b4ea58feed3fdb58","16000035":"/_blob/3735c2559953f2de178bcf68272eec32","16000043":"/_blob/964aebb16399be47dd0ae1a289dac659","16000065":"/_blob/74c760400fd15b35cb80b0ff456452c2"}};
    // 역할 아이콘은 프런트 에셋 icon_class_*.svg(검은 한 가지 잉크, 디자인 시스템 isg-mark 로 테마에 맞춰 뒤집음)를 캔버스 자산으로 올린 것이다.
    const roleIcons = {"탱커": "/_blob/2aec2dcc7176e7c6055c1f1cb41385b0", "대미지 딜러": "/_blob/3210454e87b2bd2ffdacbfbcbf276ea0", "어쌔신": "/_blob/45156f047b25e92e3ea6776cd20e665e", "저격수": "/_blob/7a368df33373dd95fd05a59ec3a300bd", "투척수": "/_blob/add3a66c0caac15d45ad314cf98b7445", "컨트롤러": "/_blob/485f8b7c5b6bdb31b892e1a6e7c67ea2", "서포터": "/_blob/c3773601747091cb3e2b81221308a286"};
    const pin = (name) => ({ name: name, initial: name.slice(0, 1), pin: blobs.pin[ids[name]],
      hasPin: !noPinOnCdn[ids[name]], noPin: !!noPinOnCdn[ids[name]] });
    const row = (rank, name, role, rarity, tier, win, pick, games, counters, ban, star) => ({
      rank: rank, name: name, initial: name.slice(0, 1), role: role, roleIcon: roleIcons[role], rarity: rarity, portrait: blobs.portrait[ids[name]],
      tier: tier, tierClass: 'isg-tier--' + tier.toLowerCase(), tierLabel: '티어 ' + tier,
      win: win, pick: pick, ban: ban, star: star, games: games, counters: counters.map(pin), hasCounters: counters.length > 0, noCounters: counters.length === 0,
      detailId: '%(prefix)s-' + rank, expanded: %(expanded)s, collapsed: %(collapsed)s
    });
    return {
      theme: this.props.theme ?? 'light',
      range: range,
      rangeLabel: range === 'ranked' ? '마스터+' : '트로피 1,000+',
      rangeIcon: (this.props.range ?? 'trophy') === 'ranked' ? '/_blob/2447d5d9ec258c9bfe1b3a101058aeb7' : '/_blob/f50c798cd61b03670820b1e49add0b3c',
      showTable: state === 'normal' || state === 'busy',
      busy: state === 'busy' ? 'true' : 'false',
      noMatch: state === 'no-match',
      noResult: state === 'no-result',
      noData: state === 'no-data',
      showMeta: state !== 'no-data',
      nameValue: state === 'no-match' ? '가나다' : '',
      rows: [
        row(1, '콜트', '대미지 딜러', 'rare', 'S', '55.8%%', '9.4%%', '120,640', ['불', '대릴', '엘 프리모'], '4.1%%', '18.2%%'),
        row(2, '팸', '서포터', 'epic', 'S', '55.4%%', '7.9%%', '101,452', ['콜트', '브록', '파이퍼'], '2.3%%', '14.6%%'),
        row(3, '프랭크', '탱커', 'epic', 'S', '55.1%%', '6.2%%', '79,624', ['쉘리', '불', '스파이크'], '6.8%%', '17.9%%'),
        row(4, '게일', '컨트롤러', 'epic', 'S', '54.9%%', '5.8%%', '74,489', ['모티스', '에드거', '크로우'], '3.5%%', '12.4%%'),
        row(5, '파이퍼', '저격수', 'epic', 'A', '54.6%%', '8.1%%', '104,028', ['모티스', '레온', '에드거'], '12.4%%', '23.7%%'),
        row(6, '바이런', '서포터', 'mythic', 'A', '54.2%%', '5.1%%', '65,499', ['크로우', '파이퍼', '맨디'], '9.7%%', '10.8%%'),
        row(7, '엠즈', '컨트롤러', 'epic', 'A', '54.0%%', '4.6%%', '59,078', ['모티스', '불', '대릴'], '1.9%%', '19.5%%'),
        row(8, '스튜', '어쌔신', 'epic', 'A', '53.8%%', '4.2%%', '53,940', ['쉘리', '불', '게일'], '2.6%%', '21.3%%'),
        row(9, '브록', '저격수', 'rare', 'A', '53.1%%', '6.6%%', '84,756', ['에드거', '모티스', '레온'], '1.2%%', '25.1%%'),
        row(10, '맨디', '저격수', 'epic', 'B', '52.4%%', '3.9%%', '50,087', ['모티스', '크로우', '스튜'], '3.0%%', '20.6%%'),
        row(11, '쉘리', '대미지 딜러', 'starting', 'B', '51.9%%', '7.2%%', '92,466', ['콜트', '파이퍼', '브록'], '0.8%%', '24.4%%'),
        row(12, '틱', '투척수', 'super-rare', 'B', '51.2%%', '3.3%%', '42,375', [], '0.6%%', '28.9%%'),
        row(13, '모티스', '어쌔신', 'mythic', 'C', '49.6%%', '6.9%%', '88,617', ['쉘리', '불', '프랭크'], '7.5%%', '32.6%%'),
        row(14, '비비', '탱커', 'epic', 'D', '47.8%%', '2.4%%', '30,814', ['콜트', '파이퍼', '틱'], '0.4%%', '16.3%%')
      ]
    };
  }
}
</script>'''

HEAD = '''<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<title>%s</title>
<script src="./support.js"></script>
<link rel="stylesheet" href="ds/imstargg/tokens.css">
<link rel="stylesheet" href="ds/imstargg/components/bundle.css">
<link rel="stylesheet" href="layout.css">
</head>
<body>
<x-dc>
<helmet>
<style>
body{margin:0}
/* 조절 '구간'(밴률 결정 기록 70장): 밴률은 경쟁전 구간에만 값이 있다. 트로피 구간(기본)이면 열 · 펼친 줄 · 칸을 두지 않는다('–' 없음) */
.l-page:not([data-range="ranked"]) .l-ban, .l-page:not([data-range="ranked"]) .isg-table .l-ban { display: none; }
</style>
</helmet>
'''

TAIL = '''</x-dc>
%s
</body>
</html>
'''

META = ('<sc-if value="{{showMeta}}" hint-placeholder-val="{{true}}"><p class="isg-pagehead__meta">1,284,302전투 · 최근 업데이트: 2시간 전</p></sc-if>')

# 지난 패치(11월 3일)보다 오른 · 내린 브롤러(결정 기록 78장). 지금 승률은 표의 값이고 앞 패치 값은 와이어프레임 예시다
UP = [("콜트", 53.0, 55.8), ("프랭크", 52.8, 55.1), ("바이런", 52.5, 54.2), ("쉘리", 50.7, 51.9)]
DOWN = [("비비", 50.9, 47.8), ("모티스", 52.1, 49.6), ("맨디", 54.2, 52.4), ("파이퍼", 55.7, 54.6)]
SIDE_FACE = {"콜트": ("16000001", "rare"), "프랭크": ("16000020", "epic"), "바이런": ("16000042", "mythic"), "쉘리": ("16000000", "starting"),
             "비비": ("16000026", "epic"), "모티스": ("16000011", "mythic"), "맨디": ("16000065", "epic"), "파이퍼": ("16000015", "epic")}


def side_card(title, card_id, items):
    rows = []
    for name, before, after in items:
        bid, rarity = SIDE_FACE[name]
        face = ('<span class="isg-avatar" data-rarity="%s"><span class="isg-avatar__initial" aria-hidden="true">%s</span><img class="isg-avatar__img" src="%s" alt=""></span>'
                % (rarity, name[0], parts.ASSETS["portrait"][bid]))
        rows.append(parts.change_row(face, name, before, after, after - before, "BrawlerDesktop.dc.html"))
    return parts.side_card(title, rows, plain=True, card_id=card_id)


SIDE = side_card("지난 패치보다 오른 브롤러", "side-up", UP) + side_card("지난 패치보다 내린 브롤러", "side-down", DOWN)


def desktop():
    body = f'''<div class="l-page" data-theme="{{{{theme}}}}" data-range="{{{{range}}}}">
  <dc-import name="HeaderDesktop" current="brawlers" hint-size="100%,64px"></dc-import>
  <main class="l-grow">
  {parts.page_head("desktop", "brawlers", META)}
  <div class="l-main-desktop" style="padding-top: var(--space-20); padding-bottom: var(--space-48)">
    <div class="isg-cols"><div class="isg-cols__main">
    <div class="isg-filters">
      <div class="isg-filterbar" data-shape="desktop" role="group" aria-label="거르기">
      {select("티어 구간", "{{rangeLabel}}", "{{rangeIcon}}")}
      {select("역할", "전체 역할")}
      {select("패치", "11월 11일 패치")}
      </div>
      <label class="isg-search">
        {icon(SEARCH)}
        <input class="isg-search__input" type="search" placeholder="브롤러 이름" aria-label="브롤러 이름 검색" value="{{{{nameValue}}}}">
        <button class="isg-search__clear isg-btn isg-btn--icon" type="button" aria-label="지우기">{icon(X)}</button>
      </label>
    </div>
{table("desktop", "브롤러 티어 표", "BrawlerDesktop.dc.html")}    </div>
    <sc-if value="{{{{showMeta}}}}" hint-placeholder-val="{{{{true}}}}"><aside class="isg-cols__side" aria-label="지난 패치와 비교">{SIDE}</aside></sc-if></div>
  </div>
  </main>
  <dc-import name="FooterDesktop" hint-size="100%,140px"></dc-import>
</div>
'''
    script = SCRIPT % {"w": 1440, "h": 1320, "note": "데스크탑은 펼침 행을 쓰지 않는다.",
                       "prefix": "detail-d", "expanded": "'false'", "collapsed": "true"}
    return HEAD % "브롤러 — 데스크탑" + body + TAIL % script


def mobile():
    body = f'''<div class="l-page" data-theme="{{{{theme}}}}" data-range="{{{{range}}}}">
  <dc-import name="TopBarMobile" current="brawlers" hint-size="100%,48px"></dc-import>
  <main class="l-grow">
  {parts.page_head("mobile", "brawlers", META)}
  <div class="l-main-mobile l-stack-12" style="padding-top: var(--space-16); padding-bottom: var(--space-32)">
    <div class="isg-filters">
      <div class="isg-filterbar" data-shape="mobile" data-fade="end" role="group" aria-label="거르기">
      {select("티어 구간", "{{rangeLabel}}", "{{rangeIcon}}")}
      {select("역할", "전체 역할")}
      {select("패치", "11월 11일 패치")}
      </div>
      <label class="isg-search">
        {icon(SEARCH)}
        <input class="isg-search__input" type="search" placeholder="브롤러 이름" aria-label="브롤러 이름 검색" value="{{{{nameValue}}}}">
        <button class="isg-search__clear isg-btn isg-btn--icon" type="button" aria-label="지우기">{icon(X)}</button>
      </label>
    </div>
    <sc-if value="{{{{showMeta}}}}" hint-placeholder-val="{{{{true}}}}">
    <p class="caption l-reset" style="align-self: flex-end; color: var(--ink-2)">1,284,302전투 · 최근 업데이트: 2시간 전</p>
    </sc-if>
{table("mobile", "브롤러 티어 목록", "BrawlerMobile.dc.html")}  </div>
  </main>
  <dc-import name="FooterMobile" hint-size="100%,260px"></dc-import>
</div>
'''
    script = SCRIPT % {"w": 390, "h": 1340, "note": "첫 행(콜트)만 펼친 상태로 그린다.",
                       "prefix": "detail-m", "expanded": "rank === 1 ? 'true' : 'false'",
                       "collapsed": "rank !== 1"}
    return HEAD % "브롤러 — 모바일" + body + TAIL % script


if __name__ == "__main__":
    (PROJECT / "MetaDesktop.dc.html").write_text(desktop(), encoding="utf-8")
    (PROJECT / "MetaMobile.dc.html").write_text(mobile(), encoding="utf-8")
    print("MetaDesktop.dc.html, MetaMobile.dc.html")
