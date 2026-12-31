// Le mini tutoriel : « Look », puis « Walk », deux secondes chacun au plus ; puis « Tap » (ou « Click »), qui attend le premier mot du jeu et se pose dessous. Une étape s'en va dès que le geste est fait. Le chrono attend les deux premières. Jamais après « Restart ».
type Rows = string[];
export interface LessonWords { look: string; walk: string; tap: string; click: string }

/** Ce qui se fait passer pour un doigt, une souris, des touches : o le contour, w le plein, d la touche enfoncée. */
const HAND: Rows = ['.....oo.......', '....owwo......', '....owwo......', '....owwo......', '....owwooo....', '....owwowwoo..', '....owwowwowo.', '.oo.owwowwowwo', 'owwoowwwwwwwwo', '.owwowwwwwwwwo', '..owwwwwwwwwwo', '..owwwwwwwwwo.', '...owwwwwwwwo.', '....owwwwwwo..', '....oooooooo..'];
const MOUSE: Rows = ['..ooooooo..', '.owwwowwwo.', 'owwwwowwwwo', 'owwwwowwwwo', 'owwwwowwwwo', 'owwwwowwwwo', 'ooooooooooo', 'owwwwwwwwwo', 'owwwwwwwwwo', 'owwwwwwwwwo', 'owwwwwwwwwo', 'owwwwwwwwwo', '.owwwwwwwo.', '..ooooooo..'];
/** Animations réduites : rien ne glisse, deux flèches disent le sens. */
const SIDES: Rows = ['...oo..................oo...', '..owo..................owo..', '.owwo..................owwo.', 'owwwo..................owwwo', '.owwo..................owwo.', '..owo..................owo..', '...oo..................oo...'];
const TINTS: Record<string, string> = { o: '#0b1f15', w: '#eef2e6', d: '#8fae97' }, PIXEL = 4;
const keys = (down: boolean): Rows => {
  const rows = Array.from({ length: 19 }, () => Array<string>(29).fill('.'));
  const key = (x: number, y: number, pressed: boolean, arrow: [number, number][]) => {
    for (let j = 0; j < 9; j++) for (let i = 0; i < 9; i++) { const [a, b] = [i % 8 === 0, j % 8 === 0]; if (!a || !b) rows[y + j][x + i] = a || b ? 'o' : pressed ? 'd' : 'w'; }
    for (const [i, j] of arrow) rows[y + j][x + i] = 'o';
  };
  key(10, 0, down, [[4, 3], [3, 4], [4, 4], [5, 4]]); key(0, 10, false, [[3, 4], [4, 3], [4, 4], [4, 5]]); key(10, 10, false, [[4, 5], [3, 4], [4, 4], [5, 4]]); key(20, 10, false, [[5, 4], [4, 3], [4, 4], [4, 5]]);
  return rows.map((r) => r.join(''));
};

/** Avant la première étape, puis la fin de chacune, en secondes ; le fondu ; combien « Tap » se montre en tout. */
const WAIT = 0.3, UNTIL = [2.1, 4], FADE = 0.14, TAP = 5;
/** De combien il faut tourner la vue (en radians), et marcher (en mètres), pour que le geste compte. */
const TURNED = 0.3, WALKED = 0.3;
const swing = (t: number, long: number) => { const u = (t / long) % 1, k = u < 0.5 ? u * 2 : 2 - u * 2; return k * k * (3 - 2 * k); };

export const buildLesson = ({ box, pad, stick, act, words, touch, calm }: { box: HTMLElement; pad: HTMLElement; stick: HTMLElement; act: HTMLElement; words: LessonWords; touch: boolean; calm: boolean }) => {
  const draw = (rows: Rows) => {
    const c = Object.assign(document.createElement('canvas'), { width: rows[0].length, height: rows.length }), pen = c.getContext('2d')!;
    rows.forEach((row, y) => [...row].forEach((v, x) => { if (v !== '.') { pen.fillStyle = TINTS[v]; pen.fillRect(x, y, 1, 1); } }));
    c.style.width = `${c.width * PIXEL}px`; c.style.height = `${c.height * PIXEL}px`; box.append(c); return c;
  };
  const tool = draw(touch ? HAND : MOUSE), [up, down] = touch ? [undefined, undefined] : [draw(keys(false)), draw(keys(true))], sides = calm ? draw(SIDES) : undefined, label = box.appendChild(document.createElement('p')), all = [tool, up, down, sides, label];
  const at = (e: HTMLElement | undefined, x: number, y: number) => { if (e) { e.style.transform = `translate(${Math.round(x / PIXEL) * PIXEL}px, ${Math.round(y / PIXEL) * PIXEL}px)`; e.style.visibility = 'visible'; } };
  label.style.width = 'max-content';
  const say = (text: string, x: number, y: number) => { if (label.textContent !== text) label.textContent = text; at(label, x - label.offsetWidth / 2, y - 14); };
  /** 0 « Look », 1 « Walk », 2 « Tap », 3 fini. `show` : ce qu'on montre, qui suit avec un fondu. */
  let t = 0, turned = 0, walked = 0, shown = 0, phase = 0, show = -1, light = 0, over = false, nudged = false;
  const tapped = () => { over = true; };
  const self = {
    /** Le chrono attend. */
    get waiting() { return !over && t < UNTIL[1] && (turned < TURNED || walked < WALKED); },
    get state() { return { t: +t.toFixed(2), show, light: +light.toFixed(2), over, shown: +shown.toFixed(2) }; },
    looked: (much: number) => { if (t > 0) turned += Math.abs(much); }, walked: (far: number) => { walked += far; }, tapped,
    /** On lit, on part, ou le téléphone est en main : les deux premières étapes s'arrêtent là. */
    skip: () => { t = Math.max(t, UNTIL[1]); },
    /** `word` : un mot utile est à l'écran. */
    live: (dt: number, word: boolean, hidden: boolean) => {
      if (over && !light) { if (!box.hidden) box.hidden = true; return; }
      t += dt; if (turned >= TURNED && t < UNTIL[0]) t = UNTIL[0]; // le geste est fait : la suite tout de suite
      const goal = over || hidden ? -1 : word ? 2 : t < WAIT || t >= UNTIL[1] ? -1 : t < UNTIL[0] ? 0 : walked < WALKED ? 1 : turned < TURNED ? 0 : -1;
      if (goal !== show) { light = Math.max(0, light - dt / FADE); if (!light) { show = goal; phase = 0; } } else if (goal >= 0) light = Math.min(1, light + dt / FADE);
      phase += dt; if (show === 2 && goal === 2) { shown += dt; if (shown > TAP) over = true; }
      const { width: W, height: H } = box.getBoundingClientRect(); box.style.opacity = String(0.9 * light); for (const e of all) if (e) e.style.visibility = 'hidden';
      if (nudged && show !== 1) { nudged = false; stick.style.transform = ''; }
      if (!light) return;
      if (show === 0) {
        const x = touch ? W * 0.72 : W / 2, y = touch ? H * 0.66 : H * 0.62, k = calm ? 0 : swing(phase, 0.95) - 0.5;
        at(tool, x - (touch ? 24 : 22) + k * (touch ? 96 : 130), y); say(words.look, x, y - 40); at(sides, x - 56, y + 14);
      } else if (show === 1) {
        const k = calm ? 1 : swing(phase, 0.8);
        if (touch) {
          const r = pad.getBoundingClientRect(), o = box.getBoundingClientRect(), x = r.left - o.left + r.width / 2, y = r.top - o.top;
          at(tool, x - 24, y + r.height / 2 - 6 - k * 34); say(words.walk, x, y - 24); if (walked < 0.05) { nudged = true; stick.style.transform = `translate(0px, ${-Math.round((k * 34) / 4) * 4}px)`; }
        } else { at(k > 0.5 ? down : up, W / 2 - 58, H * 0.62); say(words.walk, W / 2, H * 0.62 - 40); }
      } else if (show === 2) {
        const r = act.getBoundingClientRect(), o = box.getBoundingClientRect(), x = r.left - o.left + r.width / 2, y = r.bottom - o.top, press = !calm && swing(phase, 0.55) > 0.5 ? 4 : 0;
        if (touch) { at(tool, x - 24, y - 8 + press); say(words.tap, x + 4, y + 74); } else { say(words.click, x, y + 14); at(tool, x - 22, y + 34 + press); }
      }
    }
  };
  return self;
};
export type Lesson = ReturnType<typeof buildLesson>;
