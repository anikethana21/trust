import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'ಶ್ರೀ ಪಾಂಚಜನ್ಯ ಚಾರಿಟಬಲ್ ಟ್ರಸ್ಟ್ (ರಿ) | Shree Paanchajanya Charitable Trust (R)',
  description:
    'Bilingual (Kannada & English) charitable trust portal featuring daily community updates, trust diary, and 80G donation support.'
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="kn">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Noto+Sans+Kannada:wght@400;500;600;700;800&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
