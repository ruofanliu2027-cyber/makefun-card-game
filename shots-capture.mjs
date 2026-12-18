// shots-capture.mjs — real renders of Ember & Tide via headless Chromium
// (CDP). Stages deterministic states via ?shot=table|title|win|loss (see
// shots.json), saves 1280x720 JPEGs into screenshots/, then smoke-tests a
// real duel: start, play a card, end the turn, let the Warden answer.
// Usage: node shots-capture.mjs
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const policy = '/tmp/hatch-webgl-policy.txt';
writeFileSync(policy, 'hatch-webgl-all-origins-v1\n');
const policySha = createHash('sha256').update('hatch-webgl-all-origins-v1\n').digest('hex');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const gameUrl = pathToFileURL(join(here, 'game', 'index.html')).href;

// This Chromium build blocks localhost navigation, so the game loads from
// file:// with file access allowed (ES modules included).
const chrome = spawn('/opt/meta-chromium/chrome', [
  '--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
  '--allow-file-access-from-files',
  `--hatch-webgl-allowed-domains-file=${policy}`,
  `--hatch-webgl-allowed-domains-sha256=${policySha}`,
  '--remote-debugging-port=9351',
  '--window-size=1280,720',
  'about:blank',
], { stdio: 'ignore', env: { ...process.env, NO_PROXY: '127.0.0.1,localhost', no_proxy: '127.0.0.1,localhost' } });

async function wsUrl() {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch('http://127.0.0.1:9351/json/list');
      const page = (await res.json()).find((t) => t.type === 'page');
      if (page) return page.webSocketDebuggerUrl;
    } catch { /* not up yet */ }
    await sleep(200);
  }
  throw new Error('chromium did not start');
}

const ws = new WebSocket(await wsUrl());
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let seq = 0;
const pending = new Map();
const consoleErrors = [];
ws.addEventListener('message', (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg.result); pending.delete(msg.id); }
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
    consoleErrors.push(msg.params.args.map((a) => a.value ?? a.description).join(' '));
  }
  if (msg.method === 'Runtime.exceptionThrown') {
    consoleErrors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
  }
});
const send = (method, params = {}) => new Promise((resolve) => {
  const id = ++seq;
  pending.set(id, resolve);
  ws.send(JSON.stringify({ id, method, params }));
});
const evaluate = async (expression) => {
  const result = await send('Runtime.evaluate', { expression, returnByValue: true });
  return result?.result?.value;
};

await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', {
  width: 1280, height: 720, deviceScaleFactor: 1, mobile: false,
});

mkdirSync(join(here, 'screenshots'), { recursive: true });
const shots = [
  ['1-table.jpg', 'table'],
  ['2-title.jpg', 'title'],
  ['3-victory.jpg', 'win'],
  ['4-defeat.jpg', 'loss'],
];
for (const [name, shot] of shots) {
  await send('Page.navigate', { url: `${gameUrl}?shot=${shot}` });
  await sleep(900);
  const { data } = await send('Page.captureScreenshot', { format: 'jpeg', quality: 86 });
  writeFileSync(join(here, 'screenshots', name), Buffer.from(data, 'base64'));
  console.log('captured', name);
}

// Smoke test a real duel through the actual buttons and card clicks.
await send('Page.navigate', { url: gameUrl });
await sleep(700);
const titleSeen = await evaluate(`document.body.innerText.includes('EMBER')`);
await evaluate(`document.querySelector('[data-action="start"]').click()`);
await sleep(400);
const handCount = await evaluate(`document.querySelectorAll('.hand-player .card').length`);
const aiHandCount = await evaluate(`document.querySelectorAll('.hand-ai .card').length`);
// Play the first affordable card, then end the turn and wait for the Warden.
await evaluate(`[...document.querySelectorAll('.hand-player .card')]
  .find((c) => !c.classList.contains('unaffordable'))?.click()`);
await sleep(400);
const afterPlay = await evaluate(`document.querySelector('.log').innerText`);
await evaluate(`document.querySelector('[data-action="end-turn"]').click()`);
await sleep(11000);
const afterAi = await evaluate(`document.querySelector('.log').innerText`);
const roundLabel = await evaluate(`document.querySelector('.round-label').innerText`);
console.log(JSON.stringify({ titleSeen, handCount, aiHandCount, afterPlay, afterAi, roundLabel }, null, 1));
console.log('console errors:', consoleErrors.length ? consoleErrors : 'none');
chrome.kill();
if (!titleSeen || handCount !== 5 || aiHandCount !== 5 || consoleErrors.length) process.exitCode = 1;
