/** 브라우저 미리보기에서 남긴 글. 없거나 읽지 못하면 null 이다. */
export function readStored(name: string): string | null {
  try {
    return window.localStorage.getItem(name);
  } catch {
    return null;
  }
}

/** 이름마다 글 하나를 브라우저에 남긴다. 남기지 못해도 던지지 않는다. */
export function writeStored(name: string, value: string): void {
  try {
    window.localStorage.setItem(name, value);
  } catch {
    // 자리가 없거나 저장소를 막은 브라우저
  }
}
