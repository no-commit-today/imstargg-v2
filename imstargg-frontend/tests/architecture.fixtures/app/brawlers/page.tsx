// 위반 예시: ISR 주소가 searchParams 를 읽는다.
export default function Page({ searchParams }: { searchParams: unknown }) {
  return searchParams ? null : null;
}
