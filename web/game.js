// WardChain triage game.
//
// The waiting room of every small clinic on Earth: too many patients, too
// few hands, a medicine shelf that never looks full enough. Triage each
// patient correctly and act fast — then settle your shift on Stellar.

import { CONFIG } from "./config.js";
import { fetchLeaderboard, registerAndSubmit } from "./chain.js";

// ---------------------------------------------------------------------------
// Patient scenarios — everyday emergencies from clinics everywhere.
// `look` drives the generated SVG portrait so the waiting room feels like
// the whole world: children, elders, a factory worker, a football teen…
// ---------------------------------------------------------------------------
const SCENARIOS = [
  { who: "Man, 58", symptoms: "Crushing chest pain, sweating, pain spreading to his left arm.", triage: "RED", action: "REFER", note: "Possible heart attack — stabilize and refer to hospital now.", look: { skin: "#c68642", hair: "#3a3a3a", hairStyle: "short", shirt: "#3b6ea5", extra: "glasses" } },
  { who: "Girl, 6", symptoms: "Fever 39.8°C, drowsy, barely drinking.", triage: "RED", action: "TREAT", note: "High fever with drowsiness in a child needs treatment immediately.", look: { skin: "#8d5524", hair: "#141414", hairStyle: "pigtails", shirt: "#ef476f", extra: "" } },
  { who: "Motorcycle rider, 24", symptoms: "Deep cut on the leg from a crash; bleeding controlled with pressure.", triage: "YELLOW", action: "TREAT", note: "Urgent wound care and stitches — treat here, no need to refer yet.", look: { skin: "#a0662c", hair: "#1c1c1c", hairStyle: "short", shirt: "#22223b", extra: "helmet" } },
  { who: "Woman, 74", symptoms: "Short of breath, lips pale, oxygen saturation low.", triage: "RED", action: "REFER", note: "Breathing failure risk — stabilize with oxygen and refer.", look: { skin: "#e8b08a", hair: "#d9d9d9", hairStyle: "bun", shirt: "#7f5539", extra: "glasses" } },
  { who: "Factory worker, 31", symptoms: "Sprained wrist from lifting boxes; mild swelling, can move fingers.", triage: "GREEN", action: "OBSERVE", note: "Rest, ice and reassurance are enough for now.", look: { skin: "#6b4423", hair: "#101010", hairStyle: "short", shirt: "#f4a261", extra: "cap" } },
  { who: "Woman, 29, pregnant", symptoms: "Contractions every 3 minutes, water broke at home.", triage: "RED", action: "REFER", note: "Active labor — stabilize and transfer to a delivery facility.", look: { skin: "#b07d4f", hair: "#241612", hairStyle: "long", shirt: "#9b5de5", extra: "" } },
  { who: "Boy, 9", symptoms: "Stomach ache and vomiting once after street food; alert, mild dehydration.", triage: "YELLOW", action: "TREAT", note: "Oral rehydration and medicine here; watch closely.", look: { skin: "#d9a066", hair: "#2b1a10", hairStyle: "short", shirt: "#06d6a0", extra: "cap" } },
  { who: "Teen, 16", symptoms: "Twisted ankle at football; limping but can bear weight.", triage: "GREEN", action: "OBSERVE", note: "Likely a sprain — observe, ice, and advise rest.", look: { skin: "#7c4a21", hair: "#0d0d0d", hairStyle: "curly", shirt: "#ffd166", extra: "" } },
  { who: "Man, 45", symptoms: "Ate peanuts, now throat tight, wheezing, face swelling.", triage: "RED", action: "TREAT", note: "Anaphylaxis — adrenaline now, seconds matter.", look: { skin: "#e0ac69", hair: "#4a2c14", hairStyle: "short", shirt: "#118ab2", extra: "" } },
  { who: "Woman, 70", symptoms: "Dizzy, headache, blood pressure 190/110.", triage: "YELLOW", action: "TREAT", note: "Dangerously high blood pressure — treat and monitor here.", look: { skin: "#5c3a21", hair: "#e8e8e8", hairStyle: "bun", shirt: "#e07a5f", extra: "glasses" } },
  { who: "Toddler, 3", symptoms: "Small cut on a finger; crying, but playful and alert.", triage: "GREEN", action: "OBSERVE", note: "Clean the cut, reassure the parents, observe briefly.", look: { skin: "#f1c27d", hair: "#3b2314", hairStyle: "curly", shirt: "#4cc9f0", extra: "" } },
  { who: "Woman, 30", symptoms: "Asthma attack; cannot finish a sentence, inhaler empty.", triage: "RED", action: "TREAT", note: "Nebulizer treatment immediately.", look: { skin: "#a9744f", hair: "#120b06", hairStyle: "hijab", shirt: "#4361ee", extra: "" } },
  { who: "Man, 33", symptoms: "Fell from a ladder; forearm visibly deformed, severe pain.", triage: "YELLOW", action: "REFER", note: "Probable fracture — splint, pain relief, refer for X-ray and surgery.", look: { skin: "#8a5a33", hair: "#1a120b", hairStyle: "short", shirt: "#606c38", extra: "cap" } },
  { who: "Student, 20", symptoms: "Mild headache since morning, no fever, mostly wants a sick note.", triage: "GREEN", action: "OBSERVE", note: "Reassure, simple pain relief, observe — no red flags.", look: { skin: "#ffdbac", hair: "#5a3a1a", hairStyle: "long", shirt: "#ef476f", extra: "glasses" } },
  { who: "Baby, 8 months", symptoms: "Fever 38.5°C, runny nose, feeding well, smiling.", triage: "YELLOW", action: "TREAT", note: "Fever in an infant needs prompt assessment and treatment here.", look: { skin: "#c98a5a", hair: "#201408", hairStyle: "baby", shirt: "#ffd6a5", extra: "" } },
  { who: "Farmer, 52", symptoms: "Snake bite on the ankle 20 minutes ago; swelling spreading.", triage: "RED", action: "REFER", note: "Immobilize the leg and refer urgently for antivenom.", look: { skin: "#7a4b26", hair: "#2e2e2e", hairStyle: "short", shirt: "#bc6c25", extra: "hat" } },
];

const SHIFT_SECONDS = 90;
const MAX_ACTIVE = 3;
const PATIENCE_MS = 26000;
const MEDS_START = 5;
const MEDS_MAX = 6;
const RESTOCK_MS = 15000;

const $ = (id) => document.getElementById(id);
const els = {
  panel: $("game-panel"),
  time: $("hud-time"), score: $("hud-score"), combo: $("hud-combo"), comboWrap: $("hud-combo-wrap"),
  treated: $("hud-treated"), meds: $("hud-meds"), progress: $("shift-progress-fill"),
  start: $("start-screen"), play: $("play-screen"), end: $("end-screen"),
  queue: $("queue"), decision: $("decision"), decisionTitle: $("decision-title"), decisionSub: $("decision-sub"),
  triageRow: $("triage-row"), actionRow: $("action-row"), feedback: $("feedback"),
  summary: $("summary"), name: $("player-name"), chainStatus: $("chain-status"),
  board: $("leaderboard"), treatBtn: $("btn-treat"),
};

// ---------------------------------------------------------------------------
// Sound — tiny WebAudio synth, no assets needed.
// ---------------------------------------------------------------------------
let audioCtx = null;
let muted = false;
function beep(freq, dur = 0.12, type = "sine", gain = 0.08, when = 0) {
  if (muted) return;
  try {
    audioCtx ??= new (window.AudioContext || window.webkitAudioContext)();
    const t = audioCtx.currentTime + when;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = type; osc.frequency.value = freq;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(audioCtx.destination);
    osc.start(t); osc.stop(t + dur);
  } catch { /* sound is optional */ }
}
const sfx = {
  good: () => { beep(660, .1); beep(880, .14, "sine", .08, .07); },
  great: () => { beep(660, .1); beep(880, .12, "sine", .08, .07); beep(1320, .18, "sine", .07, .14); },
  bad: () => beep(180, .22, "sawtooth", .05),
  lost: () => { beep(300, .2, "triangle", .07); beep(200, .3, "triangle", .07, .16); },
  arrive: () => beep(520, .07, "sine", .04),
  end: () => { beep(523, .14); beep(659, .14, "sine", .08, .12); beep(784, .22, "sine", .08, .24); },
};
$("mute-btn").addEventListener("click", () => {
  muted = !muted;
  $("mute-btn").textContent = muted ? "🔇" : "🔊";
});

// ---------------------------------------------------------------------------
// SVG portraits — one consistent vector style, many different people.
// ---------------------------------------------------------------------------
function avatarSvg(look) {
  const { skin, hair, hairStyle, shirt, extra } = look;
  let hairSvg = "";
  if (hairStyle === "short") hairSvg = `<path d="M14 26a18 16 0 0 1 36 0v-4a18 14 0 0 0-36 0z" fill="${hair}"/>`;
  else if (hairStyle === "curly") hairSvg = `<circle cx="20" cy="18" r="7" fill="${hair}"/><circle cx="32" cy="14" r="8" fill="${hair}"/><circle cx="44" cy="18" r="7" fill="${hair}"/>`;
  else if (hairStyle === "long") hairSvg = `<path d="M12 52V26a20 18 0 0 1 40 0v26h-9V30a11 10 0 0 0-22 0v22z" fill="${hair}"/>`;
  else if (hairStyle === "bun") hairSvg = `<circle cx="32" cy="9" r="7" fill="${hair}"/><path d="M14 27a18 16 0 0 1 36 0v-3a18 14 0 0 0-36 0z" fill="${hair}"/>`;
  else if (hairStyle === "pigtails") hairSvg = `<circle cx="12" cy="26" r="7" fill="${hair}"/><circle cx="52" cy="26" r="7" fill="${hair}"/><path d="M14 26a18 16 0 0 1 36 0v-4a18 14 0 0 0-36 0z" fill="${hair}"/>`;
  else if (hairStyle === "hijab") hairSvg = `<path d="M10 56V30a22 20 0 0 1 44 0v26h-10V34a12 11 0 0 0-24 0v22z" fill="#2b3a67"/>`;
  else if (hairStyle === "baby") hairSvg = `<path d="M26 12q6-7 12 0" stroke="${hair}" stroke-width="3" fill="none" stroke-linecap="round"/>`;

  let extraSvg = "";
  if (extra === "glasses") extraSvg = `<circle cx="24" cy="34" r="5.5" fill="none" stroke="#222" stroke-width="1.6"/><circle cx="40" cy="34" r="5.5" fill="none" stroke="#222" stroke-width="1.6"/><path d="M29.5 34h5" stroke="#222" stroke-width="1.6"/>`;
  else if (extra === "cap") extraSvg = `<path d="M14 24a18 15 0 0 1 36 0z" fill="#264653"/><path d="M10 25h44" stroke="#264653" stroke-width="4" stroke-linecap="round"/>`;
  else if (extra === "hat") extraSvg = `<ellipse cx="32" cy="22" rx="24" ry="5" fill="#dda15e"/><path d="M20 22a12 9 0 0 1 24 0z" fill="#dda15e"/>`;
  else if (extra === "helmet") extraSvg = `<path d="M13 30a19 17 0 0 1 38 0v4H13z" fill="#e63946"/><rect x="13" y="31" width="38" height="4" fill="#f1fa8c"/>`;

  return `<svg viewBox="0 0 64 64" width="62" height="62" role="img" aria-hidden="true">
    <circle cx="32" cy="32" r="30" fill="rgba(255,255,255,.08)"/>
    <path d="M12 64c2-12 10-17 20-17s18 5 20 17z" fill="${shirt}"/>
    <circle cx="32" cy="33" r="16" fill="${skin}"/>
    ${hairSvg}
    <circle cx="26" cy="34" r="1.8" fill="#1c1c1c"/><circle cx="38" cy="34" r="1.8" fill="#1c1c1c"/>
    <path d="M27 42q5 3 10 0" stroke="#1c1c1c" stroke-width="1.8" fill="none" stroke-linecap="round"/>
    ${extraSvg}
  </svg>`;
}

// ---------------------------------------------------------------------------
// Game state
// ---------------------------------------------------------------------------
let state = null;
let rafId = null;
let lastTs = 0;

function shuffled(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function newShift() {
  return {
    timeLeft: SHIFT_SECONDS, score: 0, treated: 0, decisions: 0, correct: 0, lost: 0,
    combo: 0, meds: MEDS_START, restockIn: RESTOCK_MS,
    patients: [], deck: shuffled(SCENARIOS), deckIdx: 0,
    selectedId: null, nextId: 1, spawnIn: 0, ended: false,
  };
}

function comboMultiplier() {
  return state.combo >= 6 ? 3 : state.combo >= 3 ? 2 : 1;
}

function spawnPatient() {
  if (state.patients.length >= MAX_ACTIVE) return;
  const s = state.deck[state.deckIdx % state.deck.length];
  state.deckIdx++;
  state.patients.push({ id: state.nextId++, ...s, patience: PATIENCE_MS, triageCorrect: false });
  sfx.arrive();
  renderQueue();
}

function renderQueue() {
  els.queue.innerHTML = "";
  if (state.patients.length === 0) {
    els.queue.innerHTML = `<p class="muted">Waiting room empty — next patient arriving…</p>`;
    return;
  }
  for (const p of state.patients) {
    const pct = Math.max(0, (p.patience / PATIENCE_MS) * 100);
    const btn = document.createElement("button");
    btn.className = "patient" + (p.id === state.selectedId ? " selected" : "") + (pct < 30 ? " critical" : "");
    btn.dataset.pid = p.id;
    btn.innerHTML = `
      <span class="avatar">${avatarSvg(p.look)}</span>
      <span class="info">
        <span class="who">${p.who}</span>
        <span class="symptoms" style="display:block">${p.symptoms}</span>
        <span class="patience${pct < 30 ? " low" : pct < 60 ? " mid" : ""}" style="display:block">
          <span class="patience-fill" style="display:block;height:100%;width:${pct}%"></span>
        </span>
      </span>`;
    btn.addEventListener("click", () => selectPatient(p.id));
    els.queue.appendChild(btn);
  }
}

function refreshPatienceBars() {
  for (const p of state.patients) {
    const ratio = p.patience / PATIENCE_MS;
    const el = els.queue.querySelector(`[data-pid="${p.id}"] .patience-fill`);
    if (el) el.style.width = `${Math.max(0, ratio * 100)}%`;
    const bar = els.queue.querySelector(`[data-pid="${p.id}"] .patience`);
    if (bar) {
      bar.classList.toggle("low", ratio < 0.3);
      bar.classList.toggle("mid", ratio >= 0.3 && ratio < 0.6);
    }
    const card = els.queue.querySelector(`[data-pid="${p.id}"]`);
    if (card) card.classList.toggle("critical", ratio < 0.3);
  }
}

function renderHud() {
  els.time.textContent = Math.ceil(state.timeLeft);
  els.score.textContent = state.score;
  els.combo.textContent = `×${comboMultiplier()}${state.combo ? ` (${state.combo})` : ""}`;
  els.comboWrap.classList.toggle("combo-hot", comboMultiplier() > 1);
  els.treated.textContent = state.treated;
  els.meds.textContent = state.meds;
  els.progress.style.width = `${(state.timeLeft / SHIFT_SECONDS) * 100}%`;
  els.treatBtn.disabled = state.meds <= 0;
  els.treatBtn.textContent = state.meds <= 0 ? "💊 Out of medicine…" : "💊 Treat now";
}

function feedback(text, good) {
  els.feedback.textContent = text;
  els.feedback.className = good ? "good" : "bad";
}

function floatScore(patientEl, text, color) {
  const span = document.createElement("span");
  span.className = "float-score";
  span.textContent = text;
  span.style.color = color;
  const r = patientEl.getBoundingClientRect();
  const pr = els.panel.getBoundingClientRect();
  span.style.left = `${r.left - pr.left + r.width / 2 - 30}px`;
  span.style.top = `${r.top - pr.top + 6}px`;
  els.panel.appendChild(span);
  setTimeout(() => span.remove(), 1150);
}

function burst(patientEl) {
  const r = patientEl.getBoundingClientRect();
  const pr = els.panel.getBoundingClientRect();
  const cx = r.left - pr.left + r.width / 2;
  const cy = r.top - pr.top + r.height / 2;
  const colors = ["#2ee6a8", "#22d3ee", "#ffd166", "#ffb703"];
  for (let i = 0; i < 14; i++) {
    const s = document.createElement("span");
    s.className = "particle";
    s.style.background = colors[i % colors.length];
    s.style.left = `${cx}px`; s.style.top = `${cy}px`;
    const ang = (i / 14) * Math.PI * 2;
    s.style.setProperty("--dx", `${Math.cos(ang) * 70}px`);
    s.style.setProperty("--dy", `${Math.sin(ang) * 55 - 18}px`);
    els.panel.appendChild(s);
    setTimeout(() => s.remove(), 850);
  }
}

function shake() {
  els.panel.classList.remove("shake");
  void els.panel.offsetWidth;
  els.panel.classList.add("shake");
}

function selectPatient(id) {
  state.selectedId = id;
  const p = state.patients.find((x) => x.id === id);
  if (!p) return;
  els.decision.hidden = false;
  els.decisionTitle.textContent = p.who;
  els.decisionSub.textContent = p.symptoms;
  els.triageRow.hidden = false;
  els.actionRow.hidden = true;
  feedback("Step 1: triage — how urgent is this patient?", true);
  els.feedback.className = "";
  renderQueue();
  els.decision.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function patientEl(id) {
  return els.queue.querySelector(`[data-pid="${id}"]`);
}

function resolvePatient(p, fullyCorrect) {
  const el = patientEl(p.id);
  if (fullyCorrect) {
    state.combo++;
    const base = 100 + Math.round((p.patience / PATIENCE_MS) * 50);
    const gained = base * comboMultiplier();
    state.score += gained;
    state.treated++;
    if (el) { floatScore(el, `+${gained}`, "#2ee6a8"); burst(el); }
    feedback(`✅ Correct! +${gained} pts${comboMultiplier() > 1 ? ` (combo ×${comboMultiplier()})` : ""}. ${p.note}`, true);
    if (state.combo >= 3) sfx.great(); else sfx.good();
  } else {
    state.combo = 0;
    if (el) floatScore(el, "stabilized", "#ffd166");
    feedback(`⚠ Patient stabilized, but the call wasn't perfect. ${p.note}`, false);
    sfx.bad();
  }
  state.patients = state.patients.filter((x) => x.id !== p.id);
  state.selectedId = null;
  els.decision.hidden = state.patients.length === 0;
  if (state.patients.length > 0) {
    els.decisionTitle.textContent = "Select the next patient";
    els.decisionSub.textContent = "Tap a patient card above.";
    els.triageRow.hidden = true;
    els.actionRow.hidden = true;
  }
  renderQueue();
  renderHud();
}

function onTriage(choice) {
  const p = state.patients.find((x) => x.id === state.selectedId);
  if (!p) return;
  state.decisions++;
  if (choice === p.triage) {
    state.correct++;
    p.triageCorrect = true;
    feedback("✔ Triage correct. Step 2: choose the action.", true);
    sfx.good();
  } else {
    state.correct += 0;
    state.combo = 0;
    state.score = Math.max(0, state.score - 30);
    p.patience = Math.max(3000, p.patience - 6000);
    p.triageCorrect = false;
    feedback(`✘ Wrong triage (−30). This patient is ${p.triage}. Now choose the action.`, false);
    sfx.bad();
    shake();
  }
  els.triageRow.hidden = true;
  els.actionRow.hidden = false;
  renderHud();
  renderQueue();
}

function onAction(choice) {
  const p = state.patients.find((x) => x.id === state.selectedId);
  if (!p) return;
  if (choice === "TREAT") {
    if (state.meds <= 0) {
      feedback("💊 Medicine shelf is empty — the pharmacy restock is on its way.", false);
      sfx.bad();
      return;
    }
    state.meds--;
  }
  state.decisions++;
  const actionCorrect = choice === p.action;
  if (actionCorrect) state.correct++;
  else { state.score = Math.max(0, state.score - 20); state.combo = 0; }
  resolvePatient(p, p.triageCorrect && actionCorrect);
}

function tick(dtMs) {
  if (state.ended) return;
  state.timeLeft -= dtMs / 1000;
  if (state.timeLeft <= 0) { endShift(); return; }

  state.spawnIn -= dtMs;
  if (state.spawnIn <= 0) {
    spawnPatient();
    state.spawnIn = 3200 + Math.random() * 2400;
  }

  state.restockIn -= dtMs;
  if (state.restockIn <= 0) {
    state.restockIn = RESTOCK_MS;
    if (state.meds < MEDS_MAX) {
      state.meds++;
      // Don't overwrite an open triage/action prompt mid-decision.
      if (state.selectedId === null) {
        feedback("🚚 Pharmacy restock arrived — instant settlement keeps the shelf stocked.", true);
      }
    }
  }

  let changed = false;
  for (const p of [...state.patients]) {
    p.patience -= dtMs;
    if (p.patience <= 0) {
      state.patients = state.patients.filter((x) => x.id !== p.id);
      state.lost++;
      state.combo = 0;
      state.score = Math.max(0, state.score - 50);
      if (state.selectedId === p.id) { state.selectedId = null; els.decision.hidden = true; }
      feedback(`💔 ${p.who} deteriorated while waiting (−50).`, false);
      sfx.lost();
      shake();
      changed = true;
    }
  }
  if (changed) renderQueue(); else refreshPatienceBars();
  renderHud();
}

function loop(ts) {
  if (!state) return;
  const dt = Math.min(100, ts - lastTs);
  lastTs = ts;
  tick(dt);
  if (state && !state.ended) rafId = requestAnimationFrame(loop);
}

function startShift() {
  state = newShift();
  els.start.hidden = true;
  els.end.hidden = true;
  els.play.hidden = false;
  els.decision.hidden = true;
  spawnPatient();
  spawnPatient();
  renderQueue();
  renderHud();
  cancelAnimationFrame(rafId);
  lastTs = performance.now();
  rafId = requestAnimationFrame(loop);
}

function accuracyBps() {
  if (!state.decisions) return 0;
  return Math.round((state.correct / state.decisions) * 10000);
}

function endShift() {
  if (state.ended) return;
  state.ended = true;
  state.timeLeft = 0;
  cancelAnimationFrame(rafId);
  renderHud();
  const finalScore = state.score;
  const badge = finalScore >= 500;
  els.play.hidden = true;
  els.end.hidden = false;
  els.summary.innerHTML = `
    <table>
      <tr><td>Final score</td><td>${finalScore}</td></tr>
      <tr><td>Patients treated correctly</td><td>${state.treated}</td></tr>
      <tr><td>Patients who deteriorated</td><td>${state.lost}</td></tr>
      <tr><td>Decision accuracy</td><td>${(accuracyBps() / 100).toFixed(1)}%</td></tr>
      <tr><td>Badge (500+ pts)</td><td>${badge ? "🏅 Earned — 100 WARD on submit" : "Not this shift"}</td></tr>
    </table>`;
  els.chainStatus.textContent = "";
  $("btn-submit").disabled = false;
  const savedName = localStorage.getItem("wardchain-nurse-name");
  if (savedName && !els.name.value) els.name.value = savedName;
  sfx.end();
}

async function submitOnChain() {
  const btn = $("btn-submit");
  const setStatus = (html) => { els.chainStatus.innerHTML = html; };
  const nurseName = els.name.value.trim();
  if (!nurseName) {
    setStatus("✏ Please enter a nurse name first — it is set on the leaderboard at your first submit.");
    els.name.focus();
    return;
  }
  btn.disabled = true;
  try {
    const { publicKey, hashes, record } = await registerAndSubmit(
      { name: nurseName, score: state.score, treated: state.treated, accuracyBps: accuracyBps() },
      (msg) => setStatus(msg),
    );
    localStorage.setItem("wardchain-nurse-name", nurseName);
    const links = Object.entries(hashes)
      .map(([k, h]) => `<a href="${CONFIG.explorerTx(h)}" target="_blank" rel="noopener">${k} tx</a>`)
      .join(" · ");
    const badges = record ? Number(record.badges) : "?";
    const best = record ? Number(record.best_score) : "?";
    const shownName = record ? escapeHtml(record.name) : escapeHtml(nurseName);
    setStatus(`✅ Shift settled on-chain for <b>${shownName}</b> (<code>${publicKey.slice(0, 8)}…</code>) — best score ${best}, badges ${badges}. ${links}`);
    sfx.great();
    await loadLeaderboard();
  } catch (err) {
    setStatus(`⚠ ${err.message ?? err}`);
    btn.disabled = false;
  }
}

async function loadLeaderboard() {
  try {
    const entries = await fetchLeaderboard(10);
    if (!entries.length) {
      els.board.innerHTML = `<li class="muted">No shifts recorded yet — be the first.</li>`;
      return;
    }
    els.board.innerHTML = entries
      .map((e, i) => `<li><span class="rank">#${i + 1}</span><span style="flex:1"><b>${escapeHtml(e.name)}</b><br><span class="meta">🏅 ${e.badges} · ${e.totalShifts} shift(s)</span></span><span class="score">${e.bestScore} pts</span></li>`)
      .join("");
  } catch (err) {
    els.board.innerHTML = `<li class="muted">Leaderboard unavailable: ${escapeHtml(String(err.message ?? err))}</li>`;
  }
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

$("btn-start").addEventListener("click", startShift);
$("btn-again").addEventListener("click", startShift);
$("btn-submit").addEventListener("click", submitOnChain);
$("btn-refresh-board").addEventListener("click", loadLeaderboard);
els.triageRow.addEventListener("click", (e) => {
  const b = e.target.closest("[data-triage]");
  if (b) onTriage(b.dataset.triage);
});
els.actionRow.addEventListener("click", (e) => {
  const b = e.target.closest("[data-action]");
  if (b) onAction(b.dataset.action);
});

$("contract-id").textContent = CONFIG.contractId;
$("contract-id-short").textContent = CONFIG.contractId.slice(0, 10) + "…";
$("contract-link").href = CONFIG.explorerContract(CONFIG.contractId);
$("token-id").textContent = CONFIG.tokenId;
$("token-link").href = CONFIG.explorerContract(CONFIG.tokenId);
loadLeaderboard();
