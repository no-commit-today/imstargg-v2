import { useLocalSearchParams } from "expo-router";
import { SearchScreen } from "~/screens/search/SearchScreen";

export default function SearchRoute() {
  const params = useLocalSearchParams<{ q?: string | string[] }>();
  const q = [params.q].flat()[0]?.trim() ?? "";
  // 같은 화면에서 검색어만 바뀌어도 앞 검색의 글이 남지 않게 새로 만든다
  return <SearchScreen key={q} q={q} />;
}
