import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "OmniKnow — Company Knowledge Chatbot Builder",
  description:
    "Build dedicated enterprise AI assistants using company documents and approved website sources without code.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen flex flex-col">{children}</body>
    </html>
  );
}
