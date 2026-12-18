// DOM renderer for Ember & Tide: builds the whole table as HTML each frame
// (title, open hands, moon dial, forecast banner, win/loss overlays).
// Cards are pure CSS art — suit shape, gradient wash and big readable value.

import { SUITS, SUIT_ORDER, effectText } from './cards.js';
import { DIFFICULTIES, effectiveCost, forecastText, moonSuit } from './engine.js';

function esc(text) {
  return String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

export function cardHtml(state, card, opts = {}) {
  const suit = SUITS[card.suit];
  const cost = effectiveCost(state, card);
  const moon = card.suit === moonSuit(state);
  const classes = ['card', `suit-${card.suit}`];
  if (opts.small) classes.push('card-small');
  if (opts.mini) classes.push('card-mini');
  if (moon) classes.push('moonlit');
  if (opts.unaffordable) classes.push('unaffordable');
  if (opts.hover) classes.push('hovered');
  if (opts.dealt) classes.push('dealt');
  const style = opts.dealt ? ` style="animation-delay:${opts.dealt * 70}ms"` : '';
  const keyBadge = opts.key ? `<span class="key-badge">${opts.key}</span>` : '';
  const effect = opts.mini ? '' : `<div class="card-effect">${esc(effectText(card))}</div>`;
  return `<div class="${classes.join(' ')}" ${opts.attrs || ''}${style}
      title="${esc(card.name)} — ${esc(effectText(card))}">
    <div class="card-top"><span class="card-value">${card.value}</span>
      <span class="card-shape">${suit.shape}</span>
      <span class="card-cost" title="Energy cost">${cost}</span></div>
    <div class="card-art"><span class="art-shape">${suit.shape}</span>
      <span class="art-ring"></span></div>
    <div class="card-name">${esc(card.name)}</div>
    ${effect}${keyBadge}
  </div>`;
}

function lifeBar(who) {
  const pct = Math.max(0, Math.round((who.life / who.maxLife) * 100));
  const danger = who.life <= 7 ? ' danger' : '';
  return `<div class="life-wrap"><div class="life-bar${danger}" style="width:${pct}%"></div>
    <span class="life-text">♥ ${who.life} / ${who.maxLife}</span></div>`;
}

function energyPips(who) {
  let pips = '';
  for (let i = 0; i < Math.max(who.maxEnergy, who.energy); i++) {
    pips += `<span class="pip${i < who.energy ? ' full' : ''}"></span>`;
  }
  return `<span class="pips" title="Energy">${pips}</span><span class="energy-num">${who.energy} energy</span>`;
}

function duellistPanel(state, side, label) {
  const who = state[side];
  const active = state.phase === 'playing' && state.turn === side;
  return `<div class="panel panel-${side}${active ? ' active' : ''}">
    <div class="panel-name">${label}${active ? ' <span class="turn-dot">● turn</span>' : ''}</div>
    ${lifeBar(who)}
    <div class="panel-row"><span class="shield-chip">⛨ Shield ${who.shield}</span>
      ${energyPips(who)}
      <span class="pile-chip">Deck ${who.deck.length} · Discard ${who.discard.length}</span></div>
  </div>`;
}

function moonDial(state) {
  const moon = moonSuit(state);
  const moons = SUIT_ORDER.map((id) => {
    const s = SUITS[id];
    return `<span class="moon-chip${id === moon ? ' lit' : ''}" style="--chip:${s.colour}"
      title="${s.name} moon">${s.shape} ${s.name}</span>`;
  }).join('');
  return `<div class="moon-dial"><div class="round-label">ROUND ${state.round}</div>
    <div class="moon-row">${moons}</div>
    <div class="moon-note">${SUITS[moon].shape} ${SUITS[moon].name} moon: −1 cost, +2 power</div></div>`;
}

function forecastBanner(state, ui) {
  if (state.phase !== 'playing') return '<div class="forecast"></div>';
  if (state.turn === 'ai') {
    return '<div class="forecast ai-thinking">The Warden is choosing… watch its open hand.</div>';
  }
  const card = ui.hoverIndex != null ? state.player.hand[ui.hoverIndex] : null;
  if (!card) {
    const prev = state.player.playedThisTurn[state.player.playedThisTurn.length - 1];
    const hint = prev
      ? `Last played ${SUITS[prev.suit].shape} ${SUITS[prev.suit].name} — follow with another suit for a combo, or repeat it for Resonance +3.`
      : 'Click a card (or press 1–7) to play it. Chain suits for combos: Gale ◆ → Ember ▲ = Wildfire.';
    return `<div class="forecast">${esc(hint)}</div>`;
  }
  const f = forecastText(state, 'player', card);
  const cost = effectiveCost(state, card);
  const afford = cost <= state.player.energy;
  const tags = f.tags.length ? ` <span class="forecast-tags">${esc(f.tags.join(' · '))}</span>` : '';
  return `<div class="forecast${afford ? '' : ' cannot'}"><strong>${esc(card.name)}</strong>
    (${cost} energy): ${esc(f.main)}${tags}${afford ? '' : ' — not enough energy'}</div>`;
}

function tableHtml(state, ui) {
  const aiCards = state.ai.hand.map((card, i) =>
    cardHtml(state, card, { small: true, dealt: ui.dealt ? i : 0 })).join('');
  const playerCards = state.player.hand.map((card, i) => cardHtml(state, card, {
    key: i + 1,
    hover: ui.hoverIndex === i,
    unaffordable: state.turn !== 'player' || effectiveCost(state, card) > state.player.energy,
    dealt: ui.dealt ? i : 0,
    attrs: `data-action="play" data-index="${i}" role="button" tabindex="0"`,
  })).join('');
  const lastPlayer = state.lastPlayed.player
    ? cardHtml(state, state.lastPlayed.player, { mini: true }) : '<div class="card-slot">your last card</div>';
  const lastAi = state.lastPlayed.ai
    ? cardHtml(state, state.lastPlayed.ai, { mini: true }) : '<div class="card-slot">Warden’s last card</div>';
  const log = state.log.slice(-3).map((line) => `<div class="log-line">${esc(line)}</div>`).join('');
  const endDisabled = state.phase !== 'playing' || state.turn !== 'player' ? ' disabled' : '';
  return `<div class="table${ui.shake ? ' shake' : ''}">
    <div class="row row-ai">
      ${duellistPanel(state, 'ai', '♜ THE WARDEN')}
      <div class="hand hand-ai">${aiCards || '<div class="empty-hand">hand empty</div>'}</div>
      <div class="open-hand-note">open hand —<br>read &amp; counter it</div>
    </div>
    <div class="row row-mid">
      <div class="last-played">${lastAi}<span>Warden played</span></div>
      <div class="centre">
        ${moonDial(state)}
        ${forecastBanner(state, ui)}
        <div class="log">${log}</div>
      </div>
      <div class="last-played">${lastPlayer}<span>you played</span></div>
      <div class="controls">
        <button class="btn btn-end" data-action="end-turn"${endDisabled}>End turn ⏎</button>
        <button class="btn" data-action="help">How to play (H)</button>
        <button class="btn" data-action="mute">${ui.muted ? 'Sound: off (M)' : 'Sound: on (M)'}</button>
        <button class="btn" data-action="restart">New duel (R)</button>
      </div>
    </div>
    <div class="row row-player">
      ${duellistPanel(state, 'player', '♞ YOU')}
      <div class="hand hand-player">${playerCards || '<div class="empty-hand">hand empty — end your turn</div>'}</div>
    </div>
    ${ui.floaters || ''}
  </div>`;
}

function suitLegend() {
  return SUIT_ORDER.map((id) => {
    const s = SUITS[id];
    return `<div class="legend-card suit-${id}"><span class="legend-shape">${s.shape}</span>
      <strong>${s.name}</strong><span>${s.job}</span></div>`;
  }).join('');
}

function titleHtml(ui) {
  const diffs = Object.values(DIFFICULTIES).map((d, i) => `
    <button class="diff-card${ui.difficulty === d.id ? ' chosen' : ''}" data-action="difficulty" data-id="${d.id}">
      <span class="diff-key">${i + 1}</span><strong>${d.label}</strong><span>${d.blurb}</span>
    </button>`).join('');
  return `<div class="overlay title-overlay">
    <div class="title-kicker">AN OPEN-HAND CARD DUEL</div>
    <h1 class="game-title"><span class="t-ember">EMBER</span> <span class="t-amp">&amp;</span> <span class="t-tide">TIDE</span></h1>
    <p class="title-sub">Both hands lie face-up. Out-think the Warden: chain suits into combos,
      repeat a suit for Resonance, and save your big cards for their moon.</p>
    <div class="legend-row">${suitLegend()}</div>
    <div class="combo-strip">◆ Gale → ▲ Ember = <strong>Wildfire</strong> · ▲ Ember → ● Tide = <strong>Steam Veil</strong> ·
      ■ Stone → ▲ Ember = <strong>Magma Surge</strong> · same suit twice = <strong>Resonance +3</strong></div>
    <div class="diff-row">${diffs}</div>
    <button class="btn btn-start" data-action="start">Begin the duel ⏎</button>
    <div class="title-keys">Mouse: click a card to play it · Keys 1–7 play · Space ends turn · H help · M sound · R new duel</div>
  </div>`;
}

function helpHtml() {
  return `<div class="overlay help-overlay" data-action="help">
    <div class="help-box">
      <h2>How to play Ember &amp; Tide</h2>
      <p>Reduce the Warden to 0 life before it does the same to you. Both hands are
         <strong>face-up</strong> — every threat and answer is on the table.</p>
      <ul>
        <li><strong>Energy</strong> refills each turn and grows every two rounds (3 → 6). A card's cost is its top-right orb.</li>
        <li><strong>▲ Ember</strong> deals damage · <strong>● Tide</strong> heals and shields ·
            <strong>■ Stone</strong> shields (big Stones also strike) · <strong>◆ Gale</strong> strikes and draws.</li>
        <li><strong>Combos:</strong> play two different suits back-to-back for a named bonus
            (Gale→Ember Wildfire +4 damage, Ember→Tide Steam Veil +5 shield, and ten more).</li>
        <li><strong>Resonance:</strong> repeat a suit in the same turn for +3 power.</li>
        <li><strong>The moon</strong> turns each round: that suit costs 1 less and hits 2 harder. Hold cards for their moon.</li>
        <li><strong>Shield</strong> absorbs damage, then halves at the start of your next turn. You draw back up to 5 cards each turn.</li>
        <li>Run out of deck and <strong>fatigue</strong> bites harder every draw. Finish the duel.</li>
      </ul>
      <p class="help-close">Click anywhere or press H to return to the table.</p>
    </div>
  </div>`;
}

function endHtml(state) {
  const won = state.winner === 'player';
  const draw = state.winner === 'draw';
  const title = draw ? 'BOTH FALL' : won ? 'VICTORY' : 'DEFEAT';
  const line = draw ? 'Ember and tide take you both. The table is silent.'
    : won ? 'The Warden bows over its scattered cards. The moons are yours.'
    : 'The Warden gathers the cards, unhurried. Rematch?';
  const confetti = won
    ? `<div class="confetti">${Array.from({ length: 36 }, (_, i) =>
        `<span style="left:${(i * 37) % 100}%;animation-delay:${(i % 12) * 0.14}s;background:${['#ff7a3d', '#4dc9ff', '#ffd98a', '#5ff0bc'][i % 4]}"></span>`).join('')}</div>`
    : '';
  return `<div class="overlay end-overlay ${won ? 'won' : 'lost'}">${confetti}
    <div class="end-kicker">${draw ? 'A DRAWN DUEL' : won ? 'THE WARDEN FALLS' : 'THE WARDEN PREVAILS'}</div>
    <h1 class="end-title">${title}</h1>
    <p class="end-line">${line}</p>
    <div class="end-stats">
      <span>♥ You ${state.player.life} — ${state.ai.life} Warden</span>
      <span>Rounds ${state.round}</span>
      <span>Cards played ${state.stats.playerCards}</span>
      <span>Combos ${state.stats.playerCombos}</span>
      <span>Biggest hit ${state.stats.biggestHit}</span>
    </div>
    <button class="btn btn-start" data-action="restart">Duel again ⏎</button>
    <button class="btn" data-action="title">Change difficulty</button>
  </div>`;
}

// ui: { screen: 'title'|'table', difficulty, hoverIndex, help, muted, dealt, shake, floaters }
export function render(stage, state, ui) {
  let html = '';
  if (ui.screen === 'title') {
    html = tableHtml(state, { ...ui, hoverIndex: null }) + titleHtml(ui);
  } else {
    html = tableHtml(state, ui);
    if (state.phase === 'over') html += endHtml(state);
  }
  if (ui.help) html += helpHtml();
  stage.innerHTML = html;
}
