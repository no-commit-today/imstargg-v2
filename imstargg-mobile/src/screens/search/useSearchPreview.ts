import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { runSearch, type SearchView } from "@/features/search/runSearch";
import { PREVIEW_LIMIT } from "~/queries/search";
import { previewFetchers } from "./fetchers";

const PAUSE_MS = 200;

/** 적는 글의 검색 결과. 글이 200ms 멈춘 뒤에 묻고, 기다리는 동안은 없다. 다듬은 글을 주고, 비면 묻지 않는다. */
export function useSearchPreview(query: string): SearchView | undefined {
  const client = useQueryClient();
  const [view, setView] = useState<SearchView>();

  useEffect(() => {
    if (query === "") return;
    let current = true;
    const timer = setTimeout(async () => {
      const found = await runSearch(query, previewFetchers(client), PREVIEW_LIMIT);
      if (current) setView(found);
    }, PAUSE_MS);
    // 글이 바뀌거나 화면이 가려지면 늦게 온 답도 버린다
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [client, query]);

  // 새 답이 올 때까지 앞 글의 결과가 남아 있다
  return view?.query === query ? view : undefined;
}
