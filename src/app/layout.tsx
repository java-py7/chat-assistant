import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ChatAssistant — Company Knowledge Chatbot Builder",
  description:
    "Minimal, enterprise-grade AI knowledge assistant grounded in your company documents and verified web sources.",
  icons: {
    icon: "/assets/logo.png",
    apple: "/assets/logo.png",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning className="dark">
      <head>
        <link rel="icon" href="/assets/logo.png" type="image/png" />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              try {
                const savedTheme = localStorage.getItem('chatassistant_theme');
                if (savedTheme === 'light') {
                  document.documentElement.classList.remove('dark');
                } else {
                  document.documentElement.classList.add('dark');
                }
              } catch (_) {}
            `,
          }}
        />
      </head>
      <body className="min-h-screen flex flex-col bg-white dark:bg-black text-black dark:text-white antialiased">
        {children}
      </body>
    </html>
  );
}
