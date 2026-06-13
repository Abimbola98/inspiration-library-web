import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { ToastProvider } from '@/components/Toast';

/**
 * Font Setup
 * 
 * next/font/google automatically optimizes fonts:
 * - Downloads at build time (no external requests at runtime)
 * - Self-hosts the font files
 * - Applies size-adjust to prevent layout shift
 * 
 * 'subsets' specifies which character sets to include (latin is English)
 */
const inter = Inter({ subsets: ['latin'] });

/**
 * Metadata
 * 
 * This sets the <title> and <meta> tags in the HTML head.
 * Good for SEO, but since this is a personal tool, it's mainly for
 * the browser tab title.
 */
export const metadata: Metadata = {
  title: 'Inspiration Library',
  description: 'Personal photography and visual inspiration collection',
};

/**
 * Root Layout
 * 
 * This component wraps EVERY page in your app.
 * It's where you put things that should appear on all pages:
 * - The <html> and <body> tags
 * - Global navigation (we don't have any yet)
 * - Providers for global state (we'll add these later if needed)
 * 
 * The {children} prop is whatever page is currently being viewed.
 */
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className={inter.className}>
        <ToastProvider>
          {/* Main content area with some padding */}
          <main className="min-h-screen p-4 md:p-8">
            {children}
          </main>
        </ToastProvider>
      </body>
    </html>
  );
}
