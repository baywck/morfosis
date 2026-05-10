import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import "react-datepicker/dist/react-datepicker.css";
import { Suspense } from "react";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Morfosis",
  description: "Family finance management",
};

import { Toaster } from "@/components/ui/toaster";
import { PageTransitionLoader } from "@/components/page-transition-loader";

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${inter.className} antialiased`}
      >
        <Suspense fallback={null}>
          <PageTransitionLoader />
        </Suspense>
        {children}
        <Toaster />
      </body>
    </html>
  );
}
