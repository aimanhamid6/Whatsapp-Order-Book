import type { Metadata } from "next";
import "./globals.css";
import AppShell from "./components/app-shell";
import { AuthProvider } from "./lib/auth-context";

export const metadata: Metadata = {
  title: "WhatsApp Order Book",
  description: "Import WhatsApp chats and review extracted order drafts.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" data-type="software" data-radius="soft" data-buttons="solid" data-motion="on" className="h-full antialiased">
      <head>
        <link rel="stylesheet" href="/assets/system.css" />
        <link rel="stylesheet" href="/assets/motion/motion.css" />
      </head>
      <body className="min-h-full flex flex-col ground-base"><AuthProvider><AppShell>{children}</AppShell></AuthProvider></body>
    </html>
  );
}
