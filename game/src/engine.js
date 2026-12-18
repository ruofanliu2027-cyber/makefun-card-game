// Ember & Tide rules engine: game state, playing cards, combos, the moon
// phase, fatigue, and the Warden's card-choosing brain. No DOM in here —
// render.js draws whatever this module computes, main.js drives the turns.

import { SUITS, SUIT_ORDER, buildDeck, comboFor, comboText, makeCard } from './cards.js';

export const DIFFICULTIES = {
  apprentice: { id: 'apprentice', label: 'Apprentice', playerLife: 26, aiLife: 20, aiEnergyBonus: 0,
                blurb: 'A gentle Warden. You start with 26 life, it with 20.' },
  warden:     { id: 'warden', label: 'Warden', playerLife: 24, aiLife: 24, aiEnergyBonus: 0,
                blurb: 'The true duel. 24 life each, best play wins.' },
  stormlord:  { id: 'stormlord', label: 'Stormlord', playerLife: 24, aiLife: 28, aiEnergyBonus: 1,
                blurb: '28 life and +1 energy every turn. Bring combos.' },
};

export const HAND_LIMIT = 7;
export const OPENING_HAND = 5;

// Small seeded RNG so screenshot staging and tests are reproducible.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled(deck, rng) {
  const cards = [...deck];
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

function makeDuellist(name, life, rng) {
  return {
    name, life, maxLife: life, shield: 0,
    energy: 0, maxEnergy: 3,
    hand: [], deck: shuffled(buildDeck(), rng), discard: [],
    playedThisTurn: [], fatigue: 0,
  };
}

export function moonSuit(state) {
  return SUIT_ORDER[(state.round - 1) % SUIT_ORDER.length];
}

// Moon-phase cards cost 1 less (minimum 1) and hit 2 harder on their
// primary effect, so holding a card for its moon is a real choice.
export function effectiveCost(state, card) {
  return card.suit === moonSuit(state) ? Math.max(1, card.cost - 1) : card.cost;
}

export function createGame(difficultyId = 'warden', seed = Date.now() % 2147483647) {
  const diff = DIFFICULTIES[difficultyId] || DIFFICULTIES.warden;
  const rng = mulberry32(seed);
  const state = {
    phase: 'playing', winner: null, difficulty: diff.id,
    round: 1, turn: 'player', rng,
    player: makeDuellist('You', diff.playerLife, rng),
    ai: makeDuellist('The Warden', diff.aiLife, rng),
    log: [], lastPlayed: { player: null, ai: null },
    stats: { playerCards: 0, aiCards: 0, playerCombos: 0, aiCombos: 0, biggestHit: 0 },
    aiEnergyBonus: diff.aiEnergyBonus,
  };
  drawCards(state, 'player', OPENING_HAND);
  drawCards(state, 'ai', OPENING_HAND);
  beginTurn(state, 'player');
  logLine(state, `Round 1 — the ${SUITS[moonSuit(state)].name} moon rises. Your move.`);
  return state;
}

export function opponentOf(side) {
  return side === 'player' ? 'ai' : 'player';
}

export function logLine(state, text) {
  state.log.push(text);
  if (state.log.length > 30) state.log.shift();
}

export function drawCards(state, side, count) {
  const who = state[side];
  const events = [];
  for (let i = 0; i < count; i++) {
    if (who.deck.length === 0) {
      who.fatigue += 1;
      const hurt = applyDamage(state, side, who.fatigue);
      events.push({ type: 'fatigue', side, amount: who.fatigue });
      logLine(state, `${who.name} is out of cards — fatigue bites for ${hurt}.`);
      if (checkEnd(state)) break;
      continue;
    }
    const card = who.deck.pop();
    if (who.hand.length < HAND_LIMIT) who.hand.push(card);
    else who.discard.push(card);
  }
  return events;
}

// Damage eats shield first; returns life actually lost.
export function applyDamage(state, side, amount) {
  const who = state[side];
  const blocked = Math.min(who.shield, amount);
  who.shield -= blocked;
  const lost = amount - blocked;
  who.life = Math.max(0, who.life - lost);
  return lost;
}

function heal(who, amount) {
  const before = who.life;
  who.life = Math.min(who.maxLife, who.life + amount);
  return who.life - before;
}

export function checkEnd(state) {
  if (state.phase === 'over') return true;
  if (state.ai.life <= 0 && state.player.life > 0) state.winner = 'player';
  else if (state.player.life <= 0 && state.ai.life > 0) state.winner = 'ai';
  else if (state.player.life <= 0 && state.ai.life <= 0) state.winner = 'draw';
  if (state.winner) {
    state.phase = 'over';
    return true;
  }
  return false;
}

// What playing this card right now would do, for hover forecasts and the AI.
// Returns the raw numbers plus combo/resonance/moon flags.
export function previewCard(state, side, card) {
  const who = state[side];
  const v = card.value;
  const moon = card.suit === moonSuit(state);
  const boost = moon ? 2 : 0;
  const sameSuitBefore = who.playedThisTurn.filter((c) => c.suit === card.suit).length;
  const resonance = sameSuitBefore > 0;
  const resBonus = resonance ? 3 : 0;
  const prev = who.playedThisTurn[who.playedThisTurn.length - 1];
  const combo = prev ? comboFor(prev.suit, card.suit) : null;

  const out = { damage: 0, heal: 0, shield: 0, draw: 0, moon, resonance, combo,
                cost: effectiveCost(state, card) };
  if (card.suit === 'ember') out.damage = v + boost + resBonus;
  if (card.suit === 'tide') {
    out.heal = Math.ceil(v * 0.6) + (moon ? 1 : 0) + (resonance ? 2 : 0);
    out.shield = Math.floor(v * 0.4) + (moon ? 1 : 0) + (resonance ? 1 : 0);
  }
  if (card.suit === 'stone') {
    out.shield = v + boost + resBonus;
    if (v >= 8) out.damage = 2;
  }
  if (card.suit === 'gale') {
    out.damage = Math.ceil(v / 2) + (moon ? 1 : 0) + (resonance ? 2 : 0);
    out.draw = v >= 8 ? 2 : 1;
  }
  if (combo) {
    out.damage += combo.damage || 0;
    out.shield += combo.shield || 0;
    out.heal += combo.heal || 0;
    out.draw += combo.draw || 0;
  }
  return out;
}

export function forecastText(state, side, card) {
  const p = previewCard(state, side, card);
  const parts = [];
  if (p.damage) parts.push(`${p.damage} damage`);
  if (p.heal) parts.push(`heal ${p.heal}`);
  if (p.shield) parts.push(`+${p.shield} shield`);
  if (p.draw) parts.push(`draw ${p.draw}`);
  const tags = [];
  if (p.moon) tags.push(`${SUITS[card.suit].name} moon`);
  if (p.resonance) tags.push('Resonance +3');
  if (p.combo) tags.push(`${p.combo.name}: ${comboText(p.combo)}`);
  return { main: parts.join(' · '), tags };
}

export function canPlay(state, side, card) {
  return state.phase === 'playing' && state.turn === side &&
         effectiveCost(state, card) <= state[side].energy;
}

// Play hand[index] for `side`. Returns event objects for sound/animation.
export function playCard(state, side, index) {
  const who = state[side];
  const foeSide = opponentOf(side);
  const card = who.hand[index];
  if (!card || !canPlay(state, side, card)) return null;
  const p = previewCard(state, side, card);
  who.energy -= p.cost;
  who.hand.splice(index, 1);
  who.playedThisTurn.push(card);
  who.discard.push(card);
  state.lastPlayed[side] = card;
  if (side === 'player') state.stats.playerCards += 1; else state.stats.aiCards += 1;
  if (p.combo || p.resonance) {
    if (side === 'player') state.stats.playerCombos += 1; else state.stats.aiCombos += 1;
  }

  const events = [{ type: 'play', side, card, combo: p.combo, resonance: p.resonance }];
  let lifeLost = 0;
  if (p.damage) {
    lifeLost = applyDamage(state, foeSide, p.damage);
    if (side === 'player') state.stats.biggestHit = Math.max(state.stats.biggestHit, p.damage);
    events.push({ type: 'damage', side: foeSide, amount: p.damage, lifeLost });
  }
  if (p.shield) who.shield = Math.min(30, who.shield + p.shield);
  const healed = p.heal ? heal(who, p.heal) : 0;
  if (p.draw) events.push(...drawCards(state, side, p.draw));

  const bits = [];
  if (p.damage) bits.push(`${p.damage} dmg${lifeLost < p.damage ? ` (${p.damage - lifeLost} blocked)` : ''}`);
  if (healed) bits.push(`+${healed} life`);
  if (p.shield) bits.push(`+${p.shield} shield`);
  if (p.draw) bits.push(`draw ${p.draw}`);
  const flourish = p.combo ? ` — ${p.combo.name}!` : p.resonance ? ' — Resonance!' : '';
  logLine(state, `${who.name} played ${card.name} (${SUITS[card.suit].shape}${card.value}): ${bits.join(', ')}.${flourish}`);
  checkEnd(state);
  return events;
}

export function beginTurn(state, side) {
  const who = state[side];
  state.turn = side;
  who.playedThisTurn = [];
  // Energy grows every two rounds, capped at 6, so late hands open up.
  who.maxEnergy = Math.min(6, 3 + Math.floor((state.round - 1) / 2));
  who.energy = who.maxEnergy + (side === 'ai' ? state.aiEnergyBonus : 0);
  // Shield halves at the start of your own turn: bank it, don't hoard it.
  who.shield = Math.floor(who.shield / 2);
  // Draw back up to a full hand; the opening hands are already dealt.
  const need = Math.max(0, OPENING_HAND - who.hand.length);
  if (need > 0 && state.round > 1) drawCards(state, side, need);
}

export function endTurn(state, side) {
  if (state.phase !== 'playing') return;
  if (side === 'ai') {
    state.round += 1;
    logLine(state, `Round ${state.round} — the ${SUITS[moonSuit(state)].name} moon rises.`);
    beginTurn(state, 'player');
  } else {
    beginTurn(state, 'ai');
  }
}

// ---- The Warden's brain -------------------------------------------------
// Scores every affordable card in context: lethal first, healing when hurt,
// shield against a threatening open hand, combos and moon discounts counted,
// big cards held back when they would waste energy. Apprentice picks among
// the top three with some randomness; Stormlord always takes the best line.

function scoreCard(state, side, card) {
  const who = state[side];
  const foe = state[opponentOf(side)];
  const p = previewCard(state, side, card);
  let score = 0;
  const throughShield = Math.max(0, p.damage - foe.shield);
  score += throughShield * 3 + Math.min(p.damage, foe.shield) * 1.2;
  if (throughShield >= foe.life && foe.life > 0) score += 500; // lethal
  const missing = who.maxLife - who.life;
  score += Math.min(p.heal, missing) * (who.life <= 8 ? 3.2 : 1.8);
  // Shield is worth more when the foe's open hand is holding real damage.
  const threat = foe.hand.reduce((sum, c) =>
    sum + (c.suit === 'ember' ? c.value : c.suit === 'gale' ? Math.ceil(c.value / 2) : 0), 0);
  score += p.shield * (threat >= 12 ? 1.6 : 0.9);
  score += p.draw * 4;
  if (p.combo) score += 6;
  if (p.resonance) score += 4;
  if (p.moon) score += 3;
  // Efficiency: prefer spending energy well, and don't burn a 10 into a
  // full shield or heal at full life.
  score -= p.cost * 1.1;
  if (card.value >= 9 && throughShield === 0 && p.damage > 0) score -= 8;
  if (p.heal > 0 && missing === 0) score -= 6;
  // Sequencing: a cheap opener that unlocks a combo for the next card is
  // worth a nudge, so the Warden visibly sets up two-card lines.
  const unlocks = who.hand.some((other) => other !== card &&
    effectiveCost(state, other) <= who.energy - p.cost && comboFor(card.suit, other.suit));
  if (unlocks && who.playedThisTurn.length === 0) score += 3.5;
  return score;
}

export function chooseAiCard(state) {
  const who = state.ai;
  const options = who.hand
    .map((card, index) => ({ card, index, score: scoreCard(state, 'ai', card) }))
    .filter((o) => canPlay(state, 'ai', o.card))
    .sort((a, b) => b.score - a.score);
  if (options.length === 0) return -1;
  const best = options[0];
  // Stop playing when nothing left is worth the card (save it for its moon),
  // unless energy would otherwise rot and the card is cheap.
  if (best.score < 2.5 && effectiveCost(state, best.card) >= 3) return -1;
  if (state.difficulty === 'apprentice' && options.length > 1 && state.rng() < 0.45) {
    const pick = options[Math.floor(state.rng() * Math.min(3, options.length))];
    return pick.index;
  }
  return best.index;
}

// ---- Screenshot staging -------------------------------------------------
// Deterministic mid-duel / end states for the entry screenshots. These are
// real game states rendered by the normal renderer, just dealt by hand.

function handOf(specs) {
  return specs.map(([suit, value]) => makeCard(suit, value));
}

export function stagedState(kind) {
  const state = createGame('warden', 20261218);
  state.round = 4;
  state.player.life = 17; state.player.shield = 6;
  state.ai.life = 14; state.ai.shield = 4;
  state.player.hand = handOf([['ember', 8], ['tide', 6], ['gale', 9], ['stone', 5], ['ember', 4], ['tide', 10]]);
  state.ai.hand = handOf([['stone', 9], ['ember', 7], ['gale', 5], ['tide', 8], ['ember', 3]]);
  state.player.deck = state.player.deck.slice(0, 19);
  state.ai.deck = state.ai.deck.slice(0, 21);
  state.player.discard = handOf([['gale', 4], ['stone', 7], ['ember', 6]]);
  state.ai.discard = handOf([['tide', 5], ['ember', 9]]);
  state.lastPlayed.player = makeCard('gale', 7);
  state.lastPlayed.ai = makeCard('stone', 8);
  state.player.playedThisTurn = [makeCard('gale', 7)];
  state.player.energy = 4; state.player.maxEnergy = 4;
  state.ai.energy = 0; state.ai.maxEnergy = 4;
  state.turn = 'player';
  state.stats = { playerCards: 11, aiCards: 10, playerCombos: 3, aiCombos: 2, biggestHit: 12 };
  state.log = [
    'The Warden played Obsidian Keep (■9): +9 shield.',
    'You played Cyclone Step (◆7): 4 dmg, draw 1.',
    'Round 4 — the Gale moon rises. Wildfire is waiting: Gale → Ember.',
  ];
  if (kind === 'win') {
    state.phase = 'over'; state.winner = 'player';
    state.ai.life = 0; state.ai.shield = 0; state.player.life = 9;
    state.lastPlayed.player = makeCard('ember', 10);
    state.log.push('You played Sunfall (▲10): 12 dmg — Wildfire!');
  }
  if (kind === 'loss') {
    state.phase = 'over'; state.winner = 'ai';
    state.player.life = 0; state.player.shield = 0; state.ai.life = 6;
    state.lastPlayed.ai = makeCard('ember', 9);
    state.log.push('The Warden played Magma Crown (▲9): 11 dmg — Magma Surge!');
  }
  return state;
}
