import type { Metadata } from "next";
import { Geist, JetBrains_Mono } from "next/font/google";
import Providers from "@/components/Providers";
import { siteUrl, siteTitle, siteDescription } from "@/lib/metadata";
import "./globals.css";

// Geist for headings and body; JetBrains Mono for numbers and coordinates.
const geist = Geist({
  variable: "--font-body",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

const jetBrainsMono = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: siteTitle,
  description: siteDescription,
  icons: {
    icon: `${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/polisense_logo.svg`,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${geist.variable} ${jetBrainsMono.variable} antialiased`}
      >
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({
          '@context': 'https://schema.org',
          '@graph': [
            { '@type': 'Organization', '@id': `${siteUrl}/#organization`, name: 'Polisense AI', url: siteUrl, logo: `${siteUrl}${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/polisense_logo.svg`, sameAs: ['https://www.linkedin.com/company/polisense-ai/'] },
            { '@type': 'WebSite', '@id': `${siteUrl}/#website`, name: 'Polisense AI', url: siteUrl, publisher: { '@id': `${siteUrl}/#organization` } },
          ],
        }).replace(/</g, '\\u003c') }} />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
