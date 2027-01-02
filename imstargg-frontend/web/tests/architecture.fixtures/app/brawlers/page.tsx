// 위반 예시: 같은 HTML 을 내보내는 주소가 searchParams 를 읽는다.
export default function Page({ searchParams }: { searchParams: unknown }) {
  return searchParams ? null : null;
}
