import { serializeJsonLd, type JsonLdObject } from "@/web/seo";

/** 구조화 데이터 한 덩어리. 화면에는 아무것도 그리지 않는다. */
export function JsonLd({ data }: { data: JsonLdObject }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }} />;
}
