import type { Metadata } from "next";
import "./globals.css";
import { Toaster } from "sonner";
import { AdminShell } from "./admin-layout";

export const metadata: Metadata = {
  title: "imstargg Admin",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ko">
      <body>
        <AdminShell>{children}</AdminShell>
        <Toaster />
      </body>
    </html>
  );
}
