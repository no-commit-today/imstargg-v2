import { createRef, useRef, useState, type ReactNode, type Ref } from "react";
import { RefreshControl, StyleSheet, View, type HostInstance, type ScrollViewInstance } from "react-native";
import Animated, { useAnimatedReaction, useSharedValue, type SharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import { Gutter } from "~/ds/Gutter";
import { moveReader } from "~/ds/moveReader";
import { Tabs } from "~/ds/Tabs";
import { colors, space } from "~/ds/tokens";
import { HEADER_HEIGHT } from "./headerState";
import { ScreenShell, type ScreenProps } from "./ScreenShell";
import { currentSection, landingY, SECTION_GAP, sectionTops } from "./sections";
import { useRefresh, useScreenScroll } from "./useScreenScroll";

interface Section<K extends string> {
  key: K;
  /** 목차의 글자. */
  label: string;
  /** 절의 내용. 받은 ref 는 제목에 준다. 목차를 누르면 읽기 초점이 그리로 간다. */
  body: (title: Ref<HostInstance>) => ReactNode;
}

interface Props<K extends string> extends Omit<ScreenProps, "renderSticky"> {
  /** 목차의 이름. 화면에는 쓰지 않고 읽어 준다. */
  label: string;
  /** 머리를 가리키는 첫 칸. 누르면 맨 위로 간다. */
  first: { key: K; label: string };
  /** 수와 차례는 화면이 서 있는 동안 바뀌지 않는다. */
  sections: readonly Section<K>[];
  /** 목차에 없는 끝의 것. */
  children?: ReactNode;
}

/** 누른 절과 그 절을 둔 자리, 그때의 끝. */
interface Landed {
  /** 0 은 머리다. */
  index: number;
  y: number;
  endY: number;
}

/** 절이 여럿인 긴 화면. 머리 아래의 목차가 위에 붙어 따라오고, 읽는 절이 켜진다. 머리 밖의 것은 여백 안에 선다. */
export function ScreenSections<K extends string>({ head, label, first, sections, onRefresh, children, ...header }: Props<K>): ReactNode {
  const scroller = useRef<ScrollViewInstance>(null);
  const { bottom } = useSafeAreaInsets();
  const { onScroll, onHeadLayout, hideHeader, scrollY, endY, headerStyle, stickyStyle } = useScreenScroll();
  const refresh = useRefresh(onRefresh);
  const [titles] = useState(() => sections.map(() => createRef<HostInstance>()));

  const heights = useRef({ head: 0, sections: sections.map(() => 0), content: 0, frame: 0 });
  const measured = () => {
    const { current } = heights;
    return { tops: sectionTops(current.head, current.sections), endY: Math.max(0, current.content - current.frame) };
  };
  const tops = useSharedValue<number[]>([]);
  /** 따라가는 절. 둔 자리를 떠나면 비운다. */
  const followed = useSharedValue<Landed | null>(null);
  // 끌기의 시작을 듣지 않는다. 읽기 도구와 미리보기는 그것을 알리지 않고 민다
  useAnimatedReaction(
    () => scrollY.get(),
    (y) => {
      const landed = followed.get();
      // 끝이 달라졌으면 내용의 길이가 바뀌어 기기나 브라우저가 스스로 옮긴 것이다. 곧 새 높이가 와서 다시 둔다
      if (landed && Math.abs(endY.get() - landed.endY) <= 1 && Math.abs(y - landed.y) > 1) followed.set(null);
    },
  );

  const goTo = (index: number) => {
    const now = measured();
    const top = now.tops[index - 1];
    // 닿지 못할 자리를 주면 기기가 끝에서 멈추고, 헤더는 그것을 올린 것으로 읽어 나온다
    const y = top === undefined ? 0 : Math.min(landingY(top), now.endY);
    if (y > HEADER_HEIGHT) hideHeader(y);
    followed.set({ index, y, endY: now.endY });
    // 미끄러지게 하면 헤더가 나와 제목을 덮고 지나가는 절마다 칸이 켜진다
    scroller.current?.scrollTo({ y, animated: false });
  };
  /** 높이가 바뀌면 자리를 다시 셈하고, 누른 절에 머물러 있으면 그 절을 따라간다. */
  const place = () => {
    const now = measured();
    tops.set(now.tops);
    endY.set(now.endY);
    const landed = followed.get();
    if (landed) goTo(landed.index);
  };

  const contents = (
    <Contents
      label={label}
      items={[first, ...sections]}
      place={{ followed, tops, scrollY, endY }}
      onPress={(index) => {
        goTo(index);
        moveReader(titles[index - 1]);
      }}
    />
  );
  return (
    <ScreenShell {...header} headerStyle={headerStyle} stickyStyle={stickyStyle} sticky={contents} onPressCurrent={() => scroller.current?.scrollTo({ y: 0, animated: true })}>
      <Animated.ScrollView
        ref={scroller}
        testID="scroll"
        onScroll={onScroll}
        onLayout={({ nativeEvent }) => {
          heights.current.frame = nativeEvent.layout.height;
          place();
        }}
        onContentSizeChange={(_, height) => {
          heights.current.content = height;
          place();
        }}
        refreshControl={onRefresh ? <RefreshControl {...refresh} progressViewOffset={HEADER_HEIGHT} /> : undefined}
        contentContainerStyle={{ paddingTop: HEADER_HEIGHT, paddingBottom: space[32] + bottom }}
      >
        <View
          testID="screen-head"
          collapsable={false}
          onLayout={(event) => {
            onHeadLayout(event);
            heights.current.head = event.nativeEvent.layout.height;
            place();
          }}
        >
          {head}
        </View>
        {contents}
        <Gutter style={styles.sections}>
          {sections.map(({ key, body }, i) => (
            <View
              key={key}
              testID={`section-${key}`}
              collapsable={false}
              onLayout={({ nativeEvent }) => {
                heights.current.sections[i] = nativeEvent.layout.height;
                place();
              }}
            >
              {body(titles[i]!)}
            </View>
          ))}
          {children}
        </Gutter>
      </Animated.ScrollView>
    </ScreenShell>
  );
}

interface ContentsProps<K extends string> {
  label: string;
  items: readonly { key: K; label: string }[];
  place: { followed: SharedValue<Landed | null>; tops: SharedValue<number[]>; scrollY: SharedValue<number>; endY: SharedValue<number> };
  /** 0 은 머리다. */
  onPress: (index: number) => void;
}

/** 목차 한 벌. 켜진 칸을 스스로 알아, 읽는 절이 바뀌어도 절은 다시 그리지 않는다. */
function Contents<K extends string>({ label, items, place: { followed, tops, scrollY, endY }, onPress }: ContentsProps<K>) {
  const [current, setCurrent] = useState(0);
  useAnimatedReaction(
    // 따라가는 동안에는 누른 칸을 켜 둔다. 새 높이가 온 뒤 그 자리로 밀 때까지 다른 칸이 잠깐 켜지지 않는다
    () => followed.get()?.index ?? currentSection(tops.get(), scrollY.get(), endY.get()),
    (now, before) => {
      if (now !== before) scheduleOnRN(setCurrent, now);
    },
  );
  return (
    <View style={styles.contents}>
      <Gutter>
        <Tabs label={label} items={items} current={items[current]!.key} onPress={(key) => onPress(items.findIndex((item) => item.key === key))} />
      </Gutter>
    </View>
  );
}

const styles = StyleSheet.create({
  // 붙은 목차 뒤로 내용이 비치지 않는다
  contents: { backgroundColor: colors.canvas },
  sections: { gap: SECTION_GAP, paddingTop: SECTION_GAP },
});
