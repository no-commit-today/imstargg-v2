import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Keyboard } from "react-native";
import { routes } from "@/lib/routes";
import { ScreenList } from "~/features/screen/ScreenList";
import { addRecent, clearRecents, deleteRecent, getRecents } from "~/platform/recents";
import { useRecents } from "~/platform/useRecents";
import { recentGroup, type PanelRow } from "./panelGroups";
import { refreshRecents } from "./refreshRecents";
import { SearchHead } from "./SearchHead";
import { SearchPanel } from "./SearchPanel";

type Props = {
  /** 주소의 검색어. 앞뒤 공백을 뺀 글이고, 없으면 "" 이다. */
  q: string;
};

/** 통합 검색. 칸이 비면 최근 검색을 편다. */
export function SearchScreen({ q }: Props): ReactNode {
  const client = useQueryClient();
  const router = useRouter();
  const recents = useRecents();
  // 받은 글을 고쳐 되돌리면 한글 조합이 끊긴다. 다듬는 것은 찾을 때만이다
  const [value, setValue] = useState(q);
  const showsRecents = value.trim() === "";

  // 자판의 검색은 이어 눌리기 쉽고 push 는 부른 만큼 쌓인다
  const sent = useRef(false);
  // 화면은 떠나도 살아 있다. 떠날 때 되돌리면 넘어가는 동안 빈 칸이 비친다
  useLayoutEffect(() => {
    sent.current = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 다시 보이는 것을 아는 길이 효과뿐이고, 그리기 전에 되돌려야 앞 글이 비치지 않는다
    setValue(q);
  }, [q]);
  // 화면으로 돌아올 때도 다시 돈다
  useEffect(() => {
    if (showsRecents) refreshRecents(client, getRecents());
  }, [client, showsRecents]);

  const submit = (text: string) => {
    const next = text.trim();
    if (next === "" || next === q || sent.current) return;
    sent.current = true;
    Keyboard.dismiss();
    // navigate 는 이 화면의 q 만 바꿔 뒤로 가기가 최근 검색을 건너뛴다
    router.push(routes.search(next));
  };
  const pick = ({ href, recent }: PanelRow) => {
    if (recent) addRecent(recent);
    Keyboard.dismiss();
    router.navigate(href);
  };

  const panel = showsRecents ? (
    <SearchPanel groups={[recentGroup(recents)]} onPick={pick} onDelete={({ recent }) => recent && deleteRecent(recent.type, recent.key)} onClear={clearRecents} />
  ) : null;
  // 틀을 모습마다 바꾸면 칸이 다시 만들어져 초점을 잃는다
  return (
    <ScreenList
      menu={null}
      variant="search"
      head={<SearchHead value={value} onValueChange={setValue} onSubmit={submit} autoFocus={q === ""} panel={panel} guide={q !== ""} />}
      data={[]}
      keyExtractor={String}
      renderItem={() => null}
    />
  );
}
