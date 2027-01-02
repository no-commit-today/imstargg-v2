import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { runSearch, type SearchView } from "@/features/search/runSearch";
import { recheckOnline } from "~/platform/queryManagers";
import { RESULT_LIMIT } from "~/queries/search";
import { resultFetchers } from "./fetchers";

interface SearchResult {
  /** 받기 전에는 없다. 다시 받는 동안에는 앞 결과다. */
  view: SearchView | undefined;
  /** 누른 다시 시도가 끝날 때까지 참이다. */
  retrying: boolean;
  /** 실패한 묶음을 다시 받는다. 받아 둔 묶음은 60초 동안 다시 묻지 않는다. */
  retry: () => void;
  /** 모두 다시 받는다. */
  refresh: () => Promise<unknown>;
}

/** 보낸 글의 검색 결과. 화면이 보일 때마다 묻고, 다듬은 글을 받는다. 비면 묻지 않는다. */
export function useSearchResult(q: string): SearchResult {
  const client = useQueryClient();
  const [view, setView] = useState<SearchView>();
  const [retrying, setRetrying] = useState(false);

  // 가장 나중에 부른 것의 답만 쓴다. 늦게 온 앞 답이 새 답을 덮지 않는다
  const turn = useRef(0);
  const search = useCallback(async () => {
    const mine = turn.current + 1;
    turn.current = mine;
    const found = await runSearch(q, resultFetchers(client), RESULT_LIMIT);
    if (mine === turn.current) setView(found);
  }, [client, q]);

  useEffect(() => {
    if (q === "") return;
    void search();
    // 화면이 가려지면 받던 것이 끊겨 실패로 올 수 있다. 다시 보일 때 새로 부르므로 버린다
    return () => {
      turn.current += 1;
    };
  }, [q, search]);

  const retry = useCallback(() => {
    setRetrying(true);
    // 연결이 없으면 조회가 멈춘 채 끝나지 않아 버튼이 풀리지 않는다
    void recheckOnline()
      .then((online) => (online ? search() : undefined))
      .finally(() => setRetrying(false));
  }, [search]);

  const refresh = useCallback(() => {
    void client.invalidateQueries();
    return search();
  }, [client, search]);

  return { view, retrying, retry, refresh };
}
