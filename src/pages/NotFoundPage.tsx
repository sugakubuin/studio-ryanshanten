import { Link } from 'react-router-dom';
import { SiteLayout } from '../components/SiteLayout';

export function NotFoundPage() {
  return (
    <SiteLayout skipHref="#not-found" skipLabel="本文へ移動" masthead="compact">
      <div className="page-shell not-found" id="not-found">
        <h1 className="not-found__title">ページが見つかりません</h1>
        <p className="not-found__body">
          指定された作品ページはありません。収録作品の一覧から開き直してください。
        </p>
        <p>
          <Link className="work-page__back-link" to="/#works">
            ← 収録作品へ戻る
          </Link>
        </p>
      </div>
    </SiteLayout>
  );
}
