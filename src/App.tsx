import { Footer } from './components/Footer';
import { Masthead } from './components/Masthead';
import { StudioNote } from './components/StudioNote';
import { WorkIndex } from './components/WorkIndex';
import { STUDIO_WORKS } from './data/works';

export function App() {
  const totalFormatted = String(STUDIO_WORKS.length).padStart(2, '0');

  return (
    <>
      <a className="skip-link" href="#works">
        収録作品へ移動
      </a>

      <Masthead />

      <main>
        <div className="page-shell">
          <div className="intro-band">
            <p className="intro-band__lead">
              ボードゲーム、ポーカー、麻雀のための小さなデジタルゲームとシミュレータ。URLを開くだけで、ブラウザからそのまま遊べます。
            </p>
            <div className="intro-band__meta">
              <div className="intro-stat">
                <span className="intro-stat__num tnum">{totalFormatted}</span>
                <span className="intro-stat__label">公開中のアプリ</span>
              </div>
              <p className="intro-note">登録不要 · PC / スマートフォン対応</p>
            </div>
          </div>
        </div>

        <WorkIndex />
        <StudioNote />
      </main>

      <Footer />
    </>
  );
}

export default App;
