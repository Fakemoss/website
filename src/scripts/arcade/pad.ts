// Les touches : le stick et les boutons de la console sous le pouce, le clavier, ou une vraie manette.
import { KEY } from './fight';
const CODES: Record<string, number> = { ArrowLeft: KEY.left, ArrowRight: KEY.right, ArrowUp: KEY.up, ArrowDown: KEY.down, KeyA: KEY.left, KeyD: KEY.right, KeyW: KEY.up, KeyS: KEY.down, Space: KEY.up, KeyX: KEY.attack, KeyC: KEY.skill, KeyV: KEY.ultimate, KeyJ: KEY.attack, KeyK: KEY.skill, KeyL: KEY.ultimate };
export const buildPad = (stick: HTMLElement, buttons: HTMLElement, signal: AbortSignal) => {
  const held = new Set<string>(), knob = stick.firstElementChild as HTMLElement, fingers = new Map<number, number>(); let way = 0, thumb = -1;
  const lean = (e: PointerEvent) => {
    const r = stick.getBoundingClientRect(), x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2, far = Math.hypot(x, y), size = r.width / 2;
    way = 0;
    if (far > size * 0.24) { const a = Math.atan2(-y, x), c = Math.cos(a), s = Math.sin(a); if (c > 0.42) way |= KEY.right; if (c < -0.42) way |= KEY.left; if (s < -0.5) way |= KEY.down; }
    const k = Math.min(1, (size * 0.55) / Math.max(1, far)); knob.style.transform = `translate(${x * k}px, ${y * k}px)`;
  };
  stick.addEventListener('pointerdown', (e) => { thumb = e.pointerId; stick.setPointerCapture(thumb); lean(e); e.preventDefault(); }, { signal });
  stick.addEventListener('pointermove', (e) => { if (e.pointerId === thumb) lean(e); }, { signal });
  const loose = (e: PointerEvent) => { if (e.pointerId === thumb) { thumb = -1; way = 0; knob.style.transform = ''; } };
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) stick.addEventListener(n, loose, { signal });
  // le pouce peut glisser d'un bouton à l'autre : c'est le plus proche qui compte
  const over = (e: PointerEvent) => {
    let k = 0, best = 20;
    for (const b of buttons.children as HTMLCollectionOf<HTMLElement>) { const r = b.getBoundingClientRect(), d = Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2) - r.width / 2; if (d < best) { best = d; k = +(b.dataset.key ?? 0); } }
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
    for (const g of navigator.getGamepads?.() ?? []) if (g?.connected) { const [x = 0, y = 0] = g.axes, b = (i: number) => !!g.buttons[i]?.pressed; if (x < -0.45 || b(14)) k |= KEY.left; if (x > 0.45 || b(15)) k |= KEY.right; if (y < -0.55 || b(12)) k |= KEY.up; if (y > 0.5 || b(13)) k |= KEY.down; if (b(0)) k |= KEY.up; if (b(2)) k |= KEY.attack; if (b(1)) k |= KEY.skill; if (b(3)) k |= KEY.ultimate; if (b(5) || b(7)) k |= KEY.ultimate; }
    return k;
  };
  return {
    down: (code: string) => { if (!(code in CODES)) return false; held.add(code); return true; }, up: (code: string) => held.delete(code), clear,
    now: () => { let k = way | real(); for (const c of held) k |= CODES[c]; for (const v of fingers.values()) k |= v; return k; }
  };
};
