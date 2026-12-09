const KST_DATE_TIME = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** 서버의 ISO 시각을 브라우저 시간대와 상관없이 KST `yyyy-MM-dd HH:mm` 으로 그린다. */
export function formatKst(iso: string): string {
  const part = Object.fromEntries(
    KST_DATE_TIME.formatToParts(new Date(iso)).map(({ type, value }) => [type, value]),
  );
  return `${part.year}-${part.month}-${part.day} ${part.hour}:${part.minute}`;
}
