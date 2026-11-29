/** Category types from Keep a Changelog format. */
type ChangelogCategory = 'Added' | 'Changed' | 'Deprecated' | 'Removed' | 'Fixed' | 'Security';

/** A single version entry in the changelog. */
interface ChangelogEntry {
  version: string;
  date: string;
  sections: {
    category: ChangelogCategory;
    items: string[];
  }[];
}

/**
 * Apply basic typographic transformations to a changelog item string.
 *
 * Only dashes are normalised — the rest of the string is kept as Markdown
 * (`**bold**`, `` `code` ``, `[links](…)`) so the page can render it properly.
 * Nothing may be inserted inside inline-code spans, which is why there is no
 * orphan-prevention non-breaking space.
 */
function prettify(text: string): string {
  return text
    .replace(/ -- /g, ' \u2014 ')          // space-dash-dash-space → em dash
    .replace(/(\w)--(\w)/g, '$1\u2013$2'); // word--word → en dash
}

/** Indentation width (in spaces) of a line, used to detect nested bullets. */
function indentOf(line: string): number {
  const match = line.match(/^(\s*)/);
  return match ? match[1].replace(/\t/g, '  ').length : 0;
}

/**
 * Parse a Keep a Changelog formatted markdown string into structured data.
 *
 * Nested bullets and continuation paragraphs are folded into their parent
 * item's Markdown text (indented), so the renderer can show them as a proper
 * sub-list instead of loose list items that begin with a literal "- ".
 *
 * @see https://keepachangelog.com/
 */
function parseChangelog(markdown: string): ChangelogEntry[] {
  const entries: ChangelogEntry[] = [];
  let current: ChangelogEntry | null = null;

  /** The item currently accepting continuations, plus its indent. */
  let lastItem: { section: { items: string[] }; index: number; indent: number } | null = null;

  const pushItem = (text: string, indent: number) => {
    if (!current) return;
    const section = current.sections[current.sections.length - 1];
    if (section) {
      section.items.push(prettify(text));
      lastItem = { section, index: section.items.length - 1, indent };
    } else {
      // Item without a category heading — treat as "Changed"
      current.sections.push({ category: 'Changed', items: [prettify(text)] });
      lastItem = {
        section: current.sections[current.sections.length - 1],
        index: 0,
        indent,
      };
    }
  };

  const appendToLastItem = (text: string, asSubBullet: boolean) => {
    if (!lastItem) return;
    const { section, index } = lastItem;
    const prefix = asSubBullet ? '\n  - ' : ' ';
    section.items[index] = section.items[index] + prefix + text;
  };

  for (const rawLine of markdown.split('\n')) {
    // Version heading: ## [X.Y.Z] - YYYY-MM-DD (tolerate a "v" prefix)
    const versionMatch = rawLine.match(/^##\s+\[?v?([^\]\s]+)\]?\s*-\s*(.+)$/);
    if (versionMatch) {
      current = { version: versionMatch[1], date: versionMatch[2].trim(), sections: [] };
      entries.push(current);
      lastItem = null;
      continue;
    }

    // Category heading: ### Added, ### Changed, etc.
    const categoryMatch = rawLine.match(/^###\s+(.+)$/);
    if (categoryMatch && current) {
      const category = categoryMatch[1].trim() as ChangelogCategory;
      current.sections.push({ category, items: [] });
      lastItem = null;
      continue;
    }

    // Skip document title and any higher-level headings.
    if (/^#{1,2}\s/.test(rawLine)) {
      continue;
    }

    // List item, possibly nested. `- ` and `* ` are both common.
    const itemMatch = rawLine.match(/^(\s*)[-*]\s+(.+)$/);
    if (itemMatch && current) {
      const indent = indentOf(rawLine);
      const text = itemMatch[2];

      if (indent >= 2 && lastItem && indent > lastItem.indent) {
        // Nested bullet → becomes an indented sub-bullet of the previous item.
        appendToLastItem(text, true);
      } else {
        pushItem(text, indent);
      }
      continue;
    }

    // Continuation text (indented, or a wrapped paragraph) belongs to the
    // previous item rather than becoming a bogus list entry.
    const trimmed = rawLine.trim();
    if (trimmed && current) {
      if (lastItem && indentOf(rawLine) > 0) {
        appendToLastItem(prettify(trimmed), false);
      } else if (!lastItem) {
        // Freeform text under a version heading with no category yet.
        pushItem(trimmed, 0);
      } else {
        appendToLastItem(prettify(trimmed), false);
      }
    }
  }

  return entries;
}

/**
 * Strip inline Markdown so a changelog item can be used as plain text
 * (e.g. in a compact toast notification).
 */
function changelogItemToPlainText(item: string): string {
  return item
    .split('\n')[0]
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1') // links → label
    .replace(/[*_`~]+/g, '')                 // emphasis / code markers
    .trim();
}

export { parseChangelog, changelogItemToPlainText };
export type { ChangelogEntry, ChangelogCategory };
