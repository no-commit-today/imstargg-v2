import { useRef, useState, type ReactNode } from "react";
import type { HostInstance } from "react-native";
import { Button } from "~/ds/Button";
import { SmallLink } from "~/ds/SmallLink";
import { FeedbackDialog } from "./FeedbackDialog";

const NAME = "의견 보내기";

/** 여는 것에 줄 것과, 열려 있는 동안의 창. */
function useFeedbackDialog() {
  const opener = useRef<HostInstance>(null);
  const [open, setOpen] = useState(false);
  return {
    opener,
    onPress: () => setOpen(true),
    dialog: open ? <FeedbackDialog opener={opener} onClose={() => setOpen(false)} /> : null,
  };
}

/** 하단의 의견 보내기. */
export function FeedbackLink(): ReactNode {
  const { opener, onPress, dialog } = useFeedbackDialog();
  return (
    <>
      <SmallLink ref={opener} role="button" spaced onPress={onPress}>{NAME}</SmallLink>
      {dialog}
    </>
  );
}

/** 소개의 의견 보내기. */
export function FeedbackButton(): ReactNode {
  const { opener, onPress, dialog } = useFeedbackDialog();
  return (
    <>
      <Button ref={opener} variant="secondary" onPress={onPress}>{NAME}</Button>
      {dialog}
    </>
  );
}
