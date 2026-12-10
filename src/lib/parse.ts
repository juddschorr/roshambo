/**
 * Markdown game-definition parser (REQ-DATA-001..004).
 *
 * Blocks are separated by horizontal-rule lines (`---`, `***`, `___`). Each block has an
 * optional `# Title`, an optional `id: <slug>` line, a `## Objects` list and a
 * `## Hierarchy` table with Winner / Verb / Loser columns (any column order).
 * The parser is deliberately tolerant; structural problems are reported in `errors`
 * and judged by the validator.
 */

export interface RawRule {
  winner: string;
  verb: string;
  loser: string;
  /** 1-based line number in the source file, for diagnostics. */
  line: number;
}

export interface RawGame {
  /** 0-based position of the block in the source file. */
  order: number;
  /** 1-based line number where the block starts. */
  line: number;
  /** Title from `# ...`, or null if absent/blank. */
  title: string | null;
  /** Explicit `id: ...` value, or null. */
  id: string | null;
  objects: string[];
  rules: RawRule[];
  errors: string[];
}

const HR = /^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/;
const H1 = /^\s{0,3}#(?!#)\s*(.*?)\s*#*\s*$/;
const H2 = /^\s{0,3}##(?!#)\s*(.*?)\s*#*\s*$/;
const ID_LINE = /^\s*id\s*:\s*(.*?)\s*$/i;
const LIST_ITEM = /^\s*(?:[-*+]|\d+[.)])\s+(.*?)\s*$/;
const TABLE_ROW = /^\s*\|(.*)\|\s*$/;

interface Line {
  text: string;
  no: number;
}

export function splitBlocks(source: string): Line[][] {
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  const blocks: Line[][] = [];
  let current: Line[] = [];
  lines.forEach((text, i) => {
    if (HR.test(text)) {
      blocks.push(current);
      current = [];
    } else {
      current.push({ text, no: i + 1 });
    }
  });
  blocks.push(current);
  return blocks.filter((b) => b.some((l) => l.text.trim() !== ''));
}

function splitCells(row: string): string[] {
  const inner = row.trim().replace(/^\|/, '').replace(/\|$/, '');
  return inner.split('|').map((c) => c.trim());
}

/** Strip simple inline emphasis/code markers so "**Rock**" matches "Rock". */
function cleanInline(text: string): string {
  return text.replace(/[*_`]/g, '').trim();
}

export function parseBlock(lines: Line[], order: number): RawGame {
  const game: RawGame = {
    order,
    line: lines[0]?.no ?? 0,
    title: null,
    id: null,
    objects: [],
    rules: [],
    errors: [],
  };

  let section: 'none' | 'objects' | 'hierarchy' | 'other' = 'none';
  let sawObjects = false;
  let sawHierarchy = false;
  let columns: { winner: number; verb: number; loser: number } | null = null;

  for (const { text, no } of lines) {
    if (text.trim() === '') continue;

    const h2 = H2.exec(text);
    if (h2) {
      const name = cleanInline(h2[1] ?? '').toLowerCase();
      if (name === 'objects') {
        section = 'objects';
        sawObjects = true;
      } else if (name === 'hierarchy') {
        section = 'hierarchy';
        sawHierarchy = true;
        columns = null;
      } else {
        section = 'other';
      }
      continue;
    }

    const h1 = H1.exec(text);
    if (h1) {
      const title = cleanInline(h1[1] ?? '');
      game.title = title === '' ? null : title;
      continue;
    }

    if (section === 'none') {
      const id = ID_LINE.exec(text);
      if (id) game.id = (id[1] ?? '').trim() || null;
      continue;
    }

    if (section === 'objects') {
      const item = LIST_ITEM.exec(text);
      if (item) game.objects.push(cleanInline(item[1] ?? ''));
      else game.errors.push(`Line ${no}: expected a list item under "## Objects".`);
      continue;
    }

    if (section === 'hierarchy') {
      if (!TABLE_ROW.test(text)) {
        game.errors.push(`Line ${no}: expected a table row under "## Hierarchy".`);
        continue;
      }
      const rawCells = splitCells(text);
      if (rawCells.every((c) => /^:?-+:?$/.test(c))) continue;
      const cells = rawCells.map(cleanInline);
      if (!columns) {
        const lower = cells.map((c) => c.toLowerCase());
        const winner = lower.indexOf('winner');
        const verb = lower.indexOf('verb');
        const loser = lower.indexOf('loser');
        if (winner === -1 || verb === -1 || loser === -1) {
          game.errors.push(`Line ${no}: hierarchy table header must have Winner, Verb and Loser columns.`);
          section = 'other';
          continue;
        }
        columns = { winner, verb, loser };
        continue;
      }
      game.rules.push({
        winner: cells[columns.winner] ?? '',
        verb: cells[columns.verb] ?? '',
        loser: cells[columns.loser] ?? '',
        line: no,
      });
    }
  }

  if (!sawObjects) game.errors.push('Missing "## Objects" section.');
  if (!sawHierarchy) game.errors.push('Missing "## Hierarchy" section.');
  else if (!columns && !game.errors.some((e) => e.includes('header'))) {
    game.errors.push('"## Hierarchy" section has no table.');
  }
  return game;
}

export function parseGames(source: string): RawGame[] {
  return splitBlocks(source).map((lines, i) => parseBlock(lines, i));
}
