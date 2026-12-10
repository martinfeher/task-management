import type { Metadata } from "next";
import { cookies } from "next/headers";
import localFont from "next/font/local";
import { APP_FONT_STORAGE_KEY, parseAppFont } from "@/lib/app-font";
import "./globals.css";

const inter = localFont({
  src: "../app/fonts/inter/inter-latin-wght-normal.woff2",
  variable: "--font-inter",
  display: "swap",
  weight: "100 900",
});

const sfPro = localFont({
  src: [
    {
      path: "../app/fonts/sf_pro/SF-Pro-Text-Regular.otf",
      weight: "400",
      style: "normal",
    },
    {
      path: "../app/fonts/sf_pro/SF-Pro-Text-Medium.otf",
      weight: "500",
      style: "normal",
    },
    {
      path: "../app/fonts/sf_pro/SF-Pro-Text-Semibold.otf",
      weight: "600",
      style: "normal",
    },
    {
      path: "../app/fonts/sf_pro/SF-Pro-Text-Bold.otf",
      weight: "700",
      style: "normal",
    },
  ],
  variable: "--font-sf-pro",
  display: "swap",
});

const euclidCircular = localFont({
  src: "../app/fonts/euclidic circualar/Euclid Circular A Light.ttf",
  variable: "--font-euclid-circular",
  display: "swap",
  weight: "300",
});

const lora = localFont({
  src: "../app/fonts/lora/lora-latin-wght-normal.woff2",
  variable: "--font-lora",
  display: "swap",
  weight: "400 700",
});

const greatVibes = localFont({
  src: "../app/fonts/great_vibes/great-vibes-latin-400-normal.woff2",
  variable: "--font-great-vibes",
  display: "swap",
  weight: "400",
});

export const metadata: Metadata = {
  title: "Task management",
  description: "A simple todo list app",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const cookieStore = await cookies();
  const appFont = parseAppFont(cookieStore.get(APP_FONT_STORAGE_KEY)?.value);

  return (
    <html
      lang="en"
      data-app-font={appFont}
      className={`${inter.variable} ${sfPro.variable} ${euclidCircular.variable} ${lora.variable} ${greatVibes.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col font-sans">
        {children}
      </body>
    </html>
  );
}
