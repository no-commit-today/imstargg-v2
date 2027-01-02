// 허용 예시: 앱마다 갈아 끼우는 파일이고, next/navigation 은 lib 에서 여기만 부른다.
import { unstable_rethrow } from "next/navigation";

export const rethrow = unstable_rethrow;
