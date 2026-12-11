import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Fiches médicales' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
