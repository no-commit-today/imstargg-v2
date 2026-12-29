import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Gutter } from "~/ds/Gutter";
import { SearchField } from "~/ds/SearchField";
import { sizes, space } from "~/ds/tokens";
import { TagGuideButton } from "~/features/tag-guide/TagGuideButton";

type Props = {
  value: string;
  onValueChange: (value: string) => void;
  onSubmit: (text: string) => void;
  autoFocus: boolean;
  /** 칸 아래에 펴는 목록. 접혀 있으면 null 이다. */
  panel: ReactNode;
  /** 태그 찾는 법을 보인다. */
  guide: boolean;
  /** 결과의 줄 대신 그 자리에 두는 것(기다림 · 0건 · 연결 없음). 화면 폭을 다 쓴다. */
  children?: ReactNode;
};

/** 검색 화면의 머리: 칸, 그 아래에 펴는 목록, 태그 찾는 법, 결과가 올 자리. */
export function SearchHead({ value, onValueChange, onSubmit, autoFocus, panel, guide, children }: Props): ReactNode {
  return (
    <>
      <Gutter style={styles.field}>
        <SearchField label="통합 검색" placeholder="#태그 또는 이름" value={value} onValueChange={onValueChange} onSubmit={onSubmit} autoFocus={autoFocus} />
      </Gutter>
      {panel ? <View style={styles.panel}>{panel}</View> : null}
      {guide ? <Gutter style={styles.guide}><TagGuideButton /></Gutter> : null}
      {children}
    </>
  );
}

const styles = StyleSheet.create({
  field: { paddingTop: space[12] },
  panel: { marginTop: space[12] },
  // 버튼의 안쪽 여백만큼 내밀어 글자 끝을 내용 끝에 맞춘다
  guide: { alignItems: "flex-end", paddingTop: space[4], paddingRight: sizes["gutter-mobile"] - space[12], paddingBottom: space[12] },
});
