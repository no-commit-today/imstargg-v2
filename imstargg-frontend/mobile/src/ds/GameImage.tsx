import { Image, type ImageProps, type ImageStyle } from "expo-image";
import type { StyleProp } from "react-native";
import { GAME_ART } from "./gameArt";

export type GameArtPath = keyof typeof GAME_ART;

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** `/assets/` 로 시작하면 앱에 넣은 그림, 아니면 주소다. 넣지 않은 경로는 그림이 없는 것으로 본다. */
function sourceOf(src: string): ImageProps["source"] {
  if (src.startsWith("/assets/")) return GAME_ART[src as GameArtPath] ?? null;
  // 기기는 한 번 받은 주소를 다시 묻지 않는다. 운영은 같은 주소의 그림을 바꾸므로 주마다 한 번 새로 받는다
  return { uri: src, cacheKey: `${src}#${Math.floor(Date.now() / WEEK_MS)}` };
}

type Props = {
  /** 공유 코드가 돌려주는 `/assets/…` 나 CDN 주소. 없으면 그리지 않는다. */
  src: string | null | undefined;
  /** 이름이 옆 글자에 없을 때만 준다. 없으면 읽지 않는다. */
  alt?: string;
  style?: StyleProp<ImageStyle>;
  /** 칸과 비율이 다른 그림이 붙는 쪽. 없으면 가운데다. */
  position?: "left bottom";
  /** 한 가지 잉크로 그린 그림에 입히는 색. */
  tint?: string;
  onLoad?: () => void;
  onError?: () => void;
};

/**
 * 게임 그림 하나. 자르지 않고 칸 안에 비율 그대로 담는다.
 * 받지 못해도 빼지 않는다. 안드로이드는 연결이 돌아오면 화면에 있는 그림을 스스로 다시 받는다.
 */
export function GameImage({ src, alt, style, position, tint, onLoad, onError }: Props) {
  const source = src ? sourceOf(src) : null;
  if (!source) return null;
  return (
    <Image
      source={source}
      style={style}
      contentFit="contain"
      contentPosition={position}
      cachePolicy="memory-disk"
      recyclingKey={src}
      // 미리보기만의 값이다. 기기처럼 미리 받지 않으면 흐르는 줄에 들어오는 카드의 그림이 비어 있다
      loading="eager"
      tintColor={tint}
      onLoad={onLoad}
      onError={onError}
      accessible={!!alt}
      role={alt ? "img" : undefined}
      aria-label={alt}
    />
  );
}
