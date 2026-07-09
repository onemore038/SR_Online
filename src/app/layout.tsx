import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "シャドウレイダーズ・シミュレータ",
  description: "シャドウレイダーズを自動進行するオンライン・シミュレータ",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ja">
      <body>{children}</body>
    </html>
  );
}
