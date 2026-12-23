import { Suspense, useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { SiteLayout } from '../components/SiteLayout';
import { getInternalContent } from '../content/registry';
import { findWorkBySlug, hostingLabel } from '../data/works';
import { NotFoundPage } from './NotFoundPage';

export function WorkPage() {
  const { slug = '' } = useParams();
  const work = findWorkBySlug(slug);
  const Content = work?.hosting === 'internal' ? getInternalContent(work.slug) : undefined;

  useEffect(() => {
    if (work?.hosting === 'internal') {
      document.title = `${work.title} · STUDIO RYANSHANTEN`;
    }
    return () => {
      document.title = 'STUDIO RYANSHANTEN';
    };
  }, [work]);

  if (!work || work.hosting !== 'internal') {
    return <NotFoundPage />;
  }

  if (work.fullscreen) {
    return (
      <div className="work-fullscreen">
        <Link className="work-fullscreen__exit" to="/#works" aria-label="収録作品へ戻る">
          ← STUDIO
        </Link>
        <Suspense fallback={<p className="work-stage__status">読み込み中…</p>}>
          {Content ? <Content /> : null}
        </Suspense>
      </div>
    );
  }

  return (
    <SiteLayout
      skipHref="#work-stage"
      skipLabel="作品へ移動"
      masthead="compact"
    >
      <div className="page-shell work-page">
        <p className="work-page__back">
          <Link className="work-page__back-link" to="/#works">
            ← 収録作品
          </Link>
        </p>

        <header className="work-page__header">
          <p className="work-page__meta">
            <span>{hostingLabel(work.hosting)}</span>
            <span aria-hidden="true"> · </span>
            <span>{work.kindLabel}</span>
          </p>
          <h1 className="work-page__title">{work.title}</h1>
          <p className="work-page__desc">{work.description}</p>
        </header>

        <section className="work-stage" id="work-stage" aria-label={`${work.title} の画面`}>
          {Content ? (
            <Suspense fallback={<p className="work-stage__status">読み込み中…</p>}>
              <Content />
            </Suspense>
          ) : (
            <p className="work-stage__status">
              この作品の画面はまだ登録されていません。`src/content/registry.ts` にコンポーネントを追加してください。
            </p>
          )}
        </section>
      </div>
    </SiteLayout>
  );
}
