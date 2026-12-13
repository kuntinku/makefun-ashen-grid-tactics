// Ashen Grid — rules engine: movement, combat forecast, abilities and enemy AI.
// Pure logic, no DOM: main.js renders what this file decides.

import { COLS, ROWS, TERRAIN, CLASSES, CHAPTERS } from './data.js';

let nextId = 1;

export function makeUnit(spec, partyBonus) {
  const c = CLASSES[spec.cls];
  const bonus = spec.side === 'ally' ? partyBonus : { hp: 0, atk: 0, move: 0 };
  const maxHp = c.hp + bonus.hp;
  return {
    id: nextId++, cls: spec.cls, name: spec.name, side: spec.side,
    x: spec.x, y: spec.y, lord: !!spec.lord, boss: !!spec.boss,
    maxHp, hp: maxHp, atk: c.atk + bonus.atk, def: c.def, skl: c.skl, spd: c.spd,
    move: c.move + bonus.move, range: [...c.range], magic: c.magic,
    acted: false, moved: false, alive: true, facing: spec.side === 'ally' ? 1 : -1,
    cooldowns: {}, shield: 0, smoke: 0, slowed: 0, animX: spec.x, animY: spec.y,
    flash: 0, level: 1, xp: 0,
  };
}

export function newBattle(chapterIndex, partyBonus, rng) {
  const chapter = CHAPTERS[chapterIndex];
  return {
    chapterIndex, chapter, grid: chapter.map.map((row) => [...row]),
    units: chapter.units.map((s) => makeUnit(s, partyBonus)),
    turn: 1, phase: 'player', rng, log: [], kills: 0, losses: 0, over: false,
  };
}

export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const terrainAt = (battle, x, y) => TERRAIN[battle.grid[y][x]];
export const unitAt = (battle, x, y) =>
  battle.units.find((u) => u.alive && u.x === x && u.y === y) || null;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

// Dijkstra over terrain costs; enemies block, allies can be passed through.
export function reachableTiles(battle, unit) {
  const budget = unit.slowed > 0 ? Math.ceil(unit.move / 2) : unit.move;
  const cost = new Map([[unit.x + ',' + unit.y, 0]]);
  const parent = new Map();
  const queue = [{ x: unit.x, y: unit.y, c: 0 }];
  while (queue.length) {
    queue.sort((a, b) => a.c - b.c);
    const cur = queue.shift();
    if (cur.c > cost.get(cur.x + ',' + cur.y)) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      const t = terrainAt(battle, nx, ny);
      if (t.blocked) continue;
      const occupant = unitAt(battle, nx, ny);
      if (occupant && occupant.side !== unit.side) continue;
      const nc = cur.c + t.cost;
      if (nc > budget) continue;
      const key = nx + ',' + ny;
      if (nc < (cost.get(key) ?? Infinity)) {
        cost.set(key, nc);
        parent.set(key, cur.x + ',' + cur.y);
        queue.push({ x: nx, y: ny, c: nc });
      }
    }
  }
  const tiles = [];
  for (const [key, c] of cost) {
    const [x, y] = key.split(',').map(Number);
    const occupant = unitAt(battle, x, y);
    if (occupant && occupant !== unit) continue; // can pass, cannot stop
    tiles.push({ x, y, cost: c });
  }
  return { tiles, parent, cost };
}

export function pathTo(reach, unit, x, y) {
  const path = [{ x, y }];
  let key = x + ',' + y;
  while (key !== unit.x + ',' + unit.y) {
    key = reach.parent.get(key);
    if (!key) return path;
    const [px, py] = key.split(',').map(Number);
    path.unshift({ x: px, y: py });
  }
  return path;
}

// Every tile a unit could strike from a given square (its weapon range ring).
export function rangeTiles(unit, fromX = unit.x, fromY = unit.y, extra = 0) {
  const [lo, hi] = unit.range;
  const tiles = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const d = Math.abs(x - fromX) + Math.abs(y - fromY);
    if (d >= lo && d <= hi + extra) tiles.push({ x, y });
  }
  return tiles;
}

export function canHit(attacker, defender, fromX = attacker.x, fromY = attacker.y) {
  const d = Math.abs(defender.x - fromX) + Math.abs(defender.y - fromY);
  return d >= attacker.range[0] && d <= attacker.range[1];
}

// The forecast panel and the real strike share this maths, so previews never lie.
export function forecast(battle, attacker, defender, opts = {}) {
  const t = terrainAt(battle, defender.x, defender.y);
  const highBonus = terrainAt(battle, attacker.x, attacker.y).high && !attacker.magic ? 1 : 0;
  let power = attacker.atk + highBonus + (opts.powerBonus || 0);
  if (opts.multiplier) power = Math.round(power * opts.multiplier);
  const armour = attacker.magic ? Math.floor(defender.def / 3) : defender.def;
  const dmg = Math.max(1, power - armour - t.def - (defender.shield || 0));
  let hit = 82 + (attacker.skl - defender.spd) * 3 - t.avoid - (defender.smoke || 0);
  hit = Math.max(35, Math.min(100, hit));
  const crit = Math.max(0, Math.min(40, (attacker.skl - 6) * 3));
  const doubles = attacker.spd >= defender.spd + 4;
  const total = dmg * (doubles ? 2 : 1);
  let counter = null;
  if (defender.alive && canHit(defender, attacker) && !opts.noCounter) {
    const back = forecast(battle, defender, attacker, { noCounter: true });
    counter = { dmg: back.dmg, hit: back.hit, doubles: back.doubles, total: back.total };
  }
  return {
    dmg, hit, crit, doubles, total, counter,
    kills: total >= defender.hp,
    terrainName: t.name, terrainDef: t.def, terrainAvoid: t.avoid,
    why: t.avoid ? `${t.name} cover: −${t.avoid}% to be hit, −${t.def} damage` : 'Open ground: no cover',
  };
}

export function strike(battle, attacker, defender, opts = {}) {
  const f = forecast(battle, attacker, defender, opts);
  const events = [];
  const swings = f.doubles ? 2 : 1;
  for (let i = 0; i < swings && defender.alive; i++) {
    const roll = battle.rng() * 100;
    if (roll > f.hit) {
      events.push({ type: 'miss', unit: defender, text: 'MISS', why: f.why });
    } else {
      const crit = battle.rng() * 100 < f.crit;
      const amount = crit ? f.dmg * 2 : f.dmg;
      defender.hp -= amount;
      defender.flash = 1;
      events.push({ type: crit ? 'crit' : 'hit', unit: defender, amount, text: (crit ? 'CRIT ' : '') + amount });
      if (defender.hp <= 0) {
        defender.hp = 0; defender.alive = false;
        events.push({ type: 'death', unit: defender, text: 'FALLEN' });
        if (defender.side === 'enemy') battle.kills++; else battle.losses++;
        attacker.xp += defender.boss ? 60 : 30;
      }
    }
  }
  if (defender.alive && f.counter && !opts.noCounter) {
    const back = strike(battle, defender, attacker, { noCounter: true });
    events.push(...back.map((e) => ({ ...e, counter: true })));
  }
  attacker.xp += 8;
  return events;
}

export function healUnit(target, amount) {
  const before = target.hp;
  target.hp = Math.min(target.maxHp, target.hp + amount);
  return target.hp - before;
}

export function startPhase(battle, side) {
  battle.phase = side;
  for (const u of battle.units) {
    if (u.side !== side || !u.alive) continue;
    u.acted = false; u.moved = false; u.shield = 0; u.smoke = 0;
    if (u.slowed > 0) u.slowed--;
    for (const k of Object.keys(u.cooldowns)) if (u.cooldowns[k] > 0) u.cooldowns[k]--;
    const t = terrainAt(battle, u.x, u.y);
    if (t.heal && u.hp < u.maxHp) {
      const healed = healUnit(u, t.heal);
      battle.log.unshift(`${u.name} rests at the lantern fort (+${healed} HP).`);
    }
    if (t.burn) {
      u.hp -= t.burn; u.flash = 1;
      battle.log.unshift(`Cinder vent scorches ${u.name} for ${t.burn}.`);
      if (u.hp <= 0) { u.hp = 0; u.alive = false; battle.log.unshift(`${u.name} falls to the vent!`); }
    }
  }
}

export function battleOutcome(battle) {
  const enemiesLeft = battle.units.some((u) => u.alive && u.side === 'enemy');
  const lord = battle.units.find((u) => u.lord);
  const alliesLeft = battle.units.some((u) => u.alive && u.side === 'ally');
  if (!enemiesLeft) return 'victory';
  if (!alliesLeft || (lord && !lord.alive)) return 'defeat';
  return null;
}

// --- Enemy AI -------------------------------------------------------------
// Score every reachable square by the best attack from it, preferring kills,
// wounded targets and the cleric; otherwise advance on the nearest lantern.
export function planEnemyMove(battle, unit) {
  const reach = reachableTiles(battle, unit);
  const foes = battle.units.filter((u) => u.alive && u.side === 'ally');
  let best = null;
  for (const tile of reach.tiles) {
    for (const foe of foes) {
      if (!canHit(unit, foe, tile.x, tile.y)) continue;
      const ghost = { ...unit, x: tile.x, y: tile.y };
      const f = forecast(battle, ghost, foe);
      let score = f.total * (f.hit / 100) + (f.kills ? 60 : 0);
      if (foe.lord) score += 18;
      if (foe.cls === 'tideCleric') score += 14;
      score += (foe.maxHp - foe.hp) * 0.5;
      score -= terrainAt(battle, tile.x, tile.y).def * -2;
      if (f.counter) score -= f.counter.total * 0.55;
      if (!best || score > best.score) best = { tile, target: foe, score, forecast: f };
    }
  }
  if (best) return { ...best, path: pathTo(reach, unit, best.tile.x, best.tile.y) };
  // No attack available: close the distance, favouring cover.
  let advance = null;
  for (const tile of reach.tiles) {
    const nearest = Math.min(...foes.map((f) => Math.abs(f.x - tile.x) + Math.abs(f.y - tile.y)));
    const cover = terrainAt(battle, tile.x, tile.y).def * 2 + terrainAt(battle, tile.x, tile.y).avoid / 10;
    const score = -nearest * 4 + cover - tile.cost * 0.1;
    if (!advance || score > advance.score) advance = { tile, target: null, score };
  }
  return { ...advance, path: pathTo(reach, unit, advance.tile.x, advance.tile.y) };
}

export function turnOrder(battle) {
  return [...battle.units]
    .filter((u) => u.alive)
    .sort((a, b) => (b.spd - a.spd) || (a.side === b.side ? a.id - b.id : a.side === 'ally' ? -1 : 1));
}
