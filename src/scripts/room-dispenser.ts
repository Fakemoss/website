// Les deux distributeurs gratuits, sur le mur nu entre la porte du club et le texte de l'œuvre : préservatifs, et protections périodiques. « Take » : le bouton tourne, un article tombe dans le bac et finit dans la poche. Trois de chaque ; ensuite il ne donne plus rien : les autres, qu'on voit derrière la vitre, sont pour le joueur suivant.
import { BoxGeometry, BufferAttribute, type BufferGeometry, CanvasTexture, CircleGeometry, Color, CylinderGeometry, DoubleSide, Group, Matrix4, Mesh, MeshBasicMaterial, NearestFilter, PlaneGeometry, SRGBColorSpace, TorusGeometry, Vector3 } from 'three';
import { EYE, ROOM } from './room-map';
import type { Body, Noise, Spot } from './room-tasks';

type V = [number, number, number];
/** Combien on peut en prendre, et combien il y en a. */
const EACH = 3, STOCK = 9;
const WIDE = 0.46, TALL = 0.64, DEEP = 0.15, LOW = 1.06;
/** Où ils sont, le long du mur. */
const PLACES = { condoms: 1.3, period: 0.7 };
/** Le bouton tourne, l'article tombe, on le regarde, il va dans la poche. */
const TURN = 0.4, FALL = 0.7, REST = 1.05, POCKET = 1.95;
const soft = (x: number) => { const u = Math.max(0, Math.min(1, x)); return u * u * (3 - 2 * u); };

/** Les lettres des étiquettes, en 5 × 7. */
const GLYPHS: Record<string, string> = {
  C: '01110100011000010000100001000101110', D: '11110100011000110001100011000111110', E: '11111100001000011110100001000011111', F: '11111100001000011110100001000010000', I: '01110001000010000100001000010001110', M: '10001110111010110101100011000110001',
  N: '10001110011010110011100011000110001', O: '01110100011000110001100011000101110', P: '11110100011000111110100001000010000', R: '11110100011000111110101001001010001', S: '01111100001000001110000010000111110', T: '11111001000010000100001000010000100'
};
const label = (lines: string[], paper: string, ink: string) => {
  const board = Object.assign(document.createElement('canvas'), { width: 48, height: 40 }), pen = board.getContext('2d')!;
  pen.fillStyle = paper; pen.fillRect(0, 0, 48, 40); pen.fillStyle = ink;
  const high = lines.length * 7 + (lines.length - 1) * 4; let y = Math.round((40 - high) / 2);
  for (const line of lines) { let x = Math.round((48 - line.length * 6 + 1) / 2); for (const letter of line) { [...GLYPHS[letter]].forEach((on, i) => { if (on === '1') pen.fillRect(x + (i % 5), y + Math.floor(i / 5), 1, 1); }); x += 6; } y += 11; }
  // l'usure : les coins écaillés, quelques rayures et de la crasse
  pen.fillStyle = '#5a645d'; for (const [x, y, w, h] of [[0, 0, 3, 1], [0, 1, 1, 2], [45, 39, 3, 1], [47, 37, 1, 2], [46, 0, 2, 1], [9, 39, 4, 1]]) pen.fillRect(x, y, w, h);
  for (let i = 0; i < 90; i++) { const [x, y] = [(i * 37) % 48, (i * i * 7 + i * 13) % 40]; pen.fillStyle = i % 3 ? 'rgba(20,28,16,.13)' : 'rgba(255,255,240,.08)'; pen.fillRect(x, y, 1 + (i % 4), 1); }
  return Object.assign(new CanvasTexture(board), { magFilter: NearestFilter, colorSpace: SRGBColorSpace });
};

export const buildDispensers = (group: Group, light: (at: V, normal: V) => V) => {
  const self = {
    noise: (() => {}) as (what: Noise, loud?: number) => void,
    /** On en redemande une fois servi. */
    enough: () => {},
    spots: (me: Body): Spot[] => me.z > 1.96 ? [] : all.flatMap((one) => one.spots()),
    live: (dt: number, me: Body, calm: boolean) => { for (const one of all) one.live(dt, me, calm); },
    get taken() { return all.map((one) => one.taken); }
  };

  const build = (kind: keyof typeof PLACES) => {
    const mid = PLACES[kind], rubber = kind === 'condoms';
    // x : vers la droite quand on lui fait face ; y : la hauteur ; z : vers la pièce
    const holder = new Group(), basis = new Matrix4().makeBasis(new Vector3(0, 0, -1), new Vector3(0, 1, 0), new Vector3(-1, 0, 0)).setPosition(ROOM.width, 0, mid);
    holder.matrixAutoUpdate = false; holder.matrix.copy(basis); group.add(holder);
    /** Éclaire une forme comme la salle. */
    const lay = (g: BufferGeometry, tint: string, lift = 0.2) => {
      const { position: p, normal: n } = g.attributes, c: number[] = [], t = new Color(tint);
      for (let i = 0; i < p.count; i++) { const l = light([ROOM.width - p.getZ(i), p.getY(i), mid - p.getX(i)], [-n.getZ(i), n.getY(i), -n.getX(i)]); c.push(t.r * (lift + l[0]), t.g * (lift + l[1]), t.b * (lift + l[2])); }
      g.setAttribute('color', new BufferAttribute(new Float32Array(c), 3)); return g;
    };
    const plain = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide });
    const add = (g: BufferGeometry, tint: string, lift?: number, material = plain, into: Group = holder) => { const m = new Mesh(lay(g, tint, lift), material); into.add(m); return m; };
    const block = (w: number, h: number, d: number, x: number, y: number, z: number, tint: string, lift?: number) => add(new BoxGeometry(w, h, d).translate(x, y, z), tint, lift);
    const top = LOW + TALL;

    // --- Le coffre : tôle grise, usée, quatre vis, une serrure sur le côté ---
    block(WIDE + 0.02, TALL + 0.02, 0.012, 0, LOW + TALL / 2, 0.006, '#56605a');
    block(WIDE, TALL, DEEP, 0, LOW + TALL / 2, DEEP / 2 + 0.006, '#7f8b84', 0.05);
    block(WIDE + 0.012, 0.018, DEEP + 0.012, 0, top, DEEP / 2 + 0.008, '#69746d');
    const face = DEEP + 0.007;
    for (const [x, y] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) add(new CircleGeometry(0.0065, 6).translate(x * (WIDE / 2 - 0.018), LOW + 0.02 + y * (TALL - 0.05), face + 0.001), '#6b736d');

    // --- L'étiquette, en haut ---
    const map = rubber ? label(['FREE', 'CONDOMS'], '#c79f2a', '#14150f') : label(['FREE', 'PERIOD', 'ITEMS'], '#96291f', '#efe5cf');
    add(new PlaneGeometry(0.4, 0.31).translate(0, top - 0.185, face + 0.002), '#ffffff', 0.12, new MeshBasicMaterial({ map, vertexColors: true }));

    // --- La vitre, à droite en bas : la pile, qui descend d'un cran à chaque fois ---
    const [wx, wy, ww, wh] = [0.145, LOW + 0.155, 0.11, 0.235];
    block(ww + 0.02, wh + 0.02, 0.004, wx, wy, face + 0.001, '#7d877f'); add(new PlaneGeometry(ww, wh).translate(wx, wy, face + 0.004), '#111512', 0.15);
    const pile = new Group(), step = (wh - 0.012) / STOCK; holder.add(pile);
    const HUES = rubber ? ['#c9a13c', '#b33b34', '#2f6f9c'] : ['#f3efe4', '#b9a2d8', '#8fc4bd'];
    const stack = Array.from({ length: STOCK }, (_, i) => add(new BoxGeometry(ww - 0.02, step - 0.007, 0.004).translate(wx, wy - wh / 2 + 0.006 + step * (i + 0.5), face + 0.006), HUES[i % 3], 0.35, plain, pile));

    // --- Le bouton : un disque chromé et sa barrette ---
    const knob = new Group(), hub = LOW + 0.215; knob.position.set(-0.075, hub, 0); holder.add(knob);
    {
      const rim = lay(new CylinderGeometry(0.058, 0.062, 0.014, 18).rotateX(Math.PI / 2).translate(-0.075, hub, face + 0.007), '#5d6862').translate(0.075, -hub, 0), grip = lay(new BoxGeometry(0.1, 0.024, 0.024).translate(-0.075, hub, face + 0.026), '#c4cec7').translate(0.075, -hub, 0);
      knob.add(new Mesh(rim, plain), new Mesh(grip, plain));
    }

    // --- Le bac, sous le bouton ---
    const [bx, by] = [-0.075, LOW + 0.07];
    add(new PlaneGeometry(0.2, 0.1).translate(bx, by, face + 0.002), '#0d100e', 0.1);
    block(0.22, 0.008, 0.06, bx, by - 0.054, face + 0.03, '#6d7871'); block(0.22, 0.026, 0.006, bx, by - 0.043, face + 0.06, '#8a968e'); for (const s of [-1, 1]) block(0.006, 0.07, 0.06, bx + s * 0.107, by - 0.022, face + 0.03, '#626d66');

    // --- L'article : un étui carré avec le rond en relief, ou un tampon dans son papier et une serviette pliée ---
    const article = (n: number) => {
      const g = new Group(), solid = (geometry: BufferGeometry, tint: string) => { const { position: p, normal: k } = geometry.attributes, t = new Color(tint), c: number[] = []; for (let i = 0; i < p.count; i++) { const l = 0.62 + 0.3 * k.getY(i) + 0.25 * k.getZ(i); c.push(t.r * l, t.g * l * 1.03, t.b * l); } geometry.setAttribute('color', new BufferAttribute(new Float32Array(c), 3)); g.add(new Mesh(geometry, plain)); };
      if (rubber) { const hue = HUES[n % 3]; solid(new BoxGeometry(0.075, 0.075, 0.005), hue); solid(new TorusGeometry(0.024, 0.0045, 6, 18).translate(0, 0, 0.003), new Color(hue).lerp(new Color('#ffffff'), 0.25).getStyle()); for (const s of [-1, 1]) solid(new BoxGeometry(0.075, 0.005, 0.006).translate(0, s * 0.034, 0), '#e8e2cf'); }
      else if (n % 2 === 0) { solid(new CylinderGeometry(0.0125, 0.0125, 0.1, 10).rotateZ(Math.PI / 2), '#f6f2e8'); solid(new CylinderGeometry(0.0129, 0.0129, 0.022, 10).rotateZ(Math.PI / 2).translate(0.012, 0, 0), '#4f8fb5'); for (const s of [-1, 1]) solid(new CylinderGeometry(0.0135, 0.008, 0.012, 10).rotateZ(s * Math.PI / 2).translate(s * 0.054, 0, 0), '#e4ddcd'); }
      else { solid(new BoxGeometry(0.095, 0.075, 0.014), '#b9a2d8'); solid(new BoxGeometry(0.096, 0.004, 0.0145).translate(0, 0.008, 0), '#8f74b8'); solid(new BoxGeometry(0.02, 0.03, 0.0155).translate(0, 0.008, 0), '#f6f2e8'); }
      g.visible = false; g.scale.setScalar(1.15); holder.add(g); return g;
    };
    const articles = Array.from({ length: EACH }, (_, i) => article(i));

    let taken = 0, t = -1, no = -1, dropped = false, down = 0;
    const pocket = new Vector3(), from = new Vector3(), inverse = basis.clone().invert();
    return {
      get taken() { return taken; },
      spots: (): Spot[] => t >= 0 && t < REST ? [] : [{ word: 'take', x: ROOM.width - 0.1, z: mid, act: () => {
        if (no >= 0) return;
        if (taken >= EACH) { no = 0; self.noise('rattle', 0.45); self.enough(); return; }
        if (t >= 0) articles[taken - 1].visible = false; // le précédent est déjà en poche
        t = 0; taken++; dropped = false; self.noise('lock');
      } }],
      live: (dt: number, me: Body, calm: boolean) => {
        if (no >= 0) { no += dt; knob.rotation.z = calm ? 0 : -0.16 * Math.sin(no * 34) * Math.exp(-no * 7); if (no > 0.7) { no = -1; knob.rotation.z = 0; } }
        if (t < 0) return;
        t += dt; const item = articles[taken - 1];
        knob.rotation.z = calm ? 0 : -Math.PI * soft(t / TURN); // un demi-tour : la barrette retombe à plat
        const goal = taken * step; down = calm ? goal : goal - step * (1 - soft((t - TURN * 0.6) / 0.25)); pile.position.y = -down; stack.forEach((s, i) => { s.visible = i >= (down > goal - step * 0.5 ? taken : taken - 1); });
        if (t > TURN) {
          if (!dropped) { dropped = true; item.visible = true; self.noise('tap', 1.4); }
          const u = calm ? 1 : Math.min(1, (t - TURN) / (FALL - TURN)), hop = u < 0.6 ? 1 - (u / 0.6) ** 2 : 0.12 * Math.sin(((u - 0.6) / 0.4) * Math.PI);
          from.set(bx, by - 0.02 + hop * 0.05, face + 0.012 + 0.018 * Math.min(1, u * 1.6));
          const k = calm ? 0 : soft((t - REST) / (POCKET - REST));
          if (k > 0) { if (t - dt <= REST) self.noise('paper', 0.5); pocket.set(me.x + Math.sin(me.turn) * 0.2, EYE - 0.42, me.z + Math.cos(me.turn) * 0.2).applyMatrix4(inverse); }
          item.position.copy(from); if (k > 0) { item.position.lerp(pocket, k); item.position.y += Math.sin(Math.PI * k) * 0.09; }
          item.rotation.set(-0.35 * (1 - k), 0, (rubber ? 0.12 : 0.06) * (taken - 2) * (1 - k));
        }
        if (t > POCKET) { t = -1; item.visible = false; }
      }
    };
  };
  const all = [build('condoms'), build('period')];
  return self;
};
export type Dispensers = ReturnType<typeof buildDispensers>;
