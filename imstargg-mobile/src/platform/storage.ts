import { File, Paths } from "expo-file-system";

/** 기기에 남긴 글. 없거나 읽지 못하면 null 이다. */
export function readStored(name: string): string | null {
  try {
    const file = new File(Paths.document, name);
    return file.exists ? file.textSync() : null;
  } catch {
    return null;
  }
}

/** 이름마다 글 하나를 기기에 남긴다. 남기지 못해도 던지지 않는다. */
export function writeStored(name: string, value: string): void {
  try {
    // write 는 기기에서 비동기라 오류가 try 를 빠져나간다
    new File(Paths.document, name).writeSync(value);
  } catch {
    // 자리가 없거나 막힌 기기
  }
}
