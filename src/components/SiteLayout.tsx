import type { ReactNode } from 'react';
import { Footer } from '../components/Footer';
import { Masthead } from '../components/Masthead';

type SiteLayoutProps = {
  readonly children: ReactNode;
  readonly skipHref: string;
  readonly skipLabel: string;
  readonly masthead?: 'home' | 'compact';
};

export function SiteLayout({
  children,
  skipHref,
  skipLabel,
  masthead = 'home',
}: SiteLayoutProps) {
  return (
    <>
      <a className="skip-link" href={skipHref}>
        {skipLabel}
      </a>
      <Masthead variant={masthead} />
      <main>{children}</main>
      <Footer />
    </>
  );
}
