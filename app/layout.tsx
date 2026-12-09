import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = {
  title: 'GrowTree | Farming portfolio',
  description: 'Local Growtopia farm management and cycle planning',
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
