import { useEffect, useRef, useState } from 'react';
import { STUDIO_WORKS, type WorkCategory } from '../data/works';

type FilterValue = 'all' | WorkCategory;
type CopyStatus = 'idle' | 'copied' | 'error';

const FILTERS: readonly { value: FilterValue; label: string }[] = [
  { value: 'all', label: 'すべて' },
  { value: 'game', label: 'ゲーム' },
  { value: 'tool', label: 'ツール' },
];

export function WorkIndex() {
  const [filter, setFilter] = useState<FilterValue>('all');
  const [copyStates, setCopyStates] = useState<Record<string, CopyStatus>>({});
  const [announcement, setAnnouncement] = useState('');
  const timersRef = useRef<Record<string, number>>({});

  useEffect(() => {
    return () => {
      Object.values(timersRef.current).forEach((timerId) => {
        window.clearTimeout(timerId);
      });
    };
  }, []);

  const visibleWorks =
    filter === 'all'
      ? STUDIO_WORKS
      : STUDIO_WORKS.filter((work) => work.category === filter);

  const countFor = (value: FilterValue) => {
    const count =
      value === 'all'
        ? STUDIO_WORKS.length
        : STUDIO_WORKS.filter((work) => work.category === value).length;
    return String(count).padStart(2, '0');
  };

  const handleCopy = async (id: string, title: string, url: string) => {
    if (timersRef.current[id]) {
      window.clearTimeout(timersRef.current[id]);
    }

    try {
      await navigator.clipboard.writeText(url);
      setCopyStates((prev) => ({ ...prev, [id]: 'copied' }));
      setAnnouncement(`${title} のURLをコピーしました。`);
    } catch {
      setCopyStates((prev) => ({ ...prev, [id]: 'error' }));
      setAnnouncement(`${title} のURLコピーに失敗しました。リンクから直接開いてください。`);
    }

    timersRef.current[id] = window.setTimeout(() => {
      setCopyStates((prev) => ({ ...prev, [id]: 'idle' }));
      delete timersRef.current[id];
    }, 2500);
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

        <div className="works-columns" aria-hidden="true">
          <span>No.</span>
          <span>Title</span>
          <span>Overview</span>
          <span className="works-columns__launch">Action</span>
        </div>

        <ol className="works-list">
          {visibleWorks.map((work) => {
            const copyStatus = copyStates[work.id] ?? 'idle';
            const copyLabel =
              copyStatus === 'copied'
                ? 'コピー済 ✓'
                : copyStatus === 'error'
                  ? '失敗'
                  : 'URLコピー';

            return (
              <li key={work.id} className="work-row">
                <div className="work-row__top">
                  <span className="work-row__index tnum">{work.number}</span>
                  <div className="work-row__identity">
                    <h3 className="work-row__title">
                      <a
                        className="work-row__title-link"
                        href={work.url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {work.title}
                      </a>
                    </h3>
                    <p className="work-row__kind">{work.kindLabel}</p>
                  </div>
                </div>

                <p className="work-row__desc">{work.description}</p>

                <div className="work-row__actions">
                  <a
                    className="work-launch"
                    href={work.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${work.title} を新しいタブで開く`}
                  >
                    <span className="work-launch__text">開く</span>
                    <span className="work-launch__arrow" aria-hidden="true">
                      ↗
                    </span>
                  </a>
                  <button
                    type="button"
                    className="work-copy"
                    data-state={copyStatus}
                    onClick={() => handleCopy(work.id, work.title, work.url)}
                    aria-label={`${work.title} のリンクをコピー`}
                  >
                    {copyLabel}
                  </button>
                  <span className="work-row__host">{work.host}</span>
                </div>
              </li>
            );
          })}
        </ol>

        <p className="sr-only" role="status" aria-live="polite">
          {announcement}
        </p>
      </div>
    </section>
  );
}
