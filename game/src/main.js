// Ashen Grid — Lantern War. Game controller: input, phases, abilities,
// campaign flow and the side panels. Rules live in engine.js, art in render.js.

import { COLS, ROWS, TILE, CLASSES, CHAPTERS, UPGRADES } from './data.js';
import {
  newBattle, reachableTiles, pathTo, rangeTiles, canHit, forecast, strike,
  healUnit, startPhase, battleOutcome, planEnemyMove, turnOrder, unitAt,
  terrainAt, inBounds,
} from './engine.js';
import { render, burst, floatText } from './render.js';
import { sfx, startMusic, setSound, soundOn } from './audio.js';

const $ = (id) => document.getElementById(id);
const canvas = $('board');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const shot = params.get('shot');

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const game = {
  battle: null, chapter: 0, bonus: { hp: 0, atk: 0, move: 0 },
  selected: null, reach: null, armed: null, hover: null, cursor: { x: 1, y: 4 },
  busy: false, undo: null, started: false, totalKills: 0, totalTurns: 0,
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const allies = () => game.battle.units.filter((u) => u.alive && u.side === 'ally');
const enemies = () => game.battle.units.filter((u) => u.alive && u.side === 'enemy');

function log(text) {
  game.battle.log.unshift(text);
  $('battleLog').innerHTML = game.battle.log.slice(0, 7).map((l) => `<li>${l}</li>`).join('');
}

let toastTimer = null;
function toast(text) {
  const el = $('toast');
  el.textContent = text;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
}

async function flashPhase(text, enemy = false) {
  const el = $('phaseFlash');
  el.textContent = text;
  el.style.color = enemy ? '#ffb3a3' : '#cfe6ff';
  el.hidden = false;
  sfx.turn();
  await sleep(720);
  el.hidden = true;
}

// --- selection & panels ----------------------------------------------------

function select(unit) {
  game.selected = unit;
  game.armed = null;
  game.reach = unit && !unit.acted && !unit.moved ? reachableTiles(game.battle, unit) : null;
  if (unit) { game.cursor = { x: unit.x, y: unit.y }; sfx.select(); }
  refreshPanels();
}

function viewState() {
  const sel = game.selected;
  let moveTiles = [], range = [], targets = [], path = null;
  if (sel && game.battle.phase === 'player' && !game.busy) {
    if (game.armed) {
      targets = abilityTargets(sel, game.armed).map((t) => ({ x: t.x, y: t.y }));
      range = rangeTiles(sel, sel.x, sel.y, game.armed === 'volley' ? 1 : 0);
    } else if (!sel.acted) {
      if (game.reach && !sel.moved) moveTiles = game.reach.tiles;
      range = rangeTiles(sel);
      targets = enemies().filter((e) => canHit(sel, e));
      if (game.hover && game.reach && !sel.moved &&
          game.reach.tiles.some((t) => t.x === game.hover.x && t.y === game.hover.y)) {
        path = pathTo(game.reach, sel, game.hover.x, game.hover.y);
      }
    }
  }
  return { selected: sel, moveTiles, rangeTiles: range, targetTiles: targets, path, hover: game.hover, cursor: game.cursor };
}

function refreshPanels() {
  const b = game.battle;
  $('chapterTitle').textContent = b.chapter.title;
  $('objectiveText').textContent = b.chapter.objective;
  const pill = $('turnPill');
  pill.textContent = `${b.phase === 'player' ? 'PLAYER' : 'ENEMY'} PHASE · TURN ${b.turn}`;
  pill.classList.toggle('enemy', b.phase !== 'player');

  const order = turnOrder(b);
  $('turnOrder').innerHTML = order.map((u) => {
    const cls = ['order-chip', u.side, u.acted && u.side === 'ally' ? 'done' : '',
      game.selected && game.selected.id === u.id ? 'active' : ''].join(' ');
    return `<div class="${cls}" title="${u.name} — ${CLASSES[u.cls].label}">
      <span class="face">${CLASSES[u.cls].face}</span><b>${u.name}</b><span>${u.hp} HP</span></div>`;
  }).join('');

  const sel = game.selected;
  if (!sel) {
    $('unitName').textContent = 'Select a lantern-bearer';
    $('unitMeta').textContent = 'Click a blue unit, or press Tab to cycle. Blue tiles are moves, red tiles are attack range.';
    $('hpFill').style.width = '0%';
    $('hpText').textContent = '—';
    $('statGrid').innerHTML = '';
    $('abilityRow').innerHTML = '';
  } else {
    const c = CLASSES[sel.cls];
    const t = terrainAt(b, sel.x, sel.y);
    $('unitName').textContent = `${c.face} ${sel.name} — ${c.label}${sel.lord ? ' ★' : ''}${sel.boss ? ' ♛' : ''}`;
    $('unitMeta').textContent = `${c.blurb} Standing on ${t.name}` +
      (t.def ? ` (+${t.def} DEF, +${t.avoid} avoid)` : '') + '.';
    const frac = Math.max(0, sel.hp / sel.maxHp);
    $('hpFill').style.width = `${frac * 100}%`;
    $('hpFill').className = frac < 0.35 ? 'low' : '';
    $('hpText').textContent = `${sel.hp}/${sel.maxHp}`;
    const stats = [['ATK', sel.atk], ['DEF', sel.def + (sel.shield || 0)], ['MOV', sel.move],
      ['RNG', sel.range[0] === sel.range[1] ? sel.range[0] : `${sel.range[0]}–${sel.range[1]}`],
      ['SKL', sel.skl], ['SPD', sel.spd], ['WPN', c.weapon.split(' ')[0]], ['XP', sel.xp]];
    $('statGrid').innerHTML = stats.map(([k, v]) => `<div><b>${v}</b><span>${k}</span></div>`).join('');
    $('abilityRow').innerHTML = sel.side === 'ally'
      ? c.abilities.map((a, i) => {
          const cd = sel.cooldowns[a.id] || 0;
          const dis = sel.acted || cd > 0 || game.busy || b.phase !== 'player';
          return `<button class="ability-btn ${game.armed === a.id ? 'armed' : ''}" data-ability="${a.id}" ${dis ? 'disabled' : ''}>
            <b>${i + 1}. ${a.name}${cd ? ` (${cd})` : ''}</b>${a.desc}</button>`;
        }).join('')
      : '';
    document.querySelectorAll('[data-ability]').forEach((btn) => {
      btn.addEventListener('click', () => armAbility(btn.dataset.ability));
    });
  }
  $('endTurnBtn').disabled = game.busy || b.phase !== 'player' || b.over;
  $('waitBtn').disabled = !sel || sel.side !== 'ally' || sel.acted || game.busy;
  $('undoBtn').disabled = !game.undo || game.busy;
}

function showForecast(attacker, defender, opts = {}) {
  const f = forecast(game.battle, attacker, defender, opts);
  const counter = f.counter
    ? `<div class="fighter"><b>${defender.name} counters</b><span class="dmg">${f.counter.total}</span>
       <span class="sub">${f.counter.hit}% hit${f.counter.doubles ? ' ×2 strikes' : ''}</span></div>`
    : `<div class="fighter"><b>No counter</b><span class="dmg">—</span>
       <span class="sub">${defender.name} cannot reach back</span></div>`;
  $('forecastBody').innerHTML = `
    <div class="vs">
      <div class="fighter"><b>${attacker.name} → ${defender.name}</b>
        <span class="dmg">${f.total} dmg</span>
        <span class="sub">${f.hit}% hit · ${f.crit}% crit${f.doubles ? ' · strikes twice (SPD +4)' : ''}</span></div>
      ${counter}
    </div>
    <div class="note">${f.why}. ${f.kills ? '<span class="kill">This strike defeats ' + defender.name + '.</span>' :
      defender.name + ' would be left on ' + Math.max(0, defender.hp - f.total) + ' HP.'}</div>`;
  return f;
}

function clearForecast() {
  $('forecastBody').textContent =
    'Hover or tap an enemy in range to preview damage, hit chance, terrain cover and the counterattack before you commit.';
}

// --- abilities --------------------------------------------------------------

function abilityTargets(unit, abilityId) {
  const b = game.battle;
  if (abilityId === 'mend') {
    return allies().filter((a) => a.hp < a.maxHp &&
      Math.abs(a.x - unit.x) + Math.abs(a.y - unit.y) <= 2);
  }
  if (abilityId === 'blink') {
    const tiles = [];
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const d = Math.abs(x - unit.x) + Math.abs(y - unit.y);
      if (d >= 1 && d <= 4 && !terrainAt(b, x, y).blocked && !unitAt(b, x, y)) tiles.push({ x, y });
    }
    return tiles;
  }
  if (abilityId === 'volley') {
    const tiles = [];
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const d = Math.abs(x - unit.x) + Math.abs(y - unit.y);
      if (d >= 2 && d <= 4) tiles.push({ x, y });
    }
    return tiles;
  }
  return enemies().filter((e) => canHit(unit, e));
}

async function armAbility(abilityId) {
  const unit = game.selected;
  if (!unit || unit.acted || game.busy) return;
  if (abilityId === 'bulwark' || abilityId === 'smoke' || abilityId === 'sanctuary') {
    await useSelfAbility(unit, abilityId);
    return;
  }
  game.armed = game.armed === abilityId ? null : abilityId;
  if (game.armed) {
    const names = { cleave: 'Cleave', volley: 'Rain Volley', pin: 'Pinning Shot',
      fireball: 'Fireball', blink: 'Ember Blink', mend: 'Mend', backstab: 'Backstab' };
    toast(`${names[abilityId]}: choose a highlighted target (Esc to cancel)`);
  }
  refreshPanels();
}

async function useSelfAbility(unit, abilityId) {
  const spec = CLASSES[unit.cls].abilities.find((a) => a.id === abilityId);
  unit.cooldowns[abilityId] = spec.cd;
  if (abilityId === 'bulwark') {
    unit.shield = 5;
    burst(unit.x, unit.y, '#96c8ff', 14, 1.6);
    floatText(unit.x, unit.y, 'BULWARK +5 DEF', '#96c8ff');
    log(`${unit.name} raises the lantern shield (+5 DEF).`);
    sfx.select();
  } else if (abilityId === 'smoke') {
    unit.smoke = 40;
    burst(unit.x, unit.y, '#d8d8eb', 20, 1.8);
    floatText(unit.x, unit.y, 'SMOKE VEIL', '#e6e2ff');
    log(`${unit.name} vanishes into smoke (+40 avoid).`);
    sfx.miss();
  } else if (abilityId === 'sanctuary') {
    let total = 0;
    for (const a of allies()) {
      if (Math.abs(a.x - unit.x) + Math.abs(a.y - unit.y) <= 2) {
        const healed = healUnit(a, 10);
        total += healed;
        if (healed) { burst(a.x, a.y, '#7ee08a', 12, 1.5); floatText(a.x, a.y, `+${healed}`, '#7ee08a'); }
      }
    }
    log(`${unit.name} rings the tide bell — Sanctuary restores ${total} HP.`);
    sfx.heal();
    unit.acted = true;
  }
  refreshPanels();
  await afterAction(unit);
}

function playStrikeEvents(events, attacker) {
  for (const e of events) {
    if (e.type === 'miss') {
      floatText(e.unit.x, e.unit.y, 'MISS', '#cfd6e8');
      log(`${attacker.name} misses ${e.unit.name} — ${e.why.toLowerCase()}.`);
      sfx.miss();
    } else if (e.type === 'death') {
      burst(e.unit.x, e.unit.y, e.unit.side === 'enemy' ? '#ff7a45' : '#4da3ff', 30, 3);
      floatText(e.unit.x, e.unit.y, 'FALLEN', '#ffd24d');
      log(`${e.unit.name} falls!`);
      sfx.death();
    } else {
      floatText(e.unit.x, e.unit.y, e.text, e.type === 'crit' ? '#ffd24d' : '#fff');
      burst(e.unit.x, e.unit.y, e.counter ? '#ff9a7a' : '#ffe27a', e.type === 'crit' ? 24 : 14, 2.4);
      log(`${attacker.name} hits ${e.unit.name} for ${e.amount}${e.type === 'crit' ? ' (critical!)' : ''}.`);
      if (e.type === 'crit') sfx.crit(); else sfx.hit();
    }
  }
}

async function useTargetAbility(unit, abilityId, target) {
  const spec = CLASSES[unit.cls].abilities.find((a) => a.id === abilityId);
  unit.cooldowns[abilityId] = spec.cd;
  game.armed = null;
  game.busy = true;
  refreshPanels();
  if (abilityId === 'blink') {
    burst(unit.x, unit.y, '#ffb04d', 22, 2.2);
    unit.x = target.x; unit.y = target.y; unit.animX = target.x; unit.animY = target.y;
    unit.moved = true;
    burst(unit.x, unit.y, '#ffb04d', 22, 2.2);
    floatText(unit.x, unit.y, 'BLINK', '#ffb04d');
    log(`${unit.name} blinks through ember to a new square.`);
    sfx.fire();
    game.busy = false;
    select(unit);
    return;
  }
  if (abilityId === 'mend') {
    const healed = healUnit(target, 14);
    burst(target.x, target.y, '#7ee08a', 18, 1.7);
    floatText(target.x, target.y, `+${healed} HP`, '#7ee08a');
    log(`${unit.name} mends ${target.name} for ${healed} HP.`);
    sfx.heal();
  } else if (abilityId === 'volley') {
    sfx.fire();
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = target.x + dx, y = target.y + dy;
      if (inBounds(x, y)) burst(x, y, '#a8e6a1', 7, 1.8);
    }
    await sleep(260);
    for (const e of enemies().filter((en) => Math.abs(en.x - target.x) <= 1 && Math.abs(en.y - target.y) <= 1)) {
      playStrikeEvents(strike(game.battle, unit, e, { powerBonus: -3, noCounter: true }), unit);
    }
    log(`${unit.name} rains arrows over the marked ground.`);
  } else if (abilityId === 'fireball' || abilityId === 'cleave') {
    if (abilityId === 'fireball') sfx.fire();
    const events = strike(game.battle, unit, target, abilityId === 'fireball' ? { powerBonus: 2 } : {});
    playStrikeEvents(events, unit);
    await sleep(300);
    for (const e of enemies().filter((en) => en !== target &&
        Math.abs(en.x - target.x) + Math.abs(en.y - target.y) === 1)) {
      const splash = Math.max(1, Math.round(unit.atk / 2) - Math.floor(e.def / 2));
      e.hp -= splash; e.flash = 1;
      floatText(e.x, e.y, `${abilityId === 'fireball' ? '🔥' : '⚔'} ${splash}`, '#ffb04d');
      burst(e.x, e.y, '#ff7a45', 14, 2.2);
      log(`${abilityId === 'fireball' ? 'Fireball splash' : 'Cleave'} catches ${e.name} for ${splash}.`);
      if (e.hp <= 0) {
        e.hp = 0; e.alive = false; game.battle.kills++;
        burst(e.x, e.y, '#ff7a45', 28, 3);
        log(`${e.name} falls!`); sfx.death();
      }
    }
  } else if (abilityId === 'pin') {
    playStrikeEvents(strike(game.battle, unit, target, { powerBonus: -2 }), unit);
    if (target.alive) {
      target.slowed = 2;
      floatText(target.x, target.y, 'PINNED', '#a8e6a1');
      log(`${target.name} is pinned — movement halved.`);
    }
  } else if (abilityId === 'backstab') {
    const flanked = allies().some((a) => a !== unit &&
      Math.abs(a.x - target.x) + Math.abs(a.y - target.y) === 1);
    const mult = flanked ? 2 : 1.5;
    floatText(unit.x, unit.y, flanked ? 'FLANKED ×2' : 'BACKSTAB ×1.5', '#cdbfff');
    playStrikeEvents(strike(game.battle, unit, target, { multiplier: mult }), unit);
  }
  unit.acted = true;
  game.busy = false;
  await afterAction(unit);
}

// --- core actions -----------------------------------------------------------

async function animatePath(unit, path) {
  for (const step of path.slice(1)) {
    unit.facing = step.x === unit.x ? unit.facing : Math.sign(step.x - unit.x);
    unit.x = step.x; unit.y = step.y;
    sfx.move();
    await sleep(105);
  }
  unit.animX = unit.x; unit.animY = unit.y;
}

async function moveSelected(tile) {
  const unit = game.selected;
  game.undo = { unit, x: unit.x, y: unit.y };
  game.busy = true;
  refreshPanels();
  await animatePath(unit, pathTo(game.reach, unit, tile.x, tile.y));
  unit.moved = true;
  game.busy = false;
  const t = terrainAt(game.battle, unit.x, unit.y);
  log(`${unit.name} moves to ${t.name}. Now strike, use an ability, or Wait.`);
  select(unit);
  const foe = enemies().find((e) => canHit(unit, e));
  if (foe) showForecast(unit, foe);
}

async function attackSelected(defender) {
  const unit = game.selected;
  game.busy = true;
  game.undo = null;
  refreshPanels();
  unit.facing = Math.sign(defender.x - unit.x) || unit.facing;
  await sleep(180);
  playStrikeEvents(strike(game.battle, unit, defender), unit);
  unit.acted = true;
  game.busy = false;
  await afterAction(unit);
}

async function afterAction(unit) {
  refreshPanels();
  if (await checkOutcome()) return;
  if (game.battle.phase === 'player') {
    const next = allies().find((a) => !a.acted);
    if (next) select(next);
    else { game.selected = null; refreshPanels(); toast('All lantern-bearers have acted — End turn when ready.'); }
  }
}

async function checkOutcome() {
  const outcome = battleOutcome(game.battle);
  if (!outcome) return false;
  game.battle.over = true;
  game.totalKills += game.battle.kills;
  game.totalTurns += game.battle.turn;
  refreshPanels();
  await sleep(650);
  if (outcome === 'victory') {
    sfx.victory();
    for (const a of allies()) burst(a.x, a.y, '#ffd24d', 20, 2.6);
    if (game.chapter >= CHAPTERS.length - 1) {
      showOverlay({
        eyebrow: 'THE LAST LANTERN IS LIT',
        title: '🏮 Ashen Grid — Victory!',
        text: 'The Warden’s brand goes dark and every lantern on the causeway answers, ' +
          'one by one, all the way home. Mira rings the tide bell over a quiet grid.',
        stats: [[game.totalTurns, 'turns'], [game.totalKills, 'foes defeated'],
          [`${allies().length}/5`, 'lanterns standing']],
        button: 'Play the campaign again',
        onButton: () => { game.chapter = 0; game.bonus = { hp: 0, atk: 0, move: 0 };
          game.totalKills = 0; game.totalTurns = 0; startChapter(0, true); },
      });
    } else {
      showOverlay({
        eyebrow: `CHAPTER ${['I', 'II', 'III'][game.chapter]} COMPLETE`,
        title: 'The lanterns hold. ✦',
        text: `Routed in ${game.battle.turn} turns with ${allies().length} of 5 lantern-bearers standing. ` +
          'Choose one blessing before the next chapter:',
        stats: [[game.battle.turn, 'turns'], [game.battle.kills, 'foes defeated'],
          [`${allies().length}/5`, 'standing']],
        choices: UPGRADES.map((up) => ({
          name: up.name, desc: up.desc,
          onPick: () => { game.bonus[up.id] += up.id === 'hp' ? 6 : up.id === 'atk' ? 2 : 1;
            game.chapter++; startChapter(game.chapter, true); },
        })),
        button: null,
      });
    }
  } else {
    sfx.defeat();
    showOverlay({
      eyebrow: 'THE GRID GOES DARK',
      title: 'Mira has fallen…',
      text: 'Without the tide bell the ash closes over the causeway. ' +
        'Re-light the lanterns and try the chapter again — check the forecast, use the trees, pin the wolves.',
      stats: [[game.battle.turn, 'turns survived'], [game.battle.kills, 'foes defeated'],
        [`${enemies().length}`, 'raiders left']],
      button: 'Retry this chapter',
      onButton: () => startChapter(game.chapter, true),
    });
  }
  return true;
}

async function enemyPhase() {
  const b = game.battle;
  game.selected = null;
  game.undo = null;
  startPhase(b, 'enemy');
  refreshPanels();
  await flashPhase('ENEMY PHASE', true);
  for (const unit of b.units.filter((u) => u.side === 'enemy')) {
    if (!unit.alive || b.over) continue;
    game.selected = unit;
    refreshPanels();
    const plan = planEnemyMove(b, unit);
    await sleep(240);
    if (plan.path && plan.path.length > 1) await animatePath(unit, plan.path);
    unit.moved = true;
    if (plan.target && plan.target.alive && canHit(unit, plan.target)) {
      showForecast(unit, plan.target);
      unit.facing = Math.sign(plan.target.x - unit.x) || unit.facing;
      await sleep(330);
      playStrikeEvents(strike(b, unit, plan.target), unit);
      log(`${unit.name} strikes at ${plan.target.name}.`);
    } else {
      log(`${unit.name} advances through the ash.`);
    }
    unit.acted = true;
    refreshPanels();
    await sleep(300);
    if (await checkOutcome()) return;
  }
  b.turn++;
  startPhase(b, 'player');
  game.selected = null;
  clearForecast();
  refreshPanels();
  await flashPhase(`PLAYER PHASE · TURN ${b.turn}`);
  const first = allies().find((a) => !a.acted);
  if (first) select(first);
  if (await checkOutcome()) return;
}

// --- overlay / chapter flow -------------------------------------------------

let overlayAction = null;
function showOverlay({ eyebrow, title, text, stats = [], choices = null, button, onButton }) {
  $('overlayEyebrow').textContent = eyebrow;
  $('overlayTitle').textContent = title;
  $('overlayText').textContent = text;
  $('overlayStats').innerHTML = stats.map(([v, k]) => `<div><b>${v}</b><span>${k}</span></div>`).join('');
  const choiceBox = $('overlayChoices');
  choiceBox.innerHTML = '';
  if (choices) {
    for (const choice of choices) {
      const btn = document.createElement('button');
      btn.className = 'choice-btn';
      btn.innerHTML = `<b>${choice.name}</b>${choice.desc}`;
      btn.addEventListener('click', () => { hideOverlay(); choice.onPick(); });
      choiceBox.appendChild(btn);
    }
  }
  const mainBtn = $('overlayBtn');
  mainBtn.hidden = !button;
  if (button) mainBtn.textContent = button;
  overlayAction = onButton || null;
  $('overlay').hidden = false;
}
function hideOverlay() { $('overlay').hidden = true; }
$('overlayBtn').addEventListener('click', () => {
  hideOverlay();
  if (overlayAction) overlayAction();
});

function startChapter(index, announce) {
  game.chapter = index;
  game.battle = newBattle(index, game.bonus, mulberry(1234 + index * 777));
  game.selected = null;
  game.armed = null;
  game.undo = null;
  game.busy = false;
  $('battleLog').innerHTML = '';
  log(`${game.battle.chapter.title} — ${game.battle.chapter.objective}`);
  refreshPanels();
  clearForecast();
  if (announce && !shot) {
    showOverlay({
      eyebrow: 'ASHEN GRID · LANTERN WAR',
      title: game.battle.chapter.title.split('—')[1].trim(),
      text: game.battle.chapter.intro,
      stats: [[allies().length, 'lantern-bearers'], [enemies().length, 'ashen foes'],
        ['12×9', 'the grid']],
      button: `Begin ${game.battle.chapter.title.split('—')[0].trim()}`,
      onButton: async () => {
        startMusic();
        await flashPhase('PLAYER PHASE · TURN 1');
        const first = allies()[0];
        if (first) select(first);
      },
    });
  }
}

// --- input ------------------------------------------------------------------

function tileFromEvent(event) {
  const rect = canvas.getBoundingClientRect();
  const x = Math.floor((event.clientX - rect.left) / rect.width * COLS);
  const y = Math.floor((event.clientY - rect.top) / rect.height * ROWS);
  return inBounds(x, y) ? { x, y } : null;
}

async function handleTile(tile) {
  const b = game.battle;
  if (!tile || game.busy || b.over || b.phase !== 'player' || !$('overlay').hidden) return;
  game.cursor = tile;
  const clicked = unitAt(b, tile.x, tile.y);
  const sel = game.selected;

  if (sel && game.armed) {
    const targets = abilityTargets(sel, game.armed);
    const target = game.armed === 'volley' || game.armed === 'blink'
      ? targets.find((t) => t.x === tile.x && t.y === tile.y)
      : targets.find((t) => t.x === tile.x && t.y === tile.y);
    if (target) { await useTargetAbility(sel, game.armed, target); return; }
    toast('That square is not a valid target — Esc cancels the ability.');
    return;
  }

  if (clicked && clicked.side === 'ally') {
    if (clicked.acted) { toast(`${clicked.name} has already acted this turn.`); select(clicked); return; }
    select(clicked);
    return;
  }
  if (sel && clicked && clicked.side === 'enemy') {
    if (canHit(sel, clicked) && !sel.acted) { showForecast(sel, clicked); await attackSelected(clicked); return; }
    select(clicked);
    showForecast(clicked, sel);
    toast(sel.acted ? `${sel.name} has acted.` : `${clicked.name} is out of ${sel.name}’s range — move closer (blue tiles).`);
    return;
  }
  if (clicked && clicked.side === 'enemy') { select(clicked); return; }
  if (sel && sel.side === 'ally' && !sel.acted && !sel.moved && game.reach &&
      game.reach.tiles.some((t) => t.x === tile.x && t.y === tile.y)) {
    await moveSelected(tile);
    return;
  }
  if (sel) {
    const t = terrainAt(b, tile.x, tile.y);
    toast(`${t.name}: move cost ${t.cost > 90 ? 'impassable' : t.cost}` +
      (t.def ? `, +${t.def} DEF, +${t.avoid} avoid` : '') + '.');
  }
}

canvas.addEventListener('click', (e) => handleTile(tileFromEvent(e)));
canvas.addEventListener('mousemove', (e) => {
  game.hover = tileFromEvent(e);
  const sel = game.selected;
  if (sel && sel.side === 'ally' && game.hover && !game.busy) {
    const foe = unitAt(game.battle, game.hover.x, game.hover.y);
    if (foe && foe.side === 'enemy' && canHit(sel, foe)) {
      const opts = game.armed === 'backstab' ? { multiplier: 1.5 } : {};
      showForecast(sel, foe, opts);
    }
  }
});
canvas.addEventListener('mouseleave', () => { game.hover = null; });

$('endTurnBtn').addEventListener('click', async () => {
  if (game.busy || game.battle.phase !== 'player') return;
  game.busy = true;
  refreshPanels();
  await enemyPhase();
  game.busy = false;
  refreshPanels();
});
$('waitBtn').addEventListener('click', async () => {
  const sel = game.selected;
  if (!sel || sel.acted) return;
  sel.acted = true;
  game.undo = null;
  log(`${sel.name} waits, lantern raised.`);
  await afterAction(sel);
});
$('undoBtn').addEventListener('click', () => {
  if (!game.undo) return;
  const { unit, x, y } = game.undo;
  unit.x = x; unit.y = y; unit.animX = x; unit.animY = y; unit.moved = false;
  game.undo = null;
  log(`${unit.name} steps back — move undone.`);
  select(unit);
});
$('soundBtn').addEventListener('click', () => {
  const on = setSound(!soundOn());
  $('soundBtn').textContent = `Sound: ${on ? 'On' : 'Off'}`;
  if (on) startMusic();
});
$('helpBtn').addEventListener('click', () => {
  showOverlay({
    eyebrow: 'HOW TO PLAY',
    title: 'Light every lantern 🏮',
    text: 'Each turn: select a blue lantern-bearer, move on the blue tiles, then attack a red-highlighted ' +
      'enemy or use an ability (keys 1–3). The forecast always tells the truth — damage, hit %, cover and ' +
      'the counterattack. Forest and crags give cover, high ground adds +1 ATK, forts heal, vents burn. ' +
      'Archers cannot shoot adjacent foes; mages ignore armour; scouts strike twice as hard when flanking. ' +
      'Defeat every raider in all 3 chapters and keep Mira ★ alive.',
    stats: [['Tab', 'next unit'], ['Esc', 'cancel'], ['W', 'wait']],
    button: 'Back to the grid',
    onButton: () => {},
  });
});

document.addEventListener('keydown', async (e) => {
  if (!$('overlay').hidden) {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('overlayBtn').click(); }
    return;
  }
  const k = e.key.toLowerCase();
  if (k === 'arrowup' || k === 'w' && e.shiftKey) game.cursor.y = Math.max(0, game.cursor.y - 1);
  else if (k === 'arrowdown') game.cursor.y = Math.min(ROWS - 1, game.cursor.y + 1);
  else if (k === 'arrowleft') game.cursor.x = Math.max(0, game.cursor.x - 1);
  else if (k === 'arrowright') game.cursor.x = Math.min(COLS - 1, game.cursor.x + 1);
  else if (k === 'enter') { await handleTile({ ...game.cursor }); return; }
  else if (k === 'tab') {
    e.preventDefault();
    const ready = allies().filter((a) => !a.acted);
    if (ready.length) {
      const idx = game.selected ? ready.findIndex((a) => a.id === game.selected.id) : -1;
      select(ready[(idx + 1) % ready.length]);
    }
    return;
  } else if (k === 'escape') {
    if (game.armed) { game.armed = null; refreshPanels(); }
    else if (game.undo) $('undoBtn').click();
    else { game.selected = null; refreshPanels(); }
    return;
  } else if (k === 'w') { $('waitBtn').click(); return; }
  else if (k === ' ') { e.preventDefault(); $('endTurnBtn').click(); return; }
  else if (['1', '2', '3'].includes(k) && game.selected && game.selected.side === 'ally') {
    const ability = CLASSES[game.selected.cls].abilities[Number(k) - 1];
    if (ability) await armAbility(ability.id);
    return;
  } else return;
  e.preventDefault();
  game.hover = { ...game.cursor };
  const foe = unitAt(game.battle, game.cursor.x, game.cursor.y);
  if (foe && game.selected && foe.side !== game.selected.side && canHit(game.selected, foe)) {
    showForecast(game.selected, foe);
  }
});

// --- render loop --------------------------------------------------------------

function frame(time) {
  for (const u of game.battle.units) {
    u.animX += (u.x - u.animX) * 0.22;
    u.animY += (u.y - u.animY) * 0.22;
    if (u.flash > 0) u.flash = Math.max(0, u.flash - 0.045);
  }
  render(ctx, game.battle, viewState(), time);
  requestAnimationFrame(frame);
}

// --- screenshot staging (real renders of staged mid-battle states) -----------

function stageShot(name) {
  const b = game.battle;
  const byName = (n) => b.units.find((u) => u.name === n);
  const place = (n, x, y, hp) => {
    const u = byName(n);
    if (u) { u.x = x; u.y = y; u.animX = x; u.animY = y; if (hp) u.hp = hp; }
    return u;
  };
  if (name === 'cover') {
    place('Bram', 4, 4); place('Sella', 3, 2); place('Odo', 3, 6);
    place('Mira', 2, 4); place('Wren', 6, 6);
    place('Ghor', 5, 4, 29); place('Vex', 9, 2); place('Emberfang', 8, 6, 17);
    place('Sut', 10, 5); place('Malk', 8, 2); place('Ashpaw', 10, 7);
    b.turn = 3;
    log('Sella pins Emberfang — movement halved.');
    log('Bram holds the bridge. The forecast says Ghor cannot break him.');
    log('Turn 3 — the causeway is ours to lose.');
    select(byName('Bram'));
    showForecast(byName('Bram'), byName('Ghor'));
    game.hover = { x: 6, y: 4 };
  } else if (name === 'battle') {
    startChapter(2, false);
    const bb = game.battle;
    const bn = (n) => bb.units.find((u) => u.name === n);
    const bp = (n, x, y, hp) => { const u = bn(n); u.x = x; u.y = y; u.animX = x; u.animY = y; if (hp) u.hp = hp; return u; };
    bp('Bram', 6, 4, 27); bp('Sella', 4, 6); bp('Odo', 5, 3); bp('Mira', 5, 6, 21); bp('Wren', 7, 4);
    bp('Ash Warden', 5, 1, 41); bp('Ghor', 4, 2, 22); bp('Malk', 7, 2); bp('Sut', 3, 3);
    bp('Vex', 8, 3, 15); bp('Emberfang', 2, 5); bp('Ashpaw', 9, 5);
    bb.turn = 6;
    log('Odo blinks in — Fireball splashes Ghor and the Warden!');
    log('Wren flanks Malk for double damage.');
    log('Mira’s Sanctuary restores the line.');
    burst(5, 2, '#ff7a45', 34, 3.2);
    burst(4, 2, '#ffb04d', 22, 2.6);
    floatText(5, 1, '🔥 11', '#ffb04d');
    floatText(4, 2, 'CRIT 14', '#ffd24d');
    select(bn('Odo'));
    game.armed = 'fireball';
    showForecast(bn('Odo'), bn('Ash Warden'), { powerBonus: 2 });
    refreshPanels();
  } else if (name === 'forecast') {
    place('Bram', 3, 4); place('Sella', 4, 4); place('Odo', 3, 6);
    place('Mira', 2, 4); place('Wren', 6, 6, 19);
    place('Ghor', 7, 4, 18); place('Vex', 9, 2); place('Emberfang', 8, 6);
    place('Sut', 10, 5); place('Malk', 8, 2, 30); place('Ashpaw', 10, 7);
    b.turn = 4;
    log('Wren is wounded — Mira, keep her in bell range.');
    log('Sella has the high crag: +1 ATK, and Ghor cannot counter.');
    select(byName('Sella'));
    showForecast(byName('Sella'), byName('Ghor'));
    game.hover = { x: 7, y: 4 };
  } else if (name === 'victory') {
    place('Bram', 6, 4); place('Sella', 3, 3); place('Odo', 3, 5);
    place('Mira', 3, 4); place('Wren', 7, 4);
    for (const e of enemies()) { e.alive = false; e.hp = 0; }
    b.turn = 7; b.kills = 6;
    log('The last raider flees into the ash.');
    select(byName('Mira'));
    for (const a of allies()) burst(a.x, a.y, '#ffd24d', 16, 2.4);
    showOverlay({
      eyebrow: 'CHAPTER I COMPLETE',
      title: 'The lanterns hold. ✦',
      text: 'Routed in 7 turns with 5 of 5 lantern-bearers standing. Choose one blessing before the next chapter:',
      stats: [[7, 'turns'], [6, 'foes defeated'], ['5/5', 'standing']],
      choices: UPGRADES.map((up) => ({ name: up.name, desc: up.desc, onPick: () => {} })),
      button: null,
    });
  }
}

startChapter(0, !shot);
if (shot) stageShot(shot);
requestAnimationFrame(frame);
