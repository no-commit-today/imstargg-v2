import { useRef, useState } from "react";
import { StyleSheet, View, type HostInstance } from "react-native";
import { Button } from "~/ds/Button";
import { SegmentedControl } from "~/ds/choices";
import { Dialog } from "~/ds/Dialog";
import { GameImage, type GameArtPath } from "~/ds/GameImage";
import { Text } from "~/ds/Text";
import { colors, radius, space } from "~/ds/tokens";

type TagType = "player" | "club";
type Step = { caption: string; src: GameArtPath; alt: string };

const TITLE = "태그 찾는 법";

const TAG_TYPES = [
  { value: "player", label: "플레이어 태그" },
  { value: "club", label: "클럽 태그" },
] as const;

const STEPS: Record<TagType, readonly Step[]> = {
  player: [
    { caption: "로비 왼쪽 위 프로필을 눌러요", src: "/assets/tag-guide-player-1.webp", alt: "브롤스타즈 로비 왼쪽 위의 프로필 버튼" },
    { caption: "프로필 사진 아래가 플레이어 태그예요", src: "/assets/tag-guide-player-2.webp", alt: "프로필 화면의 프로필 사진 아래에 있는 플레이어 태그" },
  ],
  club: [
    { caption: "로비 오른쪽 클럽을 눌러요", src: "/assets/tag-guide-club-1.webp", alt: "브롤스타즈 로비 오른쪽의 클럽 버튼" },
    { caption: "오른쪽 위 인원수를 눌러요", src: "/assets/tag-guide-club-2.webp", alt: "클럽 채팅 화면 오른쪽 위의 인원수 버튼" },
    { caption: "클럽 태그를 확인해요", src: "/assets/tag-guide-club-3.webp", alt: "클럽 정보 화면의 클럽 태그" },
  ],
};

type Props = {
  /** 열 때마다 처음 보이는 쪽. 클럽 없음 화면만 club 이다. */
  initialType?: TagType;
};

/** 태그를 게임의 어디에서 찾는지 그림으로 보이는 창을 여는 버튼. */
export function TagGuideButton({ initialType = "player" }: Props) {
  const opener = useRef<HostInstance>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button ref={opener} variant="text" icon="circle-question-mark" onPress={() => setOpen(true)}>{TITLE}</Button>
      {open ? (
        <Dialog title={TITLE} opener={opener} onClose={() => setOpen(false)}>
          <TagGuide initialType={initialType} />
        </Dialog>
      ) : null}
    </>
  );
}

function TagGuide({ initialType }: Required<Props>) {
  const [type, setType] = useState(initialType);
  return (
    <View style={styles.guide}>
      <SegmentedControl label="태그 종류" value={type} options={TAG_TYPES} onValueChange={setType} />
      {STEPS[type].map(({ caption, src, alt }, i) => (
        <View key={src} style={styles.step}>
          <View style={styles.captionLine}>
            <View aria-hidden collapsable={false} style={styles.number}>
              <Text type="badge-small" color="on-ink" fixed>{i + 1}</Text>
            </View>
            <Text type="body-compact-strong" style={styles.caption}>{caption}</Text>
          </View>
          <GameImage src={src} alt={alt} style={styles.image} />
        </View>
      ))}
    </View>
  );
}

const NUMBER_SIZE = 20;

const styles = StyleSheet.create({
  guide: { gap: space[16] },
  step: { gap: space[8] },
  captionLine: { flexDirection: "row", alignItems: "center", gap: space[8] },
  number: { alignItems: "center", justifyContent: "center", width: NUMBER_SIZE, height: NUMBER_SIZE, borderRadius: radius.pill, backgroundColor: colors.ink },
  // 길면 다음 줄로 꺾인다
  caption: { flexShrink: 1 },
  image: { width: "100%", aspectRatio: 2, borderRadius: radius[8] },
});
