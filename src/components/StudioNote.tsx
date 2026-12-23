import { STUDIO_WORKS } from '../data/works';

export function StudioNote() {
  const totalFormatted = String(STUDIO_WORKS.length).padStart(2, '0');

  return (
    <section className="studio-section" id="studio" aria-labelledby="studio-heading">
      <div className="page-shell">
        <div className="studio-grid">
          <div className="studio-copy">
            <h2 className="section-heading" id="studio-heading">
              スタジオについて
            </h2>
            <p className="studio-copy__body">
              STUDIO RYANSHANTEN は、ボードゲーム・ポーカー・麻雀といった卓上の駆け引きや確率計算を、ブラウザで手軽に試せるかたちに落とし込む個人制作スタジオです。
            </p>
            <p className="studio-copy__body">
              アプリの導入や会員登録は不要。カードをタップすれば、その場ですぐ対戦やシミュレーションを始められます。今後の作品は、このサイトの中で直接公開することもあります。
            </p>
          </div>

          <dl className="studio-specs tnum">
            <div className="studio-specs__row">
              <dt>公開作品</dt>
              <dd>{totalFormatted} 本</dd>
            </div>
            <div className="studio-specs__row">
              <dt>主な領域</dt>
              <dd>ボードゲーム · ポーカー · 麻雀</dd>
            </div>
            <div className="studio-specs__row">
              <dt>動作環境</dt>
              <dd>ブラウザ完結（PC · スマホ）</dd>
            </div>
            <div className="studio-specs__row">
              <dt>利用条件</dt>
              <dd>無料 · アカウント登録不要</dd>
            </div>
          </dl>
        </div>
      </div>
    </section>
  );
}
