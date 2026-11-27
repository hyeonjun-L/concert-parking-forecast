import { useId } from 'react';
import { COPY } from '../copy';
import type { Meta } from '../data/types';
import styles from './SourcesLimits.module.css';

/** entry_notice에서 '경진대회 출품작'만 굵게(아트보드). 글자가 없으면 그대로 써요. */
function EntryNotice({ text }: { text: string }) {
  const strong = COPY.sources.entryStrong;
  const i = text.indexOf(strong);
  if (i < 0) return <p className={styles.entry}>{text}</p>;
  return (
    <p className={styles.entry}>
      {text.slice(0, i)}
      <strong>{strong}</strong>
      {text.slice(i + strong.length)}
    </p>
  );
}

/** 자료와 한계(메모 3절 SourcesLimits): 안내 문구, 자료, 저장소 링크, 출품작 표시. 모바일 1열·데스크톱 2열 */
export function SourcesLimits({ meta }: { meta: Meta }) {
  const titleId = useId();
  return (
    <section className={styles.card} aria-labelledby={titleId}>
      <h2 id={titleId} className={styles.title}>
        {COPY.sources.title}
      </h2>
      <div className={styles.grid}>
        <ul className={styles.notices}>
          {meta.notices.map((n) => (
            <li key={n}>
              <span aria-hidden="true" className={styles.bullet} />
              <span>{n}</span>
            </li>
          ))}
        </ul>
        <div className={styles.side}>
          <div className={styles.sources}>
            <strong>{COPY.sources.data}</strong>
            {meta.sources.map((s) => (
              <span key={s}>{s}</span>
            ))}
          </div>
          <p>
            <strong className={styles.label}>{COPY.sources.repo}</strong> ·{' '}
            <a href={meta.repo} rel="noopener noreferrer">
              {/* 좁은 화면에서 주소가 '/' 뒤에서만 줄바꿈되게 */}
              {meta.repo
                .replace(/^https?:\/\//, '')
                .split('/')
                .map((part, i, all) => (
                  <span key={`${i}-${part}`}>
                    {part}
                    {i < all.length - 1 && (
                      <>
                        /<wbr />
                      </>
                    )}
                  </span>
                ))}
            </a>
          </p>
          <EntryNotice text={meta.entry_notice} />
        </div>
      </div>
    </section>
  );
}
