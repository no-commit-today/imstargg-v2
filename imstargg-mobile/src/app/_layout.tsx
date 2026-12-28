import { QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { useState } from "react";
import { loadFonts } from "~/ds/fonts/loadFonts";
import { createQueryClient } from "~/platform/queryClient";
import { setUpQueryManagers } from "~/platform/queryManagers";

setUpQueryManagers();
loadFonts();

export default function RootLayout() {
  const [client] = useState(createQueryClient);
  return (
    <QueryClientProvider client={client}>
      <Stack screenOptions={{ headerShown: false }} />
    </QueryClientProvider>
  );
}
