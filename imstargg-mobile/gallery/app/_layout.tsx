import { Slot, usePathname } from "expo-router";
import { useState } from "react";
import { loadFonts } from "~/ds/fonts/loadFonts";
import { RootProviders } from "~/features/root/RootProviders";
import { createQueryClient } from "~/platform/queryClient";

loadFonts();

export default function GalleryLayout() {
  const [client] = useState(createQueryClient);
  const location = usePathname();
  return (
    <RootProviders client={client} location={location}>
      <Slot />
    </RootProviders>
  );
}
