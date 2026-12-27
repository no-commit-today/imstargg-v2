export function formatRelativeTime(iso: string, nowMs: number = Date.now()): string {
  const ts = new Date(iso).getTime();
  const diff = Math.max(0, nowMs - ts);
  const sec = Math.floor(diff / 1000);
  if (sec < 30) return "방금 전";
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}분 전`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}시간 전`;
  const day = Math.floor(hr / 24);
  if (day <= 7) return `${day}일 전`;
  const d = new Date(ts);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}.${mm}.${dd}`;
}

export function formatAbsoluteTime(iso: string): string {
  const d = new Date(iso);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mi = String(d.getMinutes()).padStart(2, "0");
  return `${yyyy}.${mm}.${dd} ${hh}:${mi}`;
}

export interface Countdown {
  hours: number;
  minutes: number;
  seconds: number;
  totalMs: number;
  ended: boolean;
}

export function computeCountdown(endIso: string, now: number = Date.now()): Countdown {
  const end = new Date(endIso).getTime();
  const totalMs = end - now;
  const ended = totalMs <= 0;
  const safe = Math.max(totalMs, 0);
  const totalSeconds = Math.floor(safe / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return { hours, minutes, seconds, totalMs, ended };
}

export function formatCountdown(c: Countdown): string {
  if (c.ended) return "종료됨";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(c.hours)}:${pad(c.minutes)}:${pad(c.seconds)}`;
}

/** 남은 시간을 큰 단위 하나로: "2일" · "5시간" · "12분" · "1분 미만" · 지났으면 "종료". */
export function formatRemaining(endIso: string, now: number = Date.now()): string {
  const diff = new Date(endIso).getTime() - now;
  if (diff <= 0) return "종료";
  const min = Math.floor(diff / 60_000);
  if (min < 1) return "1분 미만";
  const hr = Math.floor(min / 60);
  if (hr < 1) return `${min}분`;
  const day = Math.floor(hr / 24);
  if (day < 1) return `${hr}시간`;
  return `${day}일`;
}

/**
 * 이벤트의 남은 시간 글자: 큰 단위 하나 + '남음'(목록 카드 · 상세 머리 · 브롤러 상세가 같다). 끝났으면 null 이라 자리를 두지 않는다
 * — 지난 이벤트가 CDN 에 잠깐 남아도 '종료 남음' 이 나오지 않게.
 */
export function remainingLabel(endTime: string, now: number): string | null {
  if (Date.parse(endTime) <= now) return null;
  return `${formatRemaining(endTime, now)} 남음`;
}
