import { Link } from 'react-router-dom';
import {
  hostingLabel,
  numberedWorks,
  STUDIO_WORKS,
  workHref,
  type StudioWork,
  type WorkCategory,
} from '../data/works';
import { useState } from 'react';

type FilterValue = 'all' | WorkCategory;

const FILTERS: readonly { value: FilterValue; label: string }[] = [
  { value: 'all', label: 'すべて' },
  { value: 'game', label: 'ゲーム' },
  { value: 'tool', label: 'ツール' },
];

function WorkCard({
  work,
  number,
  featured,
}: {
  readonly work: StudioWork;
  readonly number: string;
  readonly featured: boolean;
}) {
  const href = workHref(work);
  const openLabel =
    work.hosting === 'external'
      ? `${work.title} を開く`
      : `${work.title} をこのサイトで開く`;

  const body = (
    <>
      <div className="work-card__top">
        <span className="work-card__index tnum">{number}</span>
        <span className="work-card__hosting">{hostingLabel(work.hosting)}</span>
      </div>
      <p className="work-card__kind">{work.kindLabel}</p>
      <h3 className="work-card__title">{work.title}</h3>
      <p className="work-card__desc">{work.description}</p>
      <span className="work-card__open">
        <span className="work-card__open-text">開く</span>
        <span className="work-card__open-arrow" aria-hidden="true">
          {work.hosting === 'external' ? '↗' : '→'}
        </span>
      </span>
    </>
  );

  const className = featured ? 'work-card work-card--featured' : 'work-card';

  if (work.hosting === 'external') {
    return (
      <a
        className={className}
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={openLabel}
      >
        {body}
      </a>
    );
  }

  return (
    <Link className={className} to={href} aria-label={openLabel}>
      {body}
    </Link>
  );
}

export function WorkIndex() {
  const [filter, setFilter] = useState<FilterValue>('all');

  const numbered = numberedWorks().filter(
    ({ work }) => filter === 'all' || work.category === filter,
  );

  const countFor = (value: FilterValue) => {
    const count =
      value === 'all'
        ? STUDIO_WORKS.length
        : STUDIO_WORKS.filter((work) => work.category === value).length;
    return String(count).padStart(2, '0');
  };

  return (
    <section className="works-section" id="works" aria-labelledby="works-heading">
      <div className="page-shell">
        <div className="works-header">
          <h2 className="section-heading" id="works-heading">
            収録作品
          </h2>
          <div className="filter-bar" role="group" aria-label="作品カテゴリの絞り込み">
            {FILTERS.map((item) => (
              <button
                key={item.value}
                type="button"
                className="filter-btn"
                aria-pressed={filter === item.value}
                onClick={() => setFilter(item.value)}
              >
                <span>{item.label}</span>
                <span className="filter-btn__count tnum">{countFor(item.value)}</span>
              </button>
            ))}
          </div>
        </div>

        <ul className="work-grid">
          {numbered.map(({ work, number }, index) => (
            <li key={work.id} className="work-grid__item">
              <WorkCard
                work={work}
                number={number}
                featured={filter === 'all' && index === 0}
              />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
