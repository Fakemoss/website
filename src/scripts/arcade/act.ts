// De l'état d'un combattant à sa pose : peu d'images entre deux, des poses tenues, et un arrêt net quand ça touche.
import { KEY, type Player } from './fight';
import type { Fighter } from './fighters';
import { at, COMMON, flat, type Flat, type Name, type Pose } from './poses';

const ease = (k: number) => { const x = Math.max(0, Math.min(1, k)); return x * x * (3 - 2 * x); };
export const buildActor = (who: Fighter) => {
  const kept = new Map<Name | Pose, Flat>(), base = { ...COMMON.idle, ...who.poses?.idle } as Pose;
  const get = (name: Name | Pose): Flat => { let f = kept.get(name); if (!f) { f = typeof name === 'string' ? flat(who.poses?.[name] ?? (COMMON[name] as Pose), name === 'idle' || name === 'breath' || name.startsWith('walk') || name.startsWith('back') ? base : { wings: base.wings, tail: base.tail, face: base.face }) : flat(name, { wings: base.wings, tail: base.tail, face: base.face }); kept.set(name, f); } return f; };
  const now = get('idle').slice() as Flat, goal = now.slice() as Flat;
  let beat = Math.random() * 9, paced = 0, seen = '', fresh = 0;
  const blend = (a: Flat, b: Flat, k: number) => { for (let i = 0; i < at.size; i++) goal[i] = a[i] + (b[i] - a[i]) * k; };
  const hold = (n: Name | Pose) => goal.set(get(n));
  /** Une image de plus. `still` : rien ne bouge, on tient la pose. Rend la pose à donner au corps. */
  const live = (p: Player, charging = false): Flat => {
    beat += 1 / 60; paced += Math.abs(p.vx) / 60;
    const key = p.state + (p.move ?? ''); if (key !== seen) { seen = key; fresh = 0; } fresh++;
    let quick = 0.3; const m = p.move ? who.moves[p.move] : undefined;
    /* pour ce qui flotte */ const rest = () => blend(get('idle'), get('breath'), 0.5 + 0.5 * Math.sin(beat * 3.4));
    switch (p.state) {
      case 'walk': case 'back': { const k = (paced * 1.5) % 1, [a, b] = p.state === 'walk' ? ['walk1', 'walk2'] as const : ['back1', 'back2'] as const; blend(get(a), get(b), 0.5 - 0.5 * Math.cos(k * Math.PI * 2)); quick = 0.28; break; }
      case 'crouch': hold('crouch'); quick = 0.38; break;
      case 'leap': hold('crouch'); quick = 0.4; break;
      case 'air': blend(get('jump'), get('fall'), ease(0.5 - p.vy / 8)); quick = 0.25; break;
      case 'dash': hold('dash'); quick = 0.4; break;
      case 'retreat': hold('retreat'); quick = 0.4; break;
      case 'block': hold(p.low ? 'guardLow' : 'guard'); quick = 0.6; break;
      case 'hit': hold(p.low ? 'hurtLow' : 'hurtHigh'); quick = p.t < 5 ? 0.7 : 0.16; if (p.stun < 7) { rest(); quick = 0.2; } break;
      case 'flung': hold('flung'); goal[at.root + 1] += Math.max(-26, Math.min(26, p.vy * -5)); goal[at.chest + 1] += Math.max(-26, Math.min(26, p.vy * -5)); quick = p.t < 4 ? 0.5 : 0.22; break;
      case 'down': hold('lying'); quick = 0.4; break;
      case 'rise': if (p.t < 12) hold('rise'); else rest(); quick = 0.24; break;
      case 'hold': if (p.t < (who.lift ? 23 : 15)) hold('grab1'); else if (p.t < 36) hold('toss'); else rest(); quick = p.t < 15 ? 0.35 : 0.42; break;
      case 'held': hold(p.y > 0.25 ? 'flung' : 'hurtHigh'); goal[at.hip + 1] += 0.06; quick = 0.3; break;
      case 'win': hold('win'); quick = 0.13; break;
      case 'sulk': hold('sulk'); quick = 0.12; break;
      case 'attack': if (m) {
        const [arm, hit, more] = m.poses, t = charging ? 0 : p.t;
        if (m.fly && t >= m.fly.up && t < m.start - 2) { hold(more!); quick = 0.5; }
        else if (m.fly && t < m.fly.up) { if (t < m.fly.up - 4) hold(arm); else hold(more!); quick = 0.3; }
        else if (m.dive && t > 4 && t < m.rise![0]) { const k = 0.5 - 0.5 * Math.cos(t * 0.62); blend(get(more!), get(m.poses[3]!), k); quick = 0.7; } // au galop
        else if (m.dive && t >= m.rise![0] && p.y > 0) { hold(hit); quick = 0.3; }
        else if (m.dive && t > m.rise![0]) { hold('lying'); goal.set(get(hit)); goal[at.hip + 1] = 0.16; quick = t < m.start + m.active + 12 ? 0.6 : 0.2; if (t > m.start + m.active + 14) hold('rise'); }
        else if (t < m.start - 3) { hold(arm); quick = m.start > 9 ? 0.34 : 0.5; }
        else if (t < m.start + m.active) { hold(m.hits && more && Math.floor((t - m.start) / m.every!) % 2 ? more : hit); quick = 0.66; }
        else if (t < m.start + m.active + m.end * 0.4) { hold(m.hits && more && (m.hits - 1) % 2 ? more : hit); quick = 0.3; }
        else if (p.y > 0) { hold('fall'); quick = 0.2; } else if (p.move === 'cl' || p.move === 'ch') { hold('crouch'); quick = 0.22; } else { rest(); quick = 0.2; }
        break; }
      // falls through
      default: rest(); quick = 0.24;
    }
    for (let i = 0; i < at.size; i++) now[i] += (goal[i] - now[i]) * quick;
    return now;
  };
  return { live, now, get };
};
export type Actor = ReturnType<typeof buildActor>;
export { KEY };
