import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ChatAssistant — Company Knowledge Chatbot Builder",
  description:
    "Minimal, enterprise-grade AI knowledge assistant grounded in your company documents and verified web sources.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen flex flex-col bg-black text-white antialiased">
        {children}
      </body>
    </html>
  );
}
