/**
 * 마지막 글자에 받침이 있는가(조사 '이/가' · '과/와' 고르기).
 * 한글은 종성으로, 숫자는 읽는 소리(영 일 삼 육 칠 팔)로 보고, 그 밖의 글자는 받침이 없는 것으로 본다.
 */
export function hasFinalConsonant(word: string): boolean {
  const last = word.trim().slice(-1);
  const code = last.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) return (code - 0xac00) % 28 !== 0;
  if (/[0-9]/.test(last)) return "013678".includes(last);
  return false;
}
