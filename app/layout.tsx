import type { Metadata } from "next";
import { Manrope } from "next/font/google";
import "./globals.css";
import ThemeToggle from "@/components/theme-toggle";

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin", "cyrillic"],
});

export const metadata: Metadata = {
  title: "Лектор AI — конспекты и объяснения лекций",
  description:
    "Загружай лекции в PDF или TXT, получай конспекты и объяснения сложных тем.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="ru"
      className={`${manrope.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        {/* Ставит тёмную тему до отрисовки, чтобы не было вспышки белого */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var t=localStorage.getItem("lektor-ai:theme");if(t==="dark"||(!t&&matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.classList.add("dark")}catch(e){}`,
          }}
        />
      </head>
      <body className="min-h-full flex flex-col">
        <ThemeToggle />
        {children}
      </body>
    </html>
  );
}
