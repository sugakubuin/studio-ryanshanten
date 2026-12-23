import { StudioNote } from '../components/StudioNote';
import { WorkIndex } from '../components/WorkIndex';
import { SiteLayout } from '../components/SiteLayout';
import { STUDIO_WORKS } from '../data/works';

export function HomePage() {
  const totalFormatted = String(STUDIO_WORKS.length).padStart(2, '0');

  return (
    <SiteLayout skipHref="#works" skipLabel="収録作品へ移動">
      <div className="page-shell">
        <div className="intro-band">
          <p className="intro-band__lead">
            ボードゲーム、ポーカー、麻雀のための小さなデジタルゲームとシミュレータなど、多くのコンテンツを公開しています。
          </p>
          <div className="intro-band__meta">
            <div className="intro-stat">
              <span className="intro-stat__num tnum">{totalFormatted}</span>
              <span className="intro-stat__label">公開中の作品</span>
            </div>
            <p className="intro-note">登録不要 · PC / スマートフォン対応</p>
          </div>
        </div>
      </div>

      <WorkIndex />
      <StudioNote />
    </SiteLayout>
  );
}
