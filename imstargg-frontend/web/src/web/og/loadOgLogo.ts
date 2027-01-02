import { readFile } from "node:fs/promises";
import { join } from "node:path";

/** 헤더와 같은 워드마크. satori 는 상대 주소의 그림을 받지 못해 data URI 로 넘긴다. */
export async function loadOgLogo(): Promise<string> {
  const svg = await readFile(join(process.cwd(), "public/assets/logo.svg"));
  return `data:image/svg+xml;base64,${svg.toString("base64")}`;
}
