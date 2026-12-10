/** Stats page renderer (REQ-STAT-005..010). Builds DOM with textContent only. */
import { describe } from '../lib/resolve.ts';
import { formatRate, gameStats, overallStats, type GameStats, type Tally } from '../lib/stats.ts';
import { clearRounds, loadRounds, type KeyValueStore } from '../lib/transcript.ts';
import type { Game } from '../lib/validate.ts';

type Child = Node | string | null | undefined | false;

function h(tag: string, attrs: Record<string, string> = {}, ...children: Child[]): HTMLElement {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') el.className = v;
    else el.setAttribute(k, v);
  }
  for (const c of children) if (c !== null && c !== undefined && c !== false) el.append(c);
  return el;
}

function storage(): KeyValueStore | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

const BTN =
  'rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800';
const DANGER = 'rounded-lg bg-rose-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-rose-700';

/** In-page two-step confirmation (REQ-STAT-010). */
function confirmButton(label: string, confirmLabel: string, onConfirm: () => void): HTMLElement {
  const wrap = h('span', { class: 'inline-flex items-center gap-2' });
  const showIdle = () => {
    const btn = h('button', { type: 'button', class: BTN }, label);
    btn.addEventListener('click', showConfirm);
    wrap.replaceChildren(btn);
  };
  const showConfirm = () => {
    const yes = h('button', { type: 'button', class: DANGER }, confirmLabel);
    const no = h('button', { type: 'button', class: BTN }, 'Cancel');
    yes.addEventListener('click', onConfirm);
    no.addEventListener('click', () => {
      showIdle();
      (wrap.querySelector('button') as HTMLElement | null)?.focus();
    });
    wrap.replaceChildren(h('span', { class: 'text-sm' }, 'Are you sure?'), yes, no);
    yes.focus();
  };
  showIdle();
  return wrap;
}

function tile(label: string, value: string): HTMLElement {
  return h(
    'div',
    { class: 'rounded-xl border border-slate-200 p-4 dark:border-slate-800' },
    h('dt', { class: 'text-xs font-semibold tracking-wide text-slate-500 uppercase' }, label),
    h('dd', { class: 'mt-1 text-2xl font-bold tabular-nums' }, value),
  );
}

function tallyTiles(t: Tally): HTMLElement {
  return h(
    'dl',
    { class: 'grid grid-cols-2 gap-3 sm:grid-cols-5' },
    tile('Rounds', String(t.rounds)),
    tile('Wins', String(t.wins)),
    tile('Losses', String(t.losses)),
    tile('Ties', String(t.ties)),
    tile('Win rate', formatRate(t.winRate)),
  );
}

function optionTable(s: GameStats): HTMLElement {
  const name = (i: number | null) => (i === null ? '—' : s.game.objects[i]!.name);
  const th = (t: string, cls = '') => h('th', { scope: 'col', class: `px-3 py-2 font-semibold ${cls}` }, t);
  const td = (t: string, cls = '') => h('td', { class: `px-3 py-2 ${cls}` }, t);
  const num = 'text-right tabular-nums';
  return h(
    'div',
    { class: 'overflow-x-auto' },
    h(
      'table',
      { class: 'w-full min-w-xl text-left text-sm' },
      h(
        'thead',
        { class: 'border-b border-slate-200 text-slate-500 dark:border-slate-800' },
        h(
          'tr',
          {},
          th('When you played'),
          th('Played', num),
          th('W', num),
          th('L', num),
          th('T', num),
          th('Win rate', num),
          th('Nemesis'),
          th('Prey'),
        ),
      ),
      h(
        'tbody',
        { class: 'divide-y divide-slate-100 dark:divide-slate-900' },
        ...s.options.map((o) =>
          h(
            'tr',
            {},
            h('th', { scope: 'row', class: 'px-3 py-2 font-medium' }, name(o.object)),
            td(String(o.rounds), num),
            td(String(o.wins), num),
            td(String(o.losses), num),
            td(String(o.ties), num),
            td(formatRate(o.winRate), `${num} font-semibold`),
            td(name(o.nemesis), 'text-rose-600'),
            td(name(o.prey), 'text-emerald-600'),
          ),
        ),
      ),
    ),
  );
}

function transcript(s: GameStats, rounds: ReturnType<typeof loadRounds>): HTMLElement {
  const items = rounds
    .map((r, i) => ({ r, i }))
    .reverse()
    .map(({ r, i }) => {
      const d = describe(s.game, r.player, r.computer);
      const color = r.outcome === 'win' ? 'text-emerald-600' : r.outcome === 'loss' ? 'text-rose-600' : 'text-slate-500';
      return h(
        'li',
        { class: 'flex gap-3' },
        h('span', { class: 'w-10 shrink-0 text-right text-slate-400 tabular-nums' }, `#${i + 1}`),
        h(
          'span',
          {},
          `You ${s.game.objects[r.player]!.name} vs ${s.game.objects[r.computer]!.name}: `,
          h('span', { class: color }, d.sentence),
        ),
      );
    });
  return h(
    'details',
    { class: 'rounded-xl border border-slate-200 dark:border-slate-800' },
    h('summary', { class: 'cursor-pointer px-4 py-3 text-sm font-semibold' }, `Recent rounds (${rounds.length}, newest first)`),
    h('ol', { class: 'max-h-80 space-y-1 overflow-y-auto px-4 pb-4 text-sm' }, ...items),
  );
}

(function init() {
  const container = document.querySelector<HTMLElement>('[data-stats]');
  const resetAll = document.querySelector<HTMLElement>('[data-reset-all]');
  const dataEl = document.getElementById('games-data');
  if (!container || !resetAll || !dataEl?.textContent) return;
  const games = JSON.parse(dataEl.textContent) as Game[];
  const store = storage();

  function render() {
    const per = games.map((g) => {
      const rounds = loadRounds(store, g);
      return { rounds, stats: gameStats(g, rounds) };
    });
    const overall = overallStats(per.map((p) => p.stats));

    resetAll!.replaceChildren(
      overall.rounds > 0
        ? confirmButton('Reset all stats', 'Reset everything', () => {
            for (const g of games) clearRounds(store, g);
            render();
          })
        : '',
    );

    const sections: HTMLElement[] = [
      h(
        'section',
        { 'aria-labelledby': 'overall-heading', class: 'space-y-3' },
        h('h2', { id: 'overall-heading', class: 'text-xl font-semibold' }, 'Overall'),
        tallyTiles(overall),
        !store && h('p', { class: 'text-sm text-amber-700' }, 'Browser storage is unavailable, so rounds are not being saved.'),
      ),
    ];

    for (const { rounds, stats: s } of per) {
      const g = s.game;
      const nm = (i: number | null) => (i === null ? '—' : g.objects[i]!.name);
      sections.push(
        h(
          'section',
          { 'aria-labelledby': `h-${g.slug}`, class: 'space-y-4 border-t border-slate-200 pt-8 dark:border-slate-800' },
          h(
            'div',
            { class: 'flex flex-wrap items-baseline justify-between gap-3' },
            h(
              'h2',
              { id: `h-${g.slug}`, class: 'text-xl font-semibold' },
              h('a', { href: `/play/${g.slug}/`, class: 'underline-offset-4 hover:underline' }, g.title),
              h('span', { class: 'ml-2 text-sm font-normal text-slate-500' }, `n = ${g.n}`),
            ),
            s.rounds > 0 &&
              confirmButton('Reset', `Reset ${g.title}`, () => {
                clearRounds(store, g);
                render();
              }),
          ),
          s.rounds === 0
            ? h('p', { class: 'text-sm text-slate-500' }, 'No rounds played yet.')
            : h(
                'div',
                { class: 'space-y-4' },
                tallyTiles(s),
                h(
                  'p',
                  { class: 'text-sm' },
                  'Overall nemesis: ',
                  h('strong', { class: 'text-rose-600' }, nm(s.nemesis)),
                  ' · Overall prey: ',
                  h('strong', { class: 'text-emerald-600' }, nm(s.prey)),
                ),
                optionTable(s),
                transcript(s, rounds),
              ),
        ),
      );
    }
    container!.replaceChildren(...sections);
  }

  render();
})();
