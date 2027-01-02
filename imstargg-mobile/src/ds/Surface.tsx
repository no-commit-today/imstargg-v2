import { createContext, use, type ReactNode } from "react";
import { colors, surfaceColors } from "./tokens";

export type ColorName = keyof typeof colors;
export type SurfaceName = "canvas" | "card" | "float" | "profile" | "header";
/** control-bg 는 놓인 면을 알아야 정해지므로 colors 에는 없다. */
type Palette = Readonly<Record<ColorName | "control-bg", string>>;

const PALETTES: Readonly<Record<SurfaceName, Palette>> = {
  canvas: { ...colors, ...surfaceColors.canvas },
  card: { ...colors, ...surfaceColors.card },
  float: { ...colors, ...surfaceColors.float },
  profile: { ...colors, ...surfaceColors.profile },
  header: { ...colors, ...surfaceColors.header },
};

const PaletteContext = createContext(PALETTES.canvas);

/** 이 안의 부품이 놓인 면을 알린다. 자리는 차지하지 않는다. */
export function Surface({ name, children }: { name: SurfaceName; children: ReactNode }) {
  return <PaletteContext value={PALETTES[name]}>{children}</PaletteContext>;
}

/** 놓인 면에 맞게 푼 색. */
export const useColors = () => use(PaletteContext);
