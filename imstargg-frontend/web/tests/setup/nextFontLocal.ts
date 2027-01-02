/**
 * `next/font/local` 은 Next 의 컴파일러가 빌드 때 바꿔 넣는 프레임워크 경계라 실행하면 바로 던진다.
 * 테스트에서는 이 자리로 바꿔(vitest.config.ts alias) 글꼴을 싣는 파일(`app/fonts.ts`)을 import 할 수 있게 한다.
 * 변수 이름(`--font-pretendard`)을 클래스 이름 자리에 그대로 돌려준다.
 */
type LocalFontOptions = { variable?: string };

export default function localFont(options: LocalFontOptions) {
  return { className: "", variable: options.variable ?? "", style: { fontFamily: "" } };
}
