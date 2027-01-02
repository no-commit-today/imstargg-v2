import { setStringAsync } from "expo-clipboard";

/** 글을 복사한다. 기기에 닿지 못하면 false 다. */
export async function copyText(text: string): Promise<boolean> {
  try {
    return await setStringAsync(text);
  } catch {
    return false;
  }
}
