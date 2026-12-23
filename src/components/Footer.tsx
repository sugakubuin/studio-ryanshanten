import { Link } from 'react-router-dom';

export function Footer() {
  return (
    <footer className="footer-mast">
      <div className="page-shell footer-mast__inner">
        <div>
          <p className="footer-mast__wordmark">
            <Link className="footer-mast__home-link" to="/">
              STUDIO RYANSHANTEN
            </Link>
          </p>
          <p className="footer-mast__tagline">
            Small browser games and tabletop simulators.
          </p>
        </div>

        <div className="footer-mast__meta">
          <a className="footer-mast__top-link" href="#top">
            <span className="footer-mast__top-text">先頭へ ↑</span>
          </a>
          <p className="tnum">© 2026 STUDIO RYANSHANTEN</p>
        </div>
      </div>
    </footer>
  );
}
