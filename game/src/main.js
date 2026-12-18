// Ember & Tide entry point: screens, input (mouse + keyboard), the Warden's
// animated turn, floating combat numbers, and screenshot staging via
// ?shot=title|table|win|loss (real states through the normal renderer).

import {
  createGame, stagedState, playCard, endTurn, chooseAiCard, canPlay, logLine,
} from './engine.js';
import { render } from './render.js';
import {
  playCardSound, playComboSound, playHurtSound, playTurnSound, playEndSound,
  toggleMute, isMuted,
} from './audio.js';

const stage = document.getElementById('stage');
const status = document.getElementById('status');
const params = new URLSearchParams(location.search);
const shot = params.get('shot');

const ui = {
  screen: 'title', difficulty: 'warden', hoverIndex: null,
  help: false, muted: false, dealt: false, shake: false, floaters: '',
};
let state = createGame(ui.difficulty, 7);
let aiTimer = null;

function fitStage() {
  const scale = Math.min(innerWidth / 1280, innerHeight / 720);
  stage.style.transform = `scale(${scale})`;
}
addEventListener('resize', fitStage);
fitStage();

function draw() {
  ui.muted = isMuted();
  render(stage, state, ui);
  const last = state.log[state.log.length - 1];
  if (last) status.textContent = last;
}

function addFloater(text, colour, side) {
  const top = side === 'ai' ? 96 : 470;
  const left = 560 + Math.round(Math.random() * 120);
  ui.floaters = `<div class="floater" style="left:${left}px;top:${top}px;color:${colour}">${text}</div>`;
  setTimeout(() => { ui.floaters = ''; if (!shot) draw(); }, 1200);
}

function reactToEvents(events, side) {
  for (const event of events || []) {
    if (event.type === 'play') {
      playCardSound(event.card.suit);
      if (event.combo || event.resonance) playComboSound();
    }
    if (event.type === 'damage' && event.amount > 0) {
      addFloater(`−${event.amount}`, event.side === 'ai' ? '#ffd98a' : '#ff8a9a', event.side);
      if (event.lifeLost >= 6) {
        ui.shake = true;
        playHurtSound();
        setTimeout(() => { ui.shake = false; }, 420);
      }
    }
    if (event.type === 'fatigue') addFloater(`fatigue −${event.amount}`, '#c9a8ff', event.side);
  }
  if (state.phase === 'over') playEndSound(state.winner === 'player');
}

function startDuel() {
  clearTimeout(aiTimer);
  state = createGame(ui.difficulty);
  ui.screen = 'table';
  ui.hoverIndex = null;
  ui.dealt = true;
  playTurnSound();
  draw();
  setTimeout(() => { ui.dealt = false; }, 900);
}

function playerPlay(index) {
  if (ui.screen !== 'table' || state.phase !== 'playing' || state.turn !== 'player') return;
  const card = state.player.hand[index];
  if (!card || !canPlay(state, 'player', card)) return;
  ui.hoverIndex = null;
  const events = playCard(state, 'player', index);
  reactToEvents(events, 'player');
  draw();
}

function playerEndTurn() {
  if (ui.screen !== 'table' || state.phase !== 'playing' || state.turn !== 'player') return;
  ui.hoverIndex = null;
  endTurn(state, 'player');
  logLine(state, 'The Warden studies your open hand…');
  draw();
  aiTimer = setTimeout(aiStep, 750);
}

// The Warden plays one card at a time so its line can be read and countered.
function aiStep() {
  if (state.phase !== 'playing' || state.turn !== 'ai') return;
  const index = chooseAiCard(state);
  if (index === -1) {
    endTurn(state, 'ai');
    ui.dealt = true;
    playTurnSound();
    draw();
    setTimeout(() => { ui.dealt = false; }, 900);
    return;
  }
  const events = playCard(state, 'ai', index);
  reactToEvents(events, 'ai');
  draw();
  if (state.phase === 'playing') aiTimer = setTimeout(aiStep, 950);
}

stage.addEventListener('click', (event) => {
  const target = event.target.closest('[data-action]');
  if (!target) return;
  const action = target.dataset.action;
  if (action === 'start') startDuel();
  else if (action === 'difficulty') { ui.difficulty = target.dataset.id; draw(); }
  else if (action === 'play') playerPlay(Number(target.dataset.index));
  else if (action === 'end-turn') playerEndTurn();
  else if (action === 'help') { ui.help = !ui.help; draw(); }
  else if (action === 'mute') { toggleMute(); draw(); }
  else if (action === 'restart') startDuel();
  else if (action === 'title') { ui.screen = 'title'; state = createGame(ui.difficulty, 7); draw(); }
});

stage.addEventListener('mouseover', (event) => {
  const card = event.target.closest('[data-action="play"]');
  const index = card ? Number(card.dataset.index) : null;
  if (index !== ui.hoverIndex) { ui.hoverIndex = index; draw(); }
});

addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (key === 'h') { ui.help = !ui.help; draw(); return; }
  if (key === 'm') { toggleMute(); draw(); return; }
  if (ui.screen === 'title') {
    if (key === '1') ui.difficulty = 'apprentice';
    else if (key === '2') ui.difficulty = 'warden';
    else if (key === '3') ui.difficulty = 'stormlord';
    else if (key === 'enter' || key === ' ') { event.preventDefault(); startDuel(); return; }
    else return;
    draw();
    return;
  }
  if (state.phase === 'over') {
    if (key === 'enter' || key === ' ' || key === 'r') { event.preventDefault(); startDuel(); }
    return;
  }
  if (key >= '1' && key <= '7') playerPlay(Number(key) - 1);
  else if (key === ' ' || key === 'enter') { event.preventDefault(); playerEndTurn(); }
  else if (key === 'r') startDuel();
});

// Screenshot staging: ?shot=title|table|win|loss deals a fixed, real state
// and renders it with the normal table renderer (hover forecast included).
if (shot === 'title') {
  ui.screen = 'title';
  state = stagedState('table');
  draw();
} else if (shot === 'table' || shot === 'win' || shot === 'loss') {
  ui.screen = 'table';
  state = stagedState(shot);
  if (shot === 'table') ui.hoverIndex = 0; // Ember 8 after Gale: Wildfire forecast
  draw();
} else {
  draw();
}
