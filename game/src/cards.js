// Card definitions for Ember & Tide: four suits, each with its own shape,
// colour and job on the table. A card's value is its strength; its cost is
// the energy needed to play it. Names are invented for this game.

export const SUITS = {
  ember: { id: 'ember', name: 'Ember', shape: '▲', colour: '#ff6a3d', deep: '#7a1e08',
           job: 'Deal damage', names: ['Spark Pin', 'Cinder Dart', 'Coal Kiss', 'Flame Ribbon',
           'Cinder Lance', 'Ember Hound', 'Pyre Banner', 'Magma Crown', 'Sunfall'] },
  tide:  { id: 'tide', name: 'Tide', shape: '●', colour: '#35b6ff', deep: '#0a3d66',
           job: 'Heal + shield', names: ['Dew Cup', 'Foam Veil', 'Pool Lantern', 'River Song',
           'Tide Mirror', 'Moonlit Reef', 'Deep Current', 'Pearl Bastion', 'Ocean Heart'] },
  stone: { id: 'stone', name: 'Stone', shape: '■', colour: '#ffb84d', deep: '#66400a',
           job: 'Gain shield', names: ['Pebble Charm', 'Clay Wall', 'Oak Door', 'Granite Step',
           'Bastion Rune', 'Cliff Aegis', 'Mountain Gate', 'Obsidian Keep', 'World Pillar'] },
  gale:  { id: 'gale', name: 'Gale', shape: '◆', colour: '#3fe0a8', deep: '#0a5c40',
           job: 'Strike + draw', names: ['Petal Gust', 'Kite String', 'Swift Quill', 'Wind Ribbon',
           'Storm Fan', 'Cyclone Step', 'Sky Serpent', 'Tempest Bell', 'Heaven Gale'] },
};

export const SUIT_ORDER = ['ember', 'tide', 'stone', 'gale'];

// Values 2..10 in every suit: a 36-card deck for each duellist.
export const VALUES = [2, 3, 4, 5, 6, 7, 8, 9, 10];

export function costOf(value) {
  if (value <= 3) return 1;
  if (value <= 6) return 2;
  if (value <= 8) return 3;
  return 4;
}

export function makeCard(suitId, value) {
  const suit = SUITS[suitId];
  return {
    id: `${suitId}-${value}`,
    suit: suitId,
    value,
    cost: costOf(value),
    name: suit.names[value - 2],
  };
}

export function buildDeck() {
  const deck = [];
  for (const suitId of SUIT_ORDER) {
    for (const value of VALUES) deck.push(makeCard(suitId, value));
  }
  return deck;
}

// The plain-language effect printed on a card face.
export function effectText(card) {
  const v = card.value;
  switch (card.suit) {
    case 'ember': return `Deal ${v} damage`;
    case 'tide': return `Heal ${Math.ceil(v * 0.6)} · Shield ${Math.floor(v * 0.4)}`;
    case 'stone': return v >= 8 ? `Shield ${v} · Deal 2` : `Shield ${v}`;
    case 'gale': return v >= 8 ? `Deal ${Math.ceil(v / 2)} · Draw 2` : `Deal ${Math.ceil(v / 2)} · Draw 1`;
    default: return '';
  }
}

// Sequence combos: playing `to` right after `from` in the same turn.
// Each suit pair has a name and a bonus, so hand order is a real decision.
export const COMBOS = {
  'ember>tide':  { name: 'Steam Veil',    shield: 5 },
  'tide>stone':  { name: 'Coral Reef',    shield: 5 },
  'stone>ember': { name: 'Magma Surge',   damage: 4 },
  'gale>ember':  { name: 'Wildfire',      damage: 4 },
  'ember>gale':  { name: 'Ashen Gust',    damage: 2, draw: 1 },
  'tide>gale':   { name: 'Monsoon',       heal: 3, draw: 1 },
  'gale>stone':  { name: 'Dust Devil',    shield: 4, damage: 2 },
  'stone>tide':  { name: 'Hidden Spring', heal: 4 },
  'gale>tide':   { name: 'Rain Dance',    heal: 3, shield: 2 },
  'tide>ember':  { name: 'Boiling Mist',  damage: 3, shield: 2 },
  'stone>gale':  { name: 'Avalanche',     damage: 3, draw: 1 },
  'ember>stone': { name: 'Kiln Wall',     shield: 4, damage: 2 },
};

export function comboFor(previousSuit, nextSuit) {
  if (!previousSuit || previousSuit === nextSuit) return null;
  return COMBOS[`${previousSuit}>${nextSuit}`] || null;
}

export function comboText(combo) {
  if (!combo) return '';
  const parts = [];
  if (combo.damage) parts.push(`+${combo.damage} damage`);
  if (combo.shield) parts.push(`+${combo.shield} shield`);
  if (combo.heal) parts.push(`+${combo.heal} heal`);
  if (combo.draw) parts.push(`draw ${combo.draw}`);
  return parts.join(' · ');
}
