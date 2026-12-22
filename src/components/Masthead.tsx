export function Masthead() {
  return (
    <header className="masthead" id="top">
      <div className="page-shell">
        <p className="masthead__issue tnum">
          Studio Index · Games &amp; Simulators · 2026
        </p>
        <h1 className="masthead__title">STUDIO RYANSHANTEN</h1>
        <nav className="masthead__nav" aria-label="ページ内ナビゲーション">
          <ul className="masthead__nav-list">
            <li>
              <a className="masthead__nav-link" href="#works">
                収録作品
              </a>
            </li>
            <li>
              <a className="masthead__nav-link" href="#studio">
                スタジオについて
              </a>
            </li>
          </ul>
        </nav>
        <hr className="masthead__rule" aria-hidden="true" />
      </div>
    </header>
  );
}
