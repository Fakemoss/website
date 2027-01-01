// L'adversaire. Il ne triche pas : il appuie sur les mêmes touches que nous, et voit ce qu'on fait avec un temps de retard.
import { GAUGE, KEY, type Fight, type State } from './fight';

interface Seen { x: number; y: number; state: State; move?: string; t: number }
/** `level` : 0, il laisse faire ; 1, il répond à tout. `roll` : le hasard. */
export const buildRival = (fight: Fight, me: 0 | 1, level: number, roll: () => number = Math.random) => {
  const past: Seen[] = [], late = Math.round(24 - level * 13);
  let plan: [number, number][] = [], idle = 0, judged = -1, guards = false, low = false, sharp = false;
  const press = (...list: [number, number][]) => { plan = list; };
  return () => {
    const p = fight.men[me], o = fight.men[1 - me], ahead = p.face > 0 ? KEY.right : KEY.left, back = p.face > 0 ? KEY.left : KEY.right;
    past.push({ x: o.x, y: o.y, state: o.state, move: o.move, t: o.t }); if (past.length > late) past.shift();
    const seen = past[0], gap = Math.abs(o.x - p.x), m = seen.move ? o.who.moves[seen.move] : undefined, ball = fight.now.balls.find((b) => b.by !== me && Math.abs(b.x - p.x) < 1.6 && Math.sign(b.vx) === Math.sign(p.x - b.x));
    if (fight.now.phase !== 'fight') { plan = []; return 0; }
    // se protéger : une décision par coup, pas une par image
    const danger = (o.state === 'attack' && gap < 2.1 && m) || ball;
    if (danger) {
      const mark = o.state === 'attack' ? fight.now.tick - o.t : -ball!.left;
      if (Math.abs(mark - judged) > 3) { judged = mark; sharp = roll() < level * 0.14; guards = roll() < 0.22 + level * 0.56; low = m?.kind === 'low' ? roll() < 0.35 + level * 0.6 : m?.kind === 'high' ? roll() < 0.5 - level * 0.45 : roll() < 0.5; }
      if (guards && (['idle', 'walk', 'back', 'crouch', 'block'].includes(p.state))) { plan = []; return back | (low ? KEY.down : 0) | (sharp ? 0 : KEY.plain); }
    }
    // un coup a porté : enchaîner
    if (p.state === 'attack' && p.landed && !plan.length && o.state !== 'block') {
      const next = p.who.moves[p.move!]?.chain ?? [];
      if (roll() < 0.1 + level * 0.3) {
        if (p.gauge >= GAUGE && next.includes('super') && roll() < 0.6) press([KEY.special | KEY.heavy, 3], [0, 4]);
        else if (next.includes('l2') && p.move === 'l1') press([0, 1], [KEY.light, 2], [0, 3]);
        else if (next.includes('h')) press([KEY.heavy, 2], [0, 4]);
        else if (next.includes('s')) press(roll() < 0.5 ? [ahead | KEY.special, 2] : roll() < 0.5 ? [KEY.down | KEY.special, 2] : [KEY.special, 2], [0, 4]);
      }
    }
    if (plan.length) { const [keys] = plan[0]; if (--plan[0][1] <= 0) plan.shift(); return keys; }
    if (idle > 0) { idle--; return 0; }
    if (!['idle', 'walk', 'back', 'crouch'].includes(p.state)) return 0;
    const dice = roll(), bold = 0.35 + level * 0.5;
    if (seen.y > 0.5 && gap < 1.5 && dice < level * 0.55) { press([KEY.down | KEY.special, 2], [0, 10]); return 0; }
    if (gap > 2.6) { if (dice < 0.16 && p.who.moves.s.shot) press([KEY.special, 2], [0, 20]); else if (dice < 0.3) press([ahead, 2], [0, 2], [ahead, 12]); else if (dice < 0.38) press([ahead | KEY.up, 4], [0, 22], [KEY.heavy, 2]); else if (dice < 0.44) press([ahead | KEY.special, 2], [0, 16]); else press([ahead, 14 + Math.floor(roll() * 16)]); }
    else if (gap > 1.35) { if (dice < bold * 0.3) press([KEY.heavy, 2], [0, 8]); else if (dice < bold * 0.5) press([KEY.down | KEY.heavy, 2], [0, 8]); else if (dice < bold * 0.62) press([ahead | KEY.up, 4], [0, 18], [KEY.light, 2]); else if (dice < bold * 0.75) press([ahead | KEY.special, 2], [0, 10]); else if (dice < 0.85) press([ahead, 6 + Math.floor(roll() * 10)]); else press([back, 10 + Math.floor(roll() * 14)]); }
    else if (p.gauge >= GAUGE && dice < 0.1 + level * 0.15) press([KEY.special | KEY.heavy, 3], [0, 10]);
    else if (dice < bold * 0.55) press([KEY.light, 2], [0, 4]);
    else if (dice < bold * 0.75) press([KEY.down | KEY.light, 2], [0, 4]);
    else if (dice < bold * 0.9) press([KEY.light | KEY.heavy, 2], [0, 10]);
    else if (dice < 0.9) press([back, 8 + Math.floor(roll() * 12)]);
    else press([back | KEY.up, 4], [0, 10]);
    if (roll() > 0.3 + level * 0.6) idle = Math.floor((1 - level) * 26 * roll());
    return 0;
  };
};
