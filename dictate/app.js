// Dictate: speech to text with Azure, shown live and edited as you go.
//
// The voice goes from this browser straight to Azure Speech. The key is kept in
// this browser's localStorage and sent to Azure only; the page and its repo
// never hold it. The text is kept in localStorage too, until Clear.
'use strict';

const SDK = window.SpeechSDK;
const STORE = { key: 'dictate.key', region: 'dictate.region', lang: 'dictate.lang', text: 'dictate.text' };
const LANGS = ['en-US', 'el-GR'];

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];
const text = $('[data-text]');
const partialEl = $('[data-partial]');
const caretBars = $$('[data-caret] i');
const mainBtn = $('[data-main]');
const errorEl = $('[data-error]');
const pageEl = $('[data-page]');
const setup = $('[data-setup]');
const form = $('[data-setup-form]');

let recognizer = null;
let listening = false;
let startedAt = 0;
let mic = null;          // { stream, ctx, analyser, data } for the level caret
let toastTimer = 0;

// ── Text ────────────────────────────────────────────────────────────────────

const plain = () => text.innerText.replace(/ /g, ' ');
const countWords = (t) => (t.trim() ? t.trim().split(/\s+/).length : 0);

function save() {
  localStorage.setItem(STORE.text, plain());
  $('[data-words]').textContent = countWords(plain() + ' ' + partialEl.textContent);
  $$('[data-copy], [data-clear]').forEach((b) => { b.disabled = !plain().trim(); });
}

/** A phrase Azure settled on joins the end of the text. Appended as a new node,
 *  so the cursor stays where it is when you are editing elsewhere. */
function append(phrase) {
  const p = phrase.trim();
  if (!p) return;
  const current = plain();
  const gap = current && !/\s$/.test(current) ? ' ' : '';
  const span = document.createElement('span');
  span.className = 'new';
  span.textContent = gap + p;
  text.appendChild(span);
  save();
  // New words land at the end: keep them in view unless you are editing.
  if (document.activeElement !== text) pageEl.scrollTo({ top: pageEl.scrollHeight, behavior: 'smooth' });
}

function setPartial(t) {
  partialEl.textContent = t;
  save();
}

// ── Listening ───────────────────────────────────────────────────────────────

function key() { return localStorage.getItem(STORE.key) || ''; }
function region() { return localStorage.getItem(STORE.region) || 'switzerlandwest'; }
function lang() { const l = localStorage.getItem(STORE.lang); return LANGS.includes(l) ? l : 'en-US'; }

const REFUSED = 'Azure refused the key. Check the key and that its region is the one shown.';

/** 'ok', 'refused' (a wrong key, or the wrong region for it) or 'unreachable'. */
async function checkKey(k, reg) {
  try {
    const res = await fetch(`https://${encodeURIComponent(reg)}.api.cognitive.microsoft.com/sts/v1.0/issueToken`, {
      method: 'POST', headers: { 'Ocp-Apim-Subscription-Key': k },
    });
    if (res.ok) return 'ok';
    return res.status === 401 || res.status === 403 ? 'refused' : 'unreachable';
  } catch {
    // A region that does not exist has no such host at all.
    return 'unreachable';
  }
}

/** Say what went wrong under the text. With `keyFix`, a button opens the key form;
 *  the page never opens it by itself. */
function showError(msg, keyFix = false) {
  errorEl.textContent = msg;
  if (keyFix) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'btn'; b.textContent = 'Change the key';
    b.addEventListener('click', openSettings);
    errorEl.append(' ', b);
  }
  errorEl.hidden = !msg;
}

async function start() {
  if (!key()) { openSettings(); return; }
  await stopRecognizer();
  showError('');
  const config = SDK.SpeechConfig.fromSubscription(key(), region());
  config.speechRecognitionLanguage = lang();
  const r = new SDK.SpeechRecognizer(config, SDK.AudioConfig.fromDefaultMicrophoneInput());
  r.recognizing = (_s, e) => setPartial(e.result.text);
  r.recognized = (_s, e) => {
    if (e.result.reason !== SDK.ResultReason.RecognizedSpeech) return;
    setPartial('');
    append(e.result.text);
  };
  r.canceled = async (_s, e) => {
    if (e.reason !== SDK.CancellationReason.Error) return;
    setLive(false);
    await stopRecognizer();
    // In a browser a refused key arrives as a closed connection, so ask Azure
    // about the key itself before saying what went wrong.
    const verdict = await checkKey(key(), region());
    if (verdict === 'refused') showError('Azure refused the key.', true);
    else if (verdict === 'unreachable') showError('Azure could not be reached. Check the connection, then press Start.');
    else showError('Azure stopped listening. Press Start to try again.');
  };
  recognizer = r;
  setLive(true);
  r.startContinuousRecognitionAsync(() => {}, (err) => { setLive(false); showError(String(err)); });
  startLevel();
}

function stopRecognizer() {
  const r = recognizer;
  recognizer = null;
  if (!r) return Promise.resolve();
  return new Promise((done) => r.stopContinuousRecognitionAsync(() => { r.close(); done(); }, () => { r.close(); done(); }));
}

/** Stop, keep the phrase still in flight, and copy the whole text. */
async function stop() {
  const inFlight = partialEl.textContent;
  setLive(false);
  document.title = 'Dictate · copying';
  await stopRecognizer();
  setPartial('');
  append(inFlight);
  await copy();
  document.title = 'Dictate';
}

function setLive(on) {
  listening = on;
  document.body.classList.toggle('is-live', on);
  mainBtn.textContent = on ? 'Stop and copy' : 'Start';
  // The title says the state, so a desktop shortcut (lat's lat-dictate) can tell
  // whether a press should start or stop.
  document.title = on ? 'Dictate · listening' : 'Dictate';
  if (on) startedAt = Date.now(); else stopLevel();
}

// ── The level caret: the microphone's loudness, drawn as five bars ─────────

async function startLevel() {
  if (mic || !navigator.mediaDevices?.getUserMedia) return;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (!listening) { stream.getTracks().forEach((t) => t.stop()); return; }
    const ctx = new AudioContext();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    ctx.createMediaStreamSource(stream).connect(analyser);
    mic = { stream, ctx, analyser, data: new Uint8Array(analyser.fftSize) };
  } catch { /* the caret stays still; dictation itself is unaffected */ }
}

function stopLevel() {
  if (!mic) return;
  mic.stream.getTracks().forEach((t) => t.stop());
  mic.ctx.close();
  mic = null;
}

function frame(now) {
  let level = 0;
  if (mic) {
    mic.analyser.getByteTimeDomainData(mic.data);
    let sum = 0;
    for (const v of mic.data) sum += ((v - 128) / 128) ** 2;
    level = Math.min(1, Math.sqrt(sum / mic.data.length) * 5);
  }
  const max = caretBars[0]?.parentElement.clientHeight || 30;
  caretBars.forEach((b, i) => {
    const wobble = .55 + .45 * Math.abs(Math.sin(now / (110 + i * 17) + i));
    b.style.height = Math.max(4, Math.min(max, max * level * wobble * 1.4)).toFixed(1) + 'px';
  });
  if (listening) {
    const s = Math.floor((Date.now() - startedAt) / 1000);
    $('[data-time]').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }
  requestAnimationFrame(frame);
}

// ── Copy, clear, language ───────────────────────────────────────────────────

function toast(msg) {
  const t = $('[data-toast]');
  t.textContent = msg;
  t.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('is-on'), 1800);
}

async function copy() {
  const t = plain().trim();
  if (!t) return;
  try {
    await navigator.clipboard.writeText(t);
    toast(`Copied, ${countWords(t)} words`);
  } catch {
    toast('Copying was blocked. Select the text and copy it.');
  }
}

function paintLang() {
  $$('[data-lang]').forEach((b) => {
    const on = b.dataset.lang === lang();
    b.classList.toggle('is-on', on);
    b.setAttribute('aria-pressed', String(on));
  });
}

// ── Settings ────────────────────────────────────────────────────────────────

function openSettings() {
  form.key.value = key();
  form.region.value = region();
  setup.hidden = false;
  form.key.focus();
}
function closeSettings() { setup.hidden = true; }

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const k = form.key.value.trim();
  const reg = form.region.value.trim() || 'switzerlandwest';
  const submit = form.querySelector('[type=submit]');
  submit.disabled = true; submit.textContent = 'Checking…';
  const verdict = await checkKey(k, reg);
  submit.disabled = false; submit.textContent = 'Save and start';
  if (verdict !== 'ok') {
    formError(verdict === 'refused' ? REFUSED : `No Azure Speech region is called "${reg}", or Azure could not be reached.`);
    return;
  }
  localStorage.setItem(STORE.key, k);
  localStorage.setItem(STORE.region, reg);
  text.dataset.empty = 'Start speaking…';
  formError('');
  showError('');
  closeSettings();
  start();
});
function formError(msg) {
  const el = form.querySelector('[data-form-error]');
  el.textContent = msg;
  el.hidden = !msg;
}
$('[data-forget]').addEventListener('click', () => {
  localStorage.removeItem(STORE.key);
  form.key.value = '';
  form.key.focus();
});
$('[data-close-settings]').addEventListener('click', closeSettings);
$('[data-open-settings]').addEventListener('click', openSettings);
setup.addEventListener('keydown', (e) => { if (e.key === 'Escape' && key()) closeSettings(); });

// ── Wiring ──────────────────────────────────────────────────────────────────

mainBtn.addEventListener('click', () => (listening ? stop() : start()));
// Ctrl+Enter (Cmd+Enter on a Mac) does what the main button does, from anywhere on the page.
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || !(e.ctrlKey || e.metaKey) || !setup.hidden) return;
  e.preventDefault();
  if (listening) stop(); else start();
});
$('[data-copy]').addEventListener('click', copy);
$('[data-clear]').addEventListener('click', () => { text.textContent = ''; save(); text.focus(); });
$$('[data-lang]').forEach((b) => b.addEventListener('click', () => {
  localStorage.setItem(STORE.lang, b.dataset.lang);
  paintLang();
  if (listening) start();
}));
text.addEventListener('input', save);

text.textContent = localStorage.getItem(STORE.text) || '';
paintLang();
save();
requestAnimationFrame(frame);

// The page never starts on its own: nothing listens until Start is pressed,
// and no form opens until a button is pressed.
if (!SDK) showError('The speech library did not load. Check the connection and reload.');
else if (!key()) text.dataset.empty = 'Press Start to connect Azure Speech, then speak.';
