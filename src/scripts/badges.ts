/** Replace artwork that fails to load with a text badge (REQ-ASSET-002). */
export function textBadge(name: string): HTMLElement {
  const span = document.createElement('span');
  span.className =
    'inline-block rounded-lg border-2 border-slate-900 bg-white px-3 py-2 text-center text-sm font-semibold tracking-tight text-slate-900 dark:border-slate-100 dark:bg-slate-900 dark:text-slate-100';
  span.textContent = name;
  return span;
}

export function initImageFallbacks(root: ParentNode): void {
  for (const img of root.querySelectorAll<HTMLImageElement>('img[data-art]')) {
    const swap = () => {
      const badge = img.closest('[data-badge]');
      if (badge) badge.replaceChildren(textBadge(img.alt));
    };
    if (img.complete && img.naturalWidth === 0) swap();
    else img.addEventListener('error', swap, { once: true });
  }
}
