import { useRef, useState, type RefObject } from "react";
import { StyleSheet, View, type HostInstance } from "react-native";
import { Button } from "~/ds/Button";
import { Dialog } from "~/ds/Dialog";
import { Text } from "~/ds/Text";
import { space } from "~/ds/tokens";
import licenses from "./licenses.json";

const NAME = "오픈소스 라이선스";

type Props = { onClose: () => void; opener: RefObject<HostInstance | null> };

/** 앱에 든 남의 라이브러리 · 글꼴 · 그림의 저작권 줄과 라이선스 글. 목록은 scripts/licenses.mjs 가 만든다. */
function LicensesDialog({ onClose, opener }: Props) {
  return (
    <Dialog title={NAME} opener={opener} onClose={onClose}>
      <View style={styles.list}>
        {/* 같은 라이선스도 글이 조금씩 달라 이름이 겹친다 */}
        {licenses.map(({ license, libraries, text }) => (
          <View key={text} style={styles.license}>
            <Text type="title-4" role="heading">{license}</Text>
            {libraries.map(({ names, notice }) => (
              <View key={notice}>
                <Text type="data-strong">{names.join(", ")}</Text>
                <Text type="caption" color="ink-3">{notice}</Text>
              </View>
            ))}
            <Text type="caption" color="ink-2">{text}</Text>
          </View>
        ))}
      </View>
    </Dialog>
  );
}

/** 라이선스 창을 여는 버튼과, 열려 있는 동안의 창. */
export function LicensesButton() {
  const opener = useRef<HostInstance>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button ref={opener} variant="secondary" onPress={() => setOpen(true)}>{NAME}</Button>
      {open ? <LicensesDialog opener={opener} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  list: { gap: space[24] },
  license: { gap: space[8] },
});
