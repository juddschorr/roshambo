/**
 * Graph + rule-list highlighting (REQ-GRAPH-003/004/008).
 * Any element with data-node (graph nodes) or data-node-hover (choice buttons, rule names)
 * highlights that object's matchups. Hover and keyboard focus are transient; a tap/click on a
 * graph node pins it until tapping elsewhere.
 */
export function initHighlight(root: HTMLElement): void {
  const arcs = [...root.querySelectorAll<SVGGElement>('.kn-arc')];
  const nodes = [...root.querySelectorAll<SVGGElement>('.kn-node')];
  const rules = [...root.querySelectorAll<HTMLElement>('.kn-rule')];
  const triggers = [...root.querySelectorAll<HTMLElement | SVGElement>('[data-node], [data-node-hover]')];

  let hovered: number | null = null;
  let focused: number | null = null;
  let pinned: number | null = null;

  const indexOf = (el: Element) => Number((el as HTMLElement).dataset.node ?? (el as HTMLElement).dataset.nodeHover);

  function render() {
    const active = hovered ?? focused ?? pinned;
    root.classList.toggle('has-focus', active !== null);
    const beats = new Set<number>();
    const beaten = new Set<number>();
    for (const el of [...arcs, ...rules]) {
      const w = Number(el.dataset.w);
      const l = Number(el.dataset.l);
      const isBeats = active !== null && w === active;
      const isBeaten = active !== null && l === active;
      el.classList.toggle('is-beats', isBeats);
      el.classList.toggle('is-beaten', isBeaten);
      if (isBeats) beats.add(l);
      if (isBeaten) beaten.add(w);
    }
    for (const node of nodes) {
      const i = Number(node.dataset.node);
      node.classList.toggle('is-active', i === active);
      node.classList.toggle('is-beats', beats.has(i));
      node.classList.toggle('is-beaten', beaten.has(i));
    }
  }

  for (const el of triggers) {
    const i = indexOf(el);
    el.addEventListener('pointerenter', (e) => {
      if ((e as PointerEvent).pointerType === 'mouse') {
        hovered = i;
        render();
      }
    });
    el.addEventListener('pointerleave', () => {
      if (hovered === i) {
        hovered = null;
        render();
      }
    });
    el.addEventListener('focus', () => {
      focused = i;
      render();
    });
    el.addEventListener('blur', () => {
      if (focused === i) {
        focused = null;
        render();
      }
    });
  }

  for (const node of nodes) {
    const i = indexOf(node);
    const toggle = () => {
      pinned = pinned === i ? null : i;
      render();
    };
    node.addEventListener('click', toggle);
    node.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggle();
      } else if (e.key === 'Escape') {
        pinned = null;
        (node as unknown as HTMLElement).blur();
        render();
      }
    });
  }

  document.addEventListener('click', (e) => {
    if (pinned !== null && !(e.target as Element).closest?.('.kn-node')) {
      pinned = null;
      render();
    }
  });
}
