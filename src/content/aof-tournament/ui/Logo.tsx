const TRI = 'M32 4 L61 55 H3 Z';
/** 厚み用の断面。奥から手前へ重ねて、三角柱に見せる。 */
const SLICES = Array.from({ length: 11 }, (_, i) => -2.5 + i * 0.5);

function Face({ z, flip }: { z: number; flip?: boolean }) {
  return (
    <svg
      className="aof-tri__face"
      viewBox="0 0 64 60"
      style={{ transform: `translateZ(${z}px)${flip ? ' rotateY(180deg)' : ''}` }}
    >
      <path d={TRI} fill="#ff3b5c" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" />
      <text x="32" y="44" textAnchor="middle" fontSize="9.5" fontWeight="900" fill="#fff" letterSpacing=".2">
        ALL-IN
      </text>
    </svg>
  );
}

/** タイトルロゴ。厚みのある三角形の ALL-IN マーカーが、縦の軸で回転する。 */
export function Logo() {
  return (
    <div className="aof-logo" aria-label="ALL-IN or FOLD" role="img">
      <span className="aof-logo__marker" aria-hidden="true">
        <span className="aof-tri">
          {SLICES.map((z) => (
            <svg key={z} className="aof-tri__face aof-tri__slice" viewBox="0 0 64 60" style={{ transform: `translateZ(${z}px)` }}>
              <path d={TRI} fill="#b3213b" stroke="#8c1830" strokeWidth="1" strokeLinejoin="round" />
            </svg>
          ))}
          <Face z={2.7} />
          <Face z={-2.7} flip />
        </span>
      </span>
      <span className="aof-logo__text" aria-hidden="true">
        ALL-IN <em>or</em> FOLD
      </span>
    </div>
  );
}
