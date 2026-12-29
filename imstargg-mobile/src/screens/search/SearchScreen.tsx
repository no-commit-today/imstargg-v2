import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Keyboard, type ListRenderItemInfo } from "react-native";
import type { SearchView } from "@/features/search/runSearch";
import { routes } from "@/lib/routes";
import { Card } from "~/ds/Card";
import { Gutter } from "~/ds/Gutter";
import { StateView } from "~/ds/StateView";
import { ScreenList } from "~/features/screen/ScreenList";
import { announce } from "~/platform/announce";
import { addRecent, clearRecents, deleteRecent, getRecents } from "~/platform/recents";
import { useIsOnline } from "~/platform/useIsOnline";
import { useRecents } from "~/platform/useRecents";
import { OfflineState } from "./OfflineState";
import { previewGroups, recentGroup, waitingGroups, type PanelRow } from "./panelGroups";
import { refreshRecents } from "./refreshRecents";
import { ResultLine } from "./ResultLine";
import { resultLines, linkOf, type SearchLine } from "./resultLines";
import { SearchHead } from "./SearchHead";
import { PanelFace, SearchPanel } from "./SearchPanel";
import { useSearchPreview } from "./useSearchPreview";
import { useSearchResult } from "./useSearchResult";

type Props = {
  /** 주소의 검색어. 앞뒤 공백을 뺀 글이고, 없으면 "" 이다. */
  q: string;
};

/** 고른 줄이 가는 곳과 최근 검색에 더할 값. */
type RowLink = Pick<PanelRow, "href" | "recent">;

const announceCount = (count: number) => announce(`검색 결과 ${count}개`);
/** 지금 적힌 글로 미리보기가 수를 말했으면 그 글. 보내면 새 화면이 열리므로 그 화면이 알 길이 여기뿐이다. */
let toldByPreview: string | null = null;

const keyOf = ({ key }: SearchLine) => key;

/** 통합 검색. 칸이 비면 최근 검색을, 적는 동안에는 미리보기를 펴고 그 아래에 앞 결과를 둔다. 칸이 주소의 검색어 그대로면 접는다. */
export function SearchScreen({ q }: Props): ReactNode {
  const client = useQueryClient();
  const router = useRouter();
  const recents = useRecents();
  // 받은 글을 고쳐 되돌리면 한글 조합이 끊긴다. 다듬는 것은 찾을 때만이다
  const [value, setValue] = useState(q);
  const query = value.trim();
  const showsRecents = query === "";

  // 자판의 검색은 이어 눌리기 쉽고 push 는 부른 만큼 쌓인다
  const sent = useRef(false);
  // 화면은 떠나도 살아 있다. 떠날 때 되돌리면 넘어가는 동안 빈 칸이 비친다
  useLayoutEffect(() => {
    sent.current = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 다시 보이는 것을 아는 길이 효과뿐이고, 그리기 전에 되돌려야 앞 글이 비치지 않는다
    setValue(q);
  }, [q]);
  // 최근 검색을 편 채 열거나 돌아올 때 받는다. 돌아온 순간에는 칸이 아직 앞 글이라 칸이 아니라 q 를 본다
  useEffect(() => {
    if (q === "") refreshRecents(client, getRecents());
  }, [client, q]);
  const change = (text: string) => {
    setValue(text);
    const next = text.trim();
    if (next !== query) toldByPreview = null;
    if (!showsRecents && next === "") refreshRecents(client, getRecents());
  };

  const submit = (text: string) => {
    const next = text.trim();
    if (next === "" || next === q || sent.current) return;
    sent.current = true;
    Keyboard.dismiss();
    // navigate 는 이 화면의 q 만 바꿔 뒤로 가기가 최근 검색을 건너뛴다
    router.push(routes.search(next));
  };
  const pick = useCallback(
    ({ href, recent }: RowLink) => {
      if (recent) addRecent(recent);
      Keyboard.dismiss();
      router.navigate(href);
    },
    [router],
  );

  const { view, retrying, retry, refresh } = useSearchResult(q);
  const lines = useMemo(() => (view ? resultLines(view) : []), [view]);
  const told = useRef(false);
  useEffect(() => {
    const count = lines.filter(linkOf).length;
    // 0건과 실패는 보이는 글이 스스로 읽힌다. 다시 받은 것은 말하지 않고, 다른 글을 적는 동안 온 것은 돌아왔을 때 말한다
    if (count === 0 || told.current || query !== q) return;
    told.current = true;
    if (toldByPreview !== q) announceCount(count);
    toldByPreview = null;
  }, [lines, q, query]);

  // 적을 때마다 화면이 다시 그려진다. 주는 것이 그대로면 결과의 줄은 다시 그리지 않는다
  const pickLine = useCallback(
    (line: SearchLine) => {
      const link = linkOf(line);
      if (link) pick(link);
    },
    [pick],
  );
  const renderLine = useCallback(
    ({ item }: ListRenderItemInfo<SearchLine>) =>
      view ? <ResultLine line={item} view={view} retrying={item.type === "error" && retrying} onRetry={retry} onPick={pickLine} /> : null,
    [view, retrying, retry, pickLine],
  );

  let panel: ReactNode = null;
  let place: ReactNode = null;
  if (showsRecents) {
    panel = <SearchPanel groups={[recentGroup(recents)]} onPick={pick} onDelete={({ recent }) => recent && deleteRecent(recent.type, recent.key)} onClear={clearRecents} />;
  } else if (query !== q) {
    panel = <Preview query={query} onPick={pick} />;
  } else {
    place = <ResultPlace q={q} view={view} onPick={pick} />;
  }
  // 틀을 모습마다 바꾸면 칸이 다시 만들어져 초점을 잃는다
  return (
    <ScreenList
      menu={null}
      variant="search"
      head={
        <SearchHead value={value} onValueChange={change} onSubmit={submit} autoFocus={q === ""} panel={panel} guide={q !== ""}>
          {place}
        </SearchHead>
      }
      data={lines}
      keyExtractor={keyOf}
      renderItem={renderLine}
      // 목록을 편 동안에도 둔다. 넣었다 빼면 스크롤이 새로 만들어져 적던 칸의 초점이 사라진다
      onRefresh={q === "" ? undefined : refresh}
    />
  );
}

/** 결과의 줄이 없을 때 그 자리에 보이는 것. */
function ResultPlace({ q, view, onPick }: { q: string; view: SearchView | undefined; onPick: (link: RowLink) => void }) {
  const online = useIsOnline();
  if (view?.empty) return <Notice><StateView type="no-result" message={`‘${view.query}’ 검색 결과가 없어요`} /></Notice>;
  if (view) return null;
  // 연결이 없으면 검색은 실패하지 않고 멈춘다. 두면 덩어리가 끝없이 남는다
  if (!online) return <Notice><OfflineState /></Notice>;
  return <SearchPanel waiting groups={waitingGroups(q)} onPick={onPick} />;
}

const Notice = ({ children }: { children: ReactNode }) => <Gutter><Card flush>{children}</Card></Gutter>;

/** 적는 글의 미리보기. */
function Preview({ query, onPick }: { query: string; onPick: (link: RowLink) => void }) {
  const online = useIsOnline();
  const view = useSearchPreview(query);
  const groups = useMemo(() => view && previewGroups(view), [view]);

  const told = useRef<string>(undefined);
  useEffect(() => {
    // 받아 둔 답이 새것으로 바뀌거나 화면으로 돌아온 순간에도 다시 돈다. 말한 검색어를 또 말하지 않는다
    if (view?.query === told.current) return;
    told.current = view?.query;
    if (!view || !groups) return;
    announceCount(groups.flatMap(({ rows }) => rows).length);
    toldByPreview = view.query;
  }, [view, groups]);

  if (groups) return <SearchPanel groups={groups} onPick={onPick} />;
  if (!online) return <PanelFace><OfflineState /></PanelFace>;
  return <SearchPanel waiting groups={waitingGroups(query)} onPick={onPick} />;
}
