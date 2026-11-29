import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Bug, FlaskConical, Minus, Package, Plus, RefreshCw, ScrollText, ShieldAlert, type LucideIcon } from 'lucide-react';

import { AppLayout } from '@/components/AppLayout';
import { Skeleton } from '@/components/ui/skeleton';
import { parseChangelog } from '@/lib/changelog';
import type { ChangelogCategory, ChangelogEntry } from '@/lib/changelog';
import { highlightCode } from '@/lib/syntaxHighlight';

const REPO_URL = 'https://github.com/stl1988/marlowe';

/** Per-category icon + color. The label is always shown, so touch users aren't left guessing. */
const CATEGORY_STYLES: Record<ChangelogCategory, { icon: LucideIcon; colorClass: string }> = {
  Added:      { icon: Plus,        colorClass: 'text-emerald-600 dark:text-emerald-400' },
  Changed:    { icon: RefreshCw,   colorClass: 'text-blue-600 dark:text-blue-400' },
  Deprecated: { icon: Package,     colorClass: 'text-orange-600 dark:text-orange-400' },
  Removed:    { icon: Minus,       colorClass: 'text-red-600 dark:text-red-400' },
  Fixed:      { icon: Bug,         colorClass: 'text-amber-600 dark:text-amber-400' },
  Security:   { icon: ShieldAlert, colorClass: 'text-purple-600 dark:text-purple-400' },
};

/** Format "2026-03-26" as a readable date string. */
function formatDate(raw: string): string {
  const date = new Date(raw + 'T00:00:00');
  if (isNaN(date.getTime())) return raw;
  return date.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
}

const commitSha = import.meta.env.COMMIT_SHA;
const commitTag = import.meta.env.COMMIT_TAG;
const buildDate = import.meta.env.BUILD_DATE;
const isPreRelease = !commitTag;

export function ChangelogPage() {
  const { t } = useTranslation();
  const [content, setContent] = useState<string | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    fetch('/CHANGELOG.md', { cache: 'no-cache' })
      .then((res) => {
        if (!res.ok) throw new Error(res.statusText);
        return res.text();
      })
      .then(setContent)
      .catch(() => setError(true));
  }, []);

  const entries = useMemo(() => (content ? parseChangelog(content) : []), [content]);
  const latestVersion = entries[0]?.version;

  return (
    <AppLayout>
      {/* min-w-0 keeps long file paths inside inline code from widening the
          page and forcing a horizontal scroll on phones. */}
      <div className="w-full max-w-2xl min-w-0">
        <div className="flex items-center gap-2.5 sm:gap-3 mb-5 sm:mb-6">
          <ScrollText className="size-5 sm:size-6 text-primary shrink-0" />
          <h1 className="text-xl sm:text-2xl font-bold">{t('changelog')}</h1>
        </div>

        <div className="space-y-4">
          {error ? (
            <p className="text-sm text-muted-foreground pt-4">{t('changelogLoadFailed')}</p>
          ) : content === null ? (
            <ChangelogSkeleton />
          ) : entries.length === 0 ? (
            <p className="text-sm text-muted-foreground pt-4">{t('changelogEmpty')}</p>
          ) : (
            <>
              {isPreRelease && latestVersion && <PreReleaseBanner latestVersion={latestVersion} />}

              <LatestRelease entry={entries[0]} />

              {entries.length > 1 && (
                <>
                  <div className="flex items-center gap-3 pt-4 pb-1">
                    <div className="h-px flex-1 bg-border" />
                    <span className="text-[11px] sm:text-xs font-medium text-muted-foreground uppercase tracking-wider whitespace-nowrap">
                      {t('changelogPastReleases')}
                    </span>
                    <div className="h-px flex-1 bg-border" />
                  </div>

                  {entries.slice(1).map((entry) => (
                    <ChangelogEntryCard key={entry.version} entry={entry} />
                  ))}
                </>
              )}
            </>
          )}
        </div>
      </div>
    </AppLayout>
  );
}

/** Height (px) above which an entry is collapsed behind a "Read more" toggle. */
const ENTRY_MAX_HEIGHT = 240;

/** Section list with category icons/labels and rendered Markdown items. */
function ChangelogSections({ entry, compact }: { entry: ChangelogEntry; compact: boolean }) {
  return (
    <div className="space-y-3">
      {entry.sections.map((section, sectionIndex) => {
        const style = CATEGORY_STYLES[section.category] ?? CATEGORY_STYLES.Changed;
        const Icon = style.icon;

        return (
          <div key={`${section.category}-${sectionIndex}`} className="space-y-1.5">
            {/* Category header with a visible label — hover tooltips are
                unusable on touch screens, so the text is always rendered. */}
            <div className="flex items-center gap-1.5">
              <Icon className={`size-3.5 shrink-0 ${style.colorClass}`} aria-hidden="true" />
              <span className={`text-[11px] font-semibold uppercase tracking-wide ${style.colorClass}`}>
                {section.category}
              </span>
            </div>

            <ul className="space-y-2 pl-1">
              {section.items.map((item, itemIndex) => (
                <li
                  key={`${section.category}-${itemIndex}`}
                  className={`relative pl-3.5 before:absolute before:left-0 before:top-[0.62em] before:size-1 before:rounded-full before:bg-muted-foreground/40 ${
                    compact ? 'text-sm' : 'text-[15px] sm:text-base'
                  } text-foreground/90`}
                >
                  <ChangelogMarkdown>{item}</ChangelogMarkdown>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Render one changelog item as Markdown.
 *
 * Items routinely contain `**bold**` summaries, `` `code` `` (often long file
 * paths) and links, so they are rendered instead of shown as raw source.
 * `break-words` + `overflow-x-auto` keep long paths readable on narrow screens.
 */
function ChangelogMarkdown({ children }: { children: string }) {
  return (
    <div className="min-w-0 break-words [&>*:first-child]:mt-0 [&>*:last-child]:mb-0">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          p({ children: pChildren }) {
            return <p className="leading-relaxed">{pChildren}</p>;
          },
          strong({ children: sChildren }) {
            return <strong className="font-semibold text-foreground">{sChildren}</strong>;
          },
          em({ children: eChildren }) {
            return <em className="italic">{eChildren}</em>;
          },
          code({ className: langClassName, children: codeChildren }) {
            const match = /language-(\w+)/.exec(langClassName ?? '');
            const lang = match ? match[1] : '';
            const isBlock = Boolean(langClassName);
            const code = String(codeChildren).replace(/\n$/, '');

            if (!isBlock) {
              return (
                <code className="rounded bg-muted px-1 py-0.5 font-mono text-[0.85em] break-all">
                  {codeChildren}
                </code>
              );
            }

            return (
              <span className="my-2 block overflow-hidden rounded-md border bg-muted/40">
                {lang && (
                  <span className="block border-b px-3 py-1 font-mono text-[10px] text-muted-foreground">
                    {lang}
                  </span>
                )}
                <pre className="code-highlight m-0 overflow-x-auto p-3 text-xs leading-relaxed">
                  <code
                    className="font-mono"
                    dangerouslySetInnerHTML={{ __html: highlightCode(code, lang || undefined) }}
                  />
                </pre>
              </span>
            );
          },
          a({ href, children: aChildren }) {
            return (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary underline underline-offset-2 break-words hover:opacity-80"
              >
                {aChildren}
              </a>
            );
          },
          ul({ children: ulChildren }) {
            return <ul className="mt-1.5 ml-1 space-y-1.5">{ulChildren}</ul>;
          },
          ol({ children: olChildren }) {
            return <ol className="mt-1.5 ml-4 list-decimal space-y-1.5">{olChildren}</ol>;
          },
          li({ children: liChildren }) {
            return (
              <li className="relative pl-3.5 leading-relaxed before:absolute before:left-0 before:top-[0.62em] before:size-1 before:rounded-full before:bg-muted-foreground/40">
                {liChildren}
              </li>
            );
          },
          blockquote({ children: bqChildren }) {
            return (
              <blockquote className="my-2 border-l-2 border-muted-foreground/30 pl-3 text-muted-foreground">
                {bqChildren}
              </blockquote>
            );
          },
          hr() {
            return <hr className="my-3 border-border" />;
          },
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}

/** Collapsible body shared by the hero release and the past-release cards. */
function CollapsibleEntryBody({ entry, compact }: { entry: ChangelogEntry; compact: boolean }) {
  const { t } = useTranslation();
  const contentRef = useRef<HTMLDivElement>(null);
  const [overflows, setOverflows] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const measure = useCallback(() => {
    const el = contentRef.current;
    if (el) setOverflows(el.scrollHeight > ENTRY_MAX_HEIGHT);
  }, []);

  useEffect(() => {
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [measure]);

  return (
    <>
      <div className="relative">
        <div
          ref={contentRef}
          style={!expanded && overflows ? { maxHeight: ENTRY_MAX_HEIGHT, overflow: 'hidden' } : undefined}
        >
          <ChangelogSections entry={entry} compact={compact} />
        </div>
        {!expanded && overflows && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-background to-transparent" />
        )}
      </div>

      {overflows && (
        <button
          type="button"
          className="mt-2 w-full py-1 text-sm font-medium text-primary hover:underline"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
        >
          {expanded ? t('changelogShowLess') : t('changelogReadMore')}
        </button>
      )}
    </>
  );
}

/** Hero treatment for the most recent release — no card, version + date. */
function LatestRelease({ entry }: { entry: ChangelogEntry }) {
  return (
    <div className="min-w-0 pb-1 pt-1">
      <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
        <a
          href={`${REPO_URL}/releases/tag/v${entry.version}`}
          target="_blank"
          rel="noopener noreferrer"
          className="text-xl font-bold tracking-tight hover:underline sm:text-2xl"
        >
          v{entry.version}
        </a>
        <a
          href={`${REPO_URL}/releases/tag/v${entry.version}`}
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs text-muted-foreground transition-colors hover:text-foreground"
        >
          {formatDate(entry.date)}
        </a>
      </div>

      <div className="mt-4">
        <CollapsibleEntryBody entry={entry} compact={false} />
      </div>
    </div>
  );
}

/** A single changelog release card with truncation for long entries. */
function ChangelogEntryCard({ entry }: { entry: ChangelogEntry }) {
  return (
    <div className="min-w-0 overflow-hidden rounded-2xl border border-border">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
        <a
          href={`${REPO_URL}/releases/tag/v${entry.version}`}
          target="_blank"
          rel="noopener noreferrer"
          className="text-sm font-semibold hover:underline"
        >
          v{entry.version}
        </a>
        <a
          href={`${REPO_URL}/releases/tag/v${entry.version}`}
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs text-muted-foreground transition-colors hover:text-foreground sm:ml-auto"
        >
          {formatDate(entry.date)}
        </a>
      </div>

      <div className="px-4 pb-3">
        <CollapsibleEntryBody entry={entry} compact />
      </div>
    </div>
  );
}

/** Banner shown at the top of the changelog for untagged (pre-release) builds. */
function PreReleaseBanner({ latestVersion }: { latestVersion: string }) {
  const { t } = useTranslation();

  return (
    <div className="space-y-1.5 rounded-2xl border border-dashed border-amber-500/50 bg-amber-50/50 px-4 py-3 dark:bg-amber-950/20">
      <div className="flex flex-wrap items-center gap-2">
        <FlaskConical className="size-4 shrink-0 text-amber-600 dark:text-amber-400" />
        <span className="text-sm font-medium text-amber-800 dark:text-amber-300">
          {t('changelogPreRelease')}
        </span>
        {commitSha && buildDate && (
          <a
            href={`${REPO_URL}/commit/${commitSha}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[11px] text-amber-600/70 transition-colors hover:text-amber-800 sm:ml-auto dark:text-amber-400/70 dark:hover:text-amber-300"
          >
            {formatDate(buildDate.split('T')[0])}
          </a>
        )}
      </div>
      <p className="text-xs text-amber-700/80 dark:text-amber-400/70">
        {t('changelogPreReleaseHint')}{' '}
        <a
          href={`${REPO_URL}/compare/v${latestVersion}...${commitSha || 'main'}`}
          target="_blank"
          rel="noopener noreferrer"
          className="underline underline-offset-2 transition-colors hover:text-amber-900 dark:hover:text-amber-200"
        >
          {t('changelogViewUnreleased')}
        </a>
      </p>
    </div>
  );
}

function ChangelogSkeleton() {
  return (
    <div className="space-y-4 pt-1">
      {[1, 2].map((i) => (
        <div key={i} className="overflow-hidden rounded-2xl border border-border">
          <div className="flex items-center gap-3 px-4 py-3">
            <Skeleton className="size-4 rounded" />
            <Skeleton className="h-4 w-16" />
            <div className="ml-auto flex items-center gap-1.5">
              <Skeleton className="size-3.5 rounded" />
              <Skeleton className="h-3 w-24" />
            </div>
          </div>
          <div className="space-y-2 px-4 py-3">
            <Skeleton className="h-3 w-20 rounded-full" />
            <Skeleton className="ml-3 h-4 w-full" />
            <Skeleton className="ml-3 h-4 w-4/5" />
            <Skeleton className="ml-3 h-4 w-3/5" />
          </div>
        </div>
      ))}
    </div>
  );
}

export default ChangelogPage;
