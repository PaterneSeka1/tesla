import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Mes leçons à travailler' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
