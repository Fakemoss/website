// Les règles, sans rien dessiner : soixante pas par seconde, toujours les mêmes pour les mêmes touches.
import type { Fighter, Move, Shot } from './fighters';

export const KEY = { left: 1, right: 2, up: 4, down: 8, attack: 16, skill: 32, ultimate: 64, /** L'ordinateur, quand il se protège sans viser le dernier moment. */ plain: 128 };
export const STAGE = 6.2, ROUND = 60, WINS = 2, GAUGE = 100;
/** Au-delà, l'autre tombe et on ne peut plus le toucher : aucun enchaînement sans fin. */
const MOST = 14, AIRBORNE = 5;
/** Ce que le coup final gagne quand ça touche : une attaque, une technique. Paré, la moitié. */
const EARN = { attack: 6, skill: 16 };
const SKILLS = { s: 1, sf: 1, sd: 1 };
export type State = 'idle' | 'walk' | 'back' | 'crouch' | 'leap' | 'air' | 'dash' | 'retreat' | 'attack' | 'block' | 'hit' | 'flung' | 'down' | 'rise' | 'hold' | 'held' | 'win' | 'sulk';
export type What = 'whoosh' | 'hit' | 'heavy' | 'block' | 'just' | 'shot' | 'dive' | 'quake' | 'super' | 'throw' | 'tech' | 'land' | 'fall' | 'jump' | 'ko' | 'armor' | 'round' | 'go' | 'time';
export interface Event { what: What; x: number; y: number; by: number; power: number }
export interface Player {
  who: Fighter; x: number; y: number; vx: number; vy: number; face: 1 | -1; life: number; gauge: number; state: State; /** Depuis combien de pas. */ t: number; /** Combien de pas il reste à être sonné. */ stun: number;
  move?: string; landed: number; count: number; low: boolean; combo: number; air: number; hurt: number; flash: number; /** Avant de pouvoir refaire une technique, en pas. */ cool: number; wins: number; stuck: number;
}
interface Hand { now: number; was: number; want?: string; until: number; tapped: [number, number]; side: number; back: number }
export interface Ball { by: number; x: number; y: number; vx: number; left: number; shot: Shot }
export type Phase = 'intro' | 'fight' | 'ko' | 'over';

export const buildFight = (pair: [Fighter, Fighter]) => {
  const fresh = (who: Fighter, i: number): Player => ({ who, x: i ? 1.5 : -1.5, y: 0, vx: 0, vy: 0, face: i ? -1 : 1, life: who.life, gauge: 0, state: 'idle', t: 0, stun: 0, landed: 0, count: 0, low: false, combo: 0, air: 0, hurt: 0, flash: 0, cool: 0, wins: 0, stuck: 0 });
  const men = pair.map(fresh) as [Player, Player], hands: Hand[] = pair.map(() => ({ now: 0, was: 0, until: 0, tapped: [-99, 0], side: 0, back: 99 }));
  const now = { tick: 0, phase: 'intro' as Phase, t: 0, round: 1, clock: ROUND * 60, freeze: 0, /** Le gros plan avant le coup final : qui, et combien de pas. */ cinema: 0, star: -1, winner: -1, slow: 0, balls: [] as Ball[], events: [] as Event[], combo: [0, 0] };
  const say = (what: What, p: Player, y = 1.2, power = 1, x = p.x) => now.events.push({ what, x, y: p.y + y, by: men.indexOf(p), power });
  const go = (p: Player, state: State) => { p.state = state; p.t = 0; if (state !== 'attack') p.move = undefined; };
  const free = (p: Player) => ['idle', 'walk', 'back', 'crouch'].includes(p.state);
  const move = (p: Player): Move | undefined => (p.move ? p.who.moves[p.move] : undefined);

  const strike = (p: Player, name: string) => {
    const m = p.who.moves[name]; if (!m) return false;
    if (name === 'super') { if (p.gauge < GAUGE) return false; p.gauge = 0; now.cinema = 48; now.star = men.indexOf(p); say('super', p, 1.3, 2); }
    if (name in SKILLS) { if (p.cool > 0) return false; p.cool = p.who.cool; }
    p.move = name; p.state = 'attack'; p.t = 0; p.landed = 0; p.count = 0; if (!m.air) p.vx = 0;
    return true;
  };
  /** Ce que demandent les touches. Un coup appuyé un peu trop tôt attend huit pas. */
  const read = (p: Player, h: Hand, keys: number, o: Player) => {
    h.was = h.now; h.now = keys; const hit = keys & ~h.was, ahead = p.face > 0 ? KEY.right : KEY.left, behind = p.face > 0 ? KEY.left : KEY.right, tick = now.tick;
    h.back = keys & behind ? (hit & behind ? 0 : h.back + 1) : 99;
    const down = !!(keys & KEY.down), air = p.y > 0;
    let want: string | undefined;
    if (hit & KEY.ultimate) want = 'super';
    else if (hit & KEY.skill) want = down ? 'sd' : keys & ahead ? 'sf' : 's';
    else if (hit & KEY.attack) want = air ? (down ? 'ah' : 'al') : down ? 'cl' : keys & ahead ? 'h' : keys & behind && Math.abs(o.x - p.x) < 1.35 ? 'throw' : 'l1';
    if (want) { h.want = want; h.until = tick + 8; }
    for (const [bit, side] of [[ahead, 1], [behind, -1]] as const) if (hit & bit) { if (h.side === side && tick - h.tapped[0] < 14 && free(p)) { go(p, side > 0 ? 'dash' : 'retreat'); h.tapped[0] = -99; } else { h.tapped[0] = tick; h.side = side; } }
    if (tick > h.until) h.want = undefined;
  };
  const FOLLOW: Record<string, Record<string, string>> = { l1: { l1: 'l2', throw: 'l2', h: 'l2' }, l2: { l1: 'h', throw: 'h' }, cl: { cl: 'ch' }, al: { al: 'ah' } };
  const act = (p: Player, h: Hand) => {
    const k = h.now, ahead = p.face > 0 ? KEY.right : KEY.left, behind = p.face > 0 ? KEY.left : KEY.right, m = move(p);
    if (h.want && m && p.state === 'attack' && p.landed && p.t <= m.start + m.active + 9 + (m.hits ?? 0) * (m.every ?? 0)) {
      const next = FOLLOW[p.move!]?.[h.want] ?? h.want; // le même bouton, encore : le coup d'après
      if (m.chain?.includes(next) && strike(p, next)) { h.want = undefined; return; }
    }
    if (p.state === 'air' && h.want && (h.want === 'al' || h.want === 'ah')) { strike(p, h.want); h.want = undefined; return; }
    if (p.state === 'dash' && p.t > 6 && h.want && !h.want.startsWith('a')) { strike(p, h.want); h.want = undefined; return; }
    if (!free(p)) return;
    if (h.want && !h.want.startsWith('a')) { const w = h.want; h.want = undefined; if (strike(p, w)) return; }
    if (k & KEY.up) { go(p, 'leap'); p.vx = k & ahead ? p.who.leap[0] * p.face : k & behind ? -p.who.leap[0] * 0.85 * p.face : 0; return; }
    const next: State = k & KEY.down ? 'crouch' : k & ahead ? 'walk' : k & behind ? 'back' : 'idle';
    if (next !== p.state) go(p, next);
    p.vx = next === 'walk' ? p.who.walk * p.face : next === 'back' ? -p.who.back * p.face : 0;
  };
  const step = (p: Player, other: Player) => {
    const dt = 1 / 60, m = move(p); p.t++; if (p.cool > 0) p.cool--; if (p.flash > 0) p.flash--; if (p.stuck > 0) p.stuck--;
    if (p.state === 'leap' && p.t >= 4) { go(p, 'air'); p.vy = p.who.leap[1]; say('jump', p, 0); }
    else if (p.state === 'dash') { p.vx = p.who.dash * p.face * Math.max(0.25, 1 - p.t / 22); if (p.t > 17) go(p, 'idle'); }
    else if (p.state === 'retreat') { p.vx = -p.who.dash * 0.9 * p.face * Math.max(0, 1 - p.t / 20); if (p.t > 20) go(p, 'idle'); }
    else if (p.state === 'attack' && m) {
      if (p.t === m.start) { say('whoosh', p, 1.2, m.big ? 2 : 1); if (m.shot) { now.balls.push({ by: men.indexOf(p), x: p.x + 0.8 * p.face, y: m.shot.high, vx: m.shot.speed * p.face, left: m.shot.life, shot: m.shot }); say('shot', p); } }
      if (m.step && p.y <= 0) { const near = Math.abs(other.x - p.x) < p.who.width + other.who.width + (m.dive ? 1.1 : 0.12); p.vx = p.t >= m.step[0] && p.t < m.step[1] && !(near && other.state !== 'down') ? m.step[2] * p.face : 0; }
      if (m.rise && p.t === m.rise[0]) { p.vx = (m.dive ? Math.max(0.6, Math.min(6.5, ((other.x - p.x) * p.face) / 0.6)) : m.rise[1]) * p.face; p.vy = m.rise[2]; p.y = 0.01; if (m.dive) say('jump', p, 0, 2); }
      if (!m.air && !m.step && p.y <= 0 && !m.rise) p.vx *= 0.7;
      if (m.fly) { // parti, il suit l'autre d'en haut ; puis il choisit son point et n'en bouge plus
        const { up, fall, down, speed, high } = m.fly, k = p.t < fall ? Math.min(1, Math.max(0, (p.t - up) / 16)) : Math.max(0, 1 - (p.t - fall) / down);
        p.vx = 0; p.vy = 0; p.y = p.t >= fall + down ? 0 : high * k * k;
        if (p.t > up + 10 && p.t < fall - 8) p.x += Math.max(-speed / 60, Math.min(speed / 60, other.x - p.x));
        if (p.t === up) say('jump', p, 0, 2); if (p.t === fall) say('dive', p, 0, 2); if (p.t === fall + down) { say('quake', p, 0, 3); now.freeze = 8; }
      }
      const whole = m.start + m.active + m.end;
      if (p.t >= whole && p.y <= 0) go(p, 'idle'); else if (m.air && p.t >= whole) go(p, 'air');
    } else if (p.state === 'hit' || p.state === 'block') { p.vx *= 0.86; if (--p.stun <= 0) { if (p.state === 'hit') { p.combo = 0; p.air = 0; } go(p, 'idle'); } }
    else if (p.state === 'down') { p.vx *= 0.8; if (p.t > 26 && p.life > 0) go(p, 'rise'); }
    else if (p.state === 'rise' && p.t > 20) { p.combo = p.air = 0; go(p, 'idle'); }
    else if (p.state === 'hold') {
      p.vx = 0; const d = p.who.width + other.who.width + 0.1;
      if (p.t < 24) { other.x = Math.max(-STAGE, Math.min(STAGE, p.x + d * p.face)); p.x = other.x - d * p.face;
        if (p.who.lift && p.t > 6) { const k = Math.min(1, (p.t - 6) / 9), s = k * k * (3 - 2 * k); other.y = 1.72 * s + 0.01; other.vy = 0; other.x = p.x + d * (1 - s) * p.face; } }
      if (p.t === 24) { const dmg = p.who.moves.throw.damage; harm(other, dmg); other.face = -p.face as 1 | -1; go(other, 'flung'); other.y = Math.max(0.6, other.y); other.vy = p.who.lift ? 1.5 : 3.6; other.vx = 4.4 * p.face; say('heavy', other, 0.4, 2); now.freeze = 7; earn(p, EARN.skill); }
      if (p.t > 46) go(p, 'idle');
    }
    if ((p.y > 0 || p.vy > 0) && !(m?.fly && p.state === 'attack')) {
      p.vy -= p.who.weight * dt; if (p.who.glide && p.state === 'air' && hands[men.indexOf(p)].now & KEY.up) p.vy = Math.max(p.vy, -p.who.glide); p.y += p.vy * dt;
      if (p.y <= 0) {
        p.y = 0; p.vy = 0;
        if (p.state === 'flung') { go(p, 'down'); say('fall', p, 0, 1); p.vx *= 0.5; }
        else if (p.state === 'air' || (p.state === 'attack' && m?.air)) { say('land', p, 0); go(p, 'idle'); p.vx = 0; }
        else { if (m?.dive) { say('quake', p, 0, 3); now.freeze = 6; } p.vx = 0; }
      }
    }
    if (p.stuck <= 0) p.x += p.vx * dt;
    p.x = Math.max(-STAGE, Math.min(STAGE, p.x));
  };
  const earn = (p: Player, n: number) => { p.gauge = Math.min(GAUGE, p.gauge + n); };
  const harm = (p: Player, dmg: number) => { p.life = Math.max(0, p.life - dmg); if (!p.life && now.phase === 'fight') { now.phase = 'ko'; now.t = 0; now.winner = men.indexOf(p) ? 0 : 1; now.slow = 70; say('ko', p, 1.2, 3); } };

  /** Un coup arrive sur `p`. */
  const take = (p: Player, by: Player, m: Move, h: Hand, last: boolean, x: number, y: number) => {
    const away = by.x <= p.x ? 1 : -1, behind = p.face > 0 ? KEY.left : KEY.right, low = !!(h.now & KEY.down), kind = m.kind ?? 'mid';
    const gain = (by.move && by.move in SKILLS) || m.skill ? EARN.skill / (m.hits ?? 1) : EARN.attack;
    const ready = free(p) || p.state === 'block', stands = p.y <= 0 && ready && !!(h.now & behind) && (kind === 'mid' || (kind === 'low' ? low : !low));
    if (stands) {
      const just = h.back < 6 && !(h.now & KEY.plain) && p.state !== 'block';
      p.low = low; go(p, 'block'); p.stun = just ? 5 : m.block; p.vx = away * m.push * (just ? 0.2 : 0.8); by.stuck = 0;
      if (just) { by.t -= 10; earn(p, 10); p.flash = 8; } // au dernier moment : l'autre reste découvert
      else if (m.big) harm(p, Math.max(1, Math.round(m.damage * 0.08)));
      if (by.move !== 'super') earn(by, gain / 2);
      now.freeze = just ? 12 : m.big ? 7 : 4; now.events.push({ what: just ? 'just' : 'block', x, y, by: men.indexOf(by), power: m.big ? 2 : 1 });
      return;
    }
    const own = move(p);
    p.combo++; by.combo = 0; const k = Math.max(0.3, 0.9 ** (p.combo - 1)), dmg = Math.max(1, Math.round(m.damage * k));
    if (own?.armor && p.state === 'attack' && p.t >= own.armor[0] && p.t <= own.armor[1] && p.count >= 0) { p.count = -1; p.combo = 0; harm(p, Math.round(dmg * 0.6)); p.flash = 6; now.freeze = 6; now.events.push({ what: 'armor', x, y, by: men.indexOf(by), power: 1 }); if (p.life) return; }
    else harm(p, dmg);
    if (by.move !== 'super') earn(by, gain); earn(p, 2);
    const up = p.y > 0 || p.state === 'flung', ends = m.launch && last, full = p.combo >= MOST;
    if (up) p.air++;
    if (ends || up || m.down || full || !p.life) {
      go(p, 'flung'); p.face = -away as 1 | -1; const hop = Math.max(0.55, 1 - p.air * 0.12);
      if (ends) { p.vx = m.launch![0] * away; p.vy = m.launch![1] * hop; } else if (up) { p.vx = 1.5 * away; p.vy = 3.6 * hop; } else { p.vx = 2.4 * away; p.vy = 3; }
      p.y = Math.max(p.y, 0.02);
    } else { go(p, 'hit'); p.low = y < 1.1; p.stun = Math.max(8, m.stun - Math.floor(p.combo / 4)); p.vx = away * m.push * (1 + p.combo * 0.08); }
    if (Math.abs(p.x) >= STAGE - 0.02 && by.y <= 0) by.vx = -away * m.push; // au bord, c'est l'autre qui recule
    now.combo = [men.indexOf(by), p.combo]; p.hurt = now.tick;
    now.freeze = !p.life ? 16 : m.big ? (by.move === 'super' && !last ? 3 : 10) : 6; now.events.push({ what: m.big ? 'heavy' : 'hit', x, y, by: men.indexOf(by), power: m.big ? 2 : 1 });
  };
  const box = (p: Player): [number, number, number, number] => { const w = p.who.width, low = p.state === 'crouch' || (p.state === 'block' && p.low) || p.move === 'cl' || p.move === 'ch'; return p.state === 'flung' ? [p.x - 0.6, p.x + 0.6, p.y, p.y + 1] : [p.x - w, p.x + w, p.y, p.y + p.who.tall * (low ? 0.64 : 1)]; };
  const open = (p: Player) => { const m = move(p); return p.state !== 'down' && p.state !== 'rise' && p.state !== 'hold' && p.state !== 'held' && p.combo < MOST && p.air < AIRBORNE && !(m?.safe && p.t >= m.safe[0] && p.t <= m.safe[1]) && !(p.state === 'retreat' && p.t < 8) && p.y < 2.6; };
  const meet = () => {
    const due: (() => void)[] = [];
    men.forEach((p, i) => {
      const m = move(p), o = men[1 - i]; if (!m || p.state !== 'attack' || m.shot) return;
      if (p.t < m.start || p.t >= m.start + m.active) return;
      const [x0, x1, y0, y1] = m.reach, a = p.x + x0 * p.face, b = p.x + x1 * p.face, [l, r, d, u] = box(o), west = Math.min(a, b), east = Math.max(a, b);
      if (east < l || west > r || p.y + y1 < d || p.y + y0 > u) return;
      if (p.move === 'throw') {
        if (p.landed || o.y > 0 || p.y > 0 || !open(o) || o.state === 'hit' || o.state === 'block' || o.state === 'flung' || o.state === 'leap') return;
        due.push(() => { if (o.move === 'throw' || hands[1 - i].want === 'throw') { for (const [q, s] of [[p, -1], [o, 1]] as const) { go(q, 'block'); q.low = false; q.stun = 16; q.vx = 5 * s * p.face; } say('tech', o, 1.3, 2, (p.x + o.x) / 2); now.freeze = 8; } else if (p.state === 'attack') { p.landed = 1; go(p, 'hold'); go(o, 'held'); o.face = -p.face as 1 | -1; say('throw', p); } });
        return;
      }
      const turn = m.hits ? Math.floor((p.t - m.start) / m.every!) : 0;
      if (m.hits && turn >= m.hits) return;
      if (p.landed > turn || !open(o)) return;
      const last = !m.hits || turn === m.hits - 1;
      due.push(() => { p.landed = turn + 1; take(o, p, m, hands[1 - i], last, Math.max(l, Math.min(r, p.face > 0 ? east : west)) * 0.6 + o.x * 0.4, Math.max(d + 0.1, Math.min(u - 0.1, p.y + (y0 + y1) / 2))); });
    });
    for (const f of due) f();
    for (const ball of now.balls) {
      const o = men[1 - ball.by], [l, r, d, u] = box(o), s = ball.shot.size;
      if (ball.left > 0 && ball.x + s > l && ball.x - s < r && ball.y + s > d && ball.y - s < u && open(o)) { ball.left = 0; take(o, men[ball.by], { ...men[ball.by].who.moves.l2, damage: ball.shot.damage, stun: ball.shot.stun, block: ball.shot.block, push: 3, kind: ball.shot.floor ? 'low' : 'mid', big: true, skill: true }, hands[1 - ball.by], true, ball.x, ball.y); }
      for (const two of now.balls) if (two.by !== ball.by && ball.left > 0 && two.left > 0 && Math.abs(two.x - ball.x) < s * 1.6) { ball.left = two.left = 0; now.events.push({ what: 'block', x: ball.x, y: ball.y, by: ball.by, power: 2 }); }
    }
  };
  const apart = () => {
    const [a, b] = men; if (a.state === 'hold' || b.state === 'hold' || ['down', 'flung'].includes(a.state) || ['down', 'flung'].includes(b.state) || Math.abs(a.y - b.y) > 1.15) return;
    const need = a.who.width + b.who.width, gap = b.x - a.x, side = gap === 0 ? (a.face > 0 ? 1 : -1) : Math.sign(gap), over = need - Math.abs(gap);
    if (over > 0) { a.x -= (over / 2) * side; b.x += (over / 2) * side; for (const [p, q] of [[a, b], [b, a]] as const) if (Math.abs(p.x) > STAGE) { const k = Math.abs(p.x) - STAGE; p.x = Math.sign(p.x) * STAGE; q.x -= Math.sign(p.x) * k; } }
  };
  const reset = () => { men.forEach((p, i) => { const { wins, gauge, who } = p; Object.assign(p, fresh(who, i), { wins, gauge, move: undefined }); hands[i].want = undefined; }); now.balls.length = 0; Object.assign(now, { phase: 'intro', t: 0, clock: ROUND * 60, freeze: 0, cinema: 0, star: -1, winner: -1, slow: 0 }); now.events.push({ what: 'round', x: 0, y: 1.5, by: 0, power: now.round }); };

  /** Un pas. `keys` : les touches tenues par chacun. */
  const tick = (keys: [number, number]) => {
    now.tick++; now.t++;
    const live = now.phase === 'fight';
    men.forEach((p, i) => read(p, hands[i], live ? keys[i] : 0, men[1 - i]));
    if (now.cinema > 0) { now.cinema--; return; }
    if (now.freeze > 0) { now.freeze--; return; }
    if (now.slow > 0) { now.slow--; if (now.slow % 3) return; }
    if (now.phase === 'intro' && now.t > 105) { now.phase = 'fight'; now.t = 0; say('go', men[0]); }
    if (live) men.forEach((p, i) => act(p, hands[i]));
    else for (const p of men) if (p.state === 'walk' || p.state === 'back' || p.state === 'crouch') { go(p, 'idle'); p.vx = 0; }
    men.forEach((p, i) => step(p, men[1 - i]));
    men.forEach((p, i) => { const o = men[1 - i]; if (p.y <= 0 && (free(p) || p.state === 'leap') && Math.abs(o.x - p.x) > 0.05) p.face = o.x > p.x ? 1 : -1; });
    for (const b of now.balls) { b.x += b.vx / 60; if (--b.left < 0 || Math.abs(b.x) > STAGE + 2) b.left = 0; }
    if (live) meet(); now.balls = now.balls.filter((b) => b.left > 0);
    apart();
    if (now.phase === 'fight' && --now.clock <= 0) {
      const [a, b] = men.map((p) => p.life / p.who.life); now.winner = Math.abs(a - b) < 0.002 ? -1 : a > b ? 0 : 1; now.phase = 'ko'; now.t = 0; say('time', men[0]);
    }
    if (now.phase === 'ko') {
      const w = men[now.winner], l = men[1 - now.winner];
      if (now.t === 120) { if (w && w.y <= 0) go(w, 'win'); if (l && l.life > 0 && l.y <= 0) go(l, 'sulk'); if (w) w.wins++; }
      if (now.t > 250) { if (w && w.wins >= WINS) now.phase = 'over'; else { now.round++; if (now.round > 6) { now.winner = men[0].wins >= men[1].wins ? 0 : 1; now.phase = 'over'; } else reset(); } }
    }
  };
  now.events.push({ what: 'round', x: 0, y: 1.5, by: 0, power: 1 });
  return { men, now, tick, /** Ce que vient de se passer, une seule fois. */ news: () => now.events.splice(0), move };
};
export type Fight = ReturnType<typeof buildFight>;
