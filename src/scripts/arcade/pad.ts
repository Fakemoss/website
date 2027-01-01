// Les touches : le stick et les boutons de la console sous le pouce, le clavier, ou une vraie manette.
import { KEY } from './fight';
const CODES: Record<string, number> = { ArrowLeft: KEY.left, ArrowRight: KEY.right, ArrowUp: KEY.up, ArrowDown: KEY.down, KeyA: KEY.left, KeyD: KEY.right, KeyW: KEY.up, KeyS: KEY.down, KeyX: KEY.light, KeyC: KEY.heavy, KeyV: KEY.special, KeyJ: KEY.light, KeyK: KEY.heavy, KeyL: KEY.special, Space: KEY.special | KEY.heavy };
export const buildPad = (stick: HTMLElement, buttons: HTMLElement, signal: AbortSignal) => {
  const held = new Set<string>(), knob = stick.firstElementChild as HTMLElement, fingers = new Map<number, number>(); let way = 0, thumb = -1;
  const lean = (e: PointerEvent) => {
    const r = stick.getBoundingClientRect(), x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2, far = Math.hypot(x, y), size = r.width / 2;
    way = 0;
    if (far > size * 0.24) { const a = Math.atan2(-y, x), c = Math.cos(a), s = Math.sin(a); if (c > 0.42) way |= KEY.right; if (c < -0.42) way |= KEY.left; if (s > 0.55) way |= KEY.up; if (s < -0.5) way |= KEY.down; }
    const k = Math.min(1, (size * 0.55) / Math.max(1, far)); knob.style.transform = `translate(${x * k}px, ${y * k}px)`;
  };
  stick.addEventListener('pointerdown', (e) => { thumb = e.pointerId; stick.setPointerCapture(thumb); lean(e); e.preventDefault(); }, { signal });
  stick.addEventListener('pointermove', (e) => { if (e.pointerId === thumb) lean(e); }, { signal });
  const loose = (e: PointerEvent) => { if (e.pointerId === thumb) { thumb = -1; way = 0; knob.style.transform = ''; } };
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) stick.addEventListener(n, loose, { signal });
  // le pouce peut glisser d'un bouton à l'autre, ou en couvrir deux
  const over = (e: PointerEvent) => {
    let k = 0; const wide = Math.max(10, (e.width || 0) / 2.6);
    for (const b of buttons.children as HTMLCollectionOf<HTMLElement>) { const r = b.getBoundingClientRect(); if (!r.width) continue; const dx = e.clientX - r.left - r.width / 2, dy = e.clientY - r.top - r.height / 2; if (Math.hypot(dx, dy) < r.width / 2 + Math.min(16, wide)) k |= +(b.dataset.key ?? 0); }
    if (k & KEY.special && k & KEY.heavy && !(e.target as HTMLElement).closest?.('[data-super]')) { const near = [...buttons.children].map((b) => b as HTMLElement).filter((b) => b.getBoundingClientRect().width).sort((a, b) => { const f = (q: HTMLElement) => { const r = q.getBoundingClientRect(); return Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2); }; return f(a) - f(b); })[0]; if (near.dataset.super !== undefined) k = +near.dataset.key!; }
    fingers.set(e.pointerId, k); show();
  };
  const show = () => { const all = [...fingers.values()].reduce((a, b) => a | b, 0); for (const b of buttons.children as HTMLCollectionOf<HTMLElement>) b.classList.toggle('on', (all & +(b.dataset.key ?? 0)) === +(b.dataset.key ?? 0) && !!all); };
  buttons.addEventListener('pointerdown', (e) => { e.preventDefault(); buttons.setPointerCapture(e.pointerId); over(e); }, { signal });
  buttons.addEventListener('pointermove', (e) => { if (fingers.has(e.pointerId)) over(e); }, { signal });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) buttons.addEventListener(n, (e) => { fingers.delete(e.pointerId); show(); }, { signal });
  const clear = () => { held.clear(); fingers.clear(); way = 0; thumb = -1; knob.style.transform = ''; show(); };
  addEventListener('blur', clear, { signal });
  const real = () => {
    let k = 0;
    for (const g of navigator.getGamepads?.() ?? []) if (g?.connected) { const [x = 0, y = 0] = g.axes, b = (i: number) => !!g.buttons[i]?.pressed; if (x < -0.45 || b(14)) k |= KEY.left; if (x > 0.45 || b(15)) k |= KEY.right; if (y < -0.55 || b(12)) k |= KEY.up; if (y > 0.5 || b(13)) k |= KEY.down; if (b(2)) k |= KEY.light; if (b(3) || b(1)) k |= KEY.heavy; if (b(0)) k |= KEY.special; if (b(5) || b(7)) k |= KEY.special | KEY.heavy; }
    return k;
  };
  return {
    down: (code: string) => { if (!(code in CODES)) return false; held.add(code); return true; }, up: (code: string) => held.delete(code), clear,
    now: () => { let k = way | real(); for (const c of held) k |= CODES[c]; for (const v of fingers.values()) k |= v; return k; }
  };
};
