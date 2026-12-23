import { Link } from 'react-router-dom';

type MastheadProps = {
  readonly variant?: 'home' | 'compact';
};

export function Masthead({ variant = 'home' }: MastheadProps) {
  const isHome = variant === 'home';

  return (
    <header className={isHome ? 'masthead' : 'masthead masthead--compact'} id="top">
      <div className="page-shell">
        {isHome ? (
          <p className="masthead__issue tnum">
            Studio Index · Games &amp; Simulators · 2026
          </p>
        ) : null}

        {isHome ? (
          <h1 className="masthead__title">STUDIO RYANSHANTEN</h1>
        ) : (
          <p className="masthead__title masthead__title--compact">
            <Link className="masthead__home-link" to="/">
              STUDIO RYANSHANTEN
            </Link>
          </p>
        )}

        <nav className="masthead__nav" aria-label="サイト内ナビゲーション">
          <ul className="masthead__nav-list">
            <li>
              {isHome ? (
                <a className="masthead__nav-link" href="#works">
                  収録作品
                </a>
              ) : (
                <Link className="masthead__nav-link" to="/#works">
                  収録作品
                </Link>
              )}
            </li>
            <li>
              {isHome ? (
                <a className="masthead__nav-link" href="#studio">
                  スタジオについて
                </a>
              ) : (
                <Link className="masthead__nav-link" to="/#studio">
                  スタジオについて
                </Link>
              )}
            </li>
          </ul>
        </nav>
        <hr className="masthead__rule" aria-hidden="true" />
      </div>
    </header>
  );
}
