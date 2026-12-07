/* Cesta k milionům – herní logika */
(() => {
  "use strict";

  const APP_VERSION = "1.2.0";

  // Tabulka výher (Kč) – otázka 1 až 15
  const PRIZES = [1000, 2000, 3000, 5000, 10000, 20000, 40000, 80000, 160000, 320000, 640000, 1250000, 2500000, 5000000, 10000000];
  // Garantované částky: po 5. a 10. otázce (index 4 a 9)
  const SAFE_LEVELS = [4, 9];
  // Časový limit podle čísla otázky
  const timeFor = (lvl) => (lvl < 5 ? 30 : lvl < 10 ? 45 : 60);
  // Obtížnost podle čísla otázky (1–5)
  const difficultyFor = (lvl) => Math.floor(lvl / 3) + 1;

  const LS = {
    seen: "ckm-seen",
    catsOff: "ckm-cats-off", // vypnuté kategorie (nové kategorie jsou tak automaticky zapnuté)
    timeout: "ckm-timeout",
    sound: "ckm-sound",
    best: "ckm-best",
  };

  // ---------- pomocné ----------
  const $ = (s) => document.querySelector(s);
  const fmt = (n) => n.toLocaleString("cs-CZ").replace(/ /g, " ") + " Kč";
  const rand = (a, b) => a + Math.random() * (b - a);
  const shuffle = (arr) => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const load = (k, def) => {
    try { const v = localStorage.getItem(k); return v === null ? def : JSON.parse(v); } catch { return def; }
  };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignorovat */ } };

  // Každé otázce přiřadíme stabilní ID (kategorie + pořadí)
  const ALL = [];
  Object.entries(CATEGORIES).forEach(([key, cat]) => {
    cat.q.forEach((q, i) => {
      ALL.push({ id: key + "-" + i, cat: key, d: q[0], text: q[1], correct: q[2], wrong: q.slice(3, 6), expl: q[6] || "", notes: q.slice(7, 10) });
    });
  });

  // ---------- zvuky (Web Audio, bez externích souborů) ----------
  let audioCtx = null;
  let soundOn = load(LS.sound, true);
  function tone(freq, dur, type = "sine", vol = 0.15, delay = 0) {
    if (!soundOn) return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      const t = audioCtx.currentTime + delay;
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.type = type; o.frequency.value = freq;
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g).connect(audioCtx.destination);
      o.start(t); o.stop(t + dur);
    } catch { /* zvuk není podstatný */ }
  }
  const sfx = {
    tick: () => tone(880, 0.08, "square", 0.05),
    lock: () => tone(330, 0.25, "triangle", 0.15),
    correct: () => { tone(523, 0.15, "sine", 0.18); tone(659, 0.15, "sine", 0.18, 0.12); tone(784, 0.3, "sine", 0.18, 0.24); },
    wrong: () => { tone(300, 0.3, "sawtooth", 0.12); tone(200, 0.5, "sawtooth", 0.12, 0.25); },
    win: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0.25, "sine", 0.18, i * 0.15)),
    help: () => tone(660, 0.15, "sine", 0.12),
  };

  // ---------- stav hry ----------
  const state = {
    level: 0,             // index aktuální otázky (0–14) = počet správných odpovědí
    q: null,              // aktuální otázka
    answers: [],          // [{text, correct}]
    removed: new Set(),   // indexy odebrané 50:50
    used: { fifty: false, phone: false, audience: false },
    locked: true,
    timeLeft: 0,
    timerId: null,
    gameSeen: new Set(),
    lastCat: null,
  };

  // ---------- nastavení ----------
  function selectedCats() {
    const off = load(LS.catsOff, []);
    const keys = Object.keys(CATEGORIES);
    const sel = keys.filter((k) => !(Array.isArray(off) && off.includes(k)));
    return sel.length ? sel : keys;
  }

  function renderSettings() {
    const list = $("#cat-list");
    const sel = selectedCats();
    list.innerHTML = "";
    Object.entries(CATEGORIES).forEach(([key, cat]) => {
      const lab = document.createElement("label");
      lab.className = "cat-item";
      lab.innerHTML = `<input type="checkbox" value="${key}" ${sel.includes(key) ? "checked" : ""}> ${cat.icon} ${cat.name} <span class="hint">(${cat.q.length})</span>`;
      list.appendChild(lab);
    });
    list.addEventListener("change", () => {
      let chosen = [...list.querySelectorAll("input:checked")].map((i) => i.value);
      if (!chosen.length) {
        // alespoň jedna kategorie musí zůstat
        list.querySelector("input").checked = true;
        chosen = [list.querySelector("input").value];
      }
      save(LS.catsOff, Object.keys(CATEGORIES).filter((k) => !chosen.includes(k)));
      updateCatCount();
    });
    updateCatCount();

    const tmo = load(LS.timeout, "safe");
    document.querySelectorAll('input[name="timeout"]').forEach((r) => {
      r.checked = r.value === tmo;
      r.addEventListener("change", () => save(LS.timeout, r.value));
    });

    const snd = $("#opt-sound");
    snd.checked = soundOn;
    snd.addEventListener("change", () => setSound(snd.checked));

    $("#btn-reset-seen").addEventListener("click", (e) => {
      save(LS.seen, []);
      e.target.textContent = "✓ Hotovo – otázky se mohou znovu opakovat";
    });
  }

  function updateCatCount() {
    const cats = selectedCats();
    const n = ALL.filter((q) => cats.includes(q.cat)).length;
    $("#cat-count").textContent = `Vybráno ${cats.length} z ${Object.keys(CATEGORIES).length} kategorií, celkem ${n} otázek.`;
  }

  function setSound(on) {
    soundOn = on;
    save(LS.sound, on);
    $("#btn-sound").textContent = on ? "🔊" : "🔇";
    $("#opt-sound").checked = on;
  }

  function renderBest() {
    const best = load(LS.best, 0);
    $("#best-score").textContent = best > 0 ? `🏅 Tvoje nejvyšší výhra: ${fmt(best)}` : "";
  }

  // ---------- žebříček ----------
  function renderLadder(el, current) {
    el.innerHTML = "";
    PRIZES.forEach((p, i) => {
      const li = document.createElement("li");
      const isSafe = SAFE_LEVELS.includes(i);
      li.className = [
        isSafe ? "safe" : "",
        i === 14 ? "top" : "",
        current !== undefined && i < current ? "done" : "",
        current === i ? "current" : "",
      ].join(" ").trim();
      const time = timeFor(i);
      li.innerHTML = `<span class="n">${i + 1}</span><span>${fmt(p)}${isSafe ? " 🔒" : ""}<span class="t">${current === undefined ? time + " s" : ""}</span></span>`;
      el.appendChild(li);
    });
  }

  const guaranteed = (lvl) => (lvl >= 10 ? PRIZES[9] : lvl >= 5 ? PRIZES[4] : 0); // lvl = počet správných odpovědí
  const current = (lvl) => (lvl > 0 ? PRIZES[lvl - 1] : 0);

  // ---------- výběr otázky ----------
  function pickQuestion(lvl) {
    const d = difficultyFor(lvl);
    const cats = selectedCats();
    const seen = new Set(load(LS.seen, []));
    let pool = ALL.filter((q) => q.d === d && cats.includes(q.cat) && !state.gameSeen.has(q.id));
    let fresh = pool.filter((q) => !seen.has(q.id));
    if (!fresh.length) {
      // všechny otázky této obtížnosti už padly → zapomeneme je a začneme znovu
      const ids = new Set(pool.map((q) => q.id));
      save(LS.seen, [...seen].filter((id) => !ids.has(id)));
      fresh = pool;
    }
    // preferujeme jinou kategorii než u předchozí otázky
    const varied = fresh.filter((q) => q.cat !== state.lastCat);
    const from = varied.length ? varied : fresh;
    const q = from[Math.floor(Math.random() * from.length)];
    state.gameSeen.add(q.id);
    state.lastCat = q.cat;
    const s = new Set(load(LS.seen, []));
    s.add(q.id);
    save(LS.seen, [...s]);
    return q;
  }

  // ---------- obrazovky ----------
  function show(id) {
    document.querySelectorAll(".screen").forEach((s) => s.classList.toggle("active", s.id === id));
    window.scrollTo(0, 0);
  }

  // ---------- průběh hry ----------
  function startGame() {
    // odemknutí zvuku na iOS (musí být v reakci na dotyk)
    tone(1, 0.01, "sine", 0.0001);
    state.level = 0;
    state.used = { fifty: false, phone: false, audience: false };
    state.gameSeen = new Set();
    state.lastCat = null;
    ["fifty", "phone", "audience"].forEach((k) => ($("#ll-" + k).disabled = false));
    show("screen-game");
    nextQuestion();
  }

  function nextQuestion() {
    const lvl = state.level;
    state.q = pickQuestion(lvl);
    state.answers = shuffle([
      { text: state.q.correct, correct: true, note: state.q.expl },
      ...state.q.wrong.map((t, i) => ({ text: t, correct: false, note: state.q.notes[i] || "" })),
    ]);
    state.chosen = -1;
    state.removed = new Set();

    $("#q-text").textContent = state.q.text;
    $("#q-num").textContent = lvl + 1;
    $("#q-prize").textContent = fmt(PRIZES[lvl]);
    $("#q-safe").textContent = fmt(guaranteed(lvl));
    $("#walk-amount").textContent = fmt(current(lvl));
    const help = $("#help-panel");
    help.hidden = true; help.innerHTML = "";

    document.querySelectorAll(".answer").forEach((b, i) => {
      b.className = "answer";
      b.disabled = false;
      b.querySelector(".txt").textContent = state.answers[i].text;
    });
    renderLadder($("#ladder"), lvl);
    state.locked = false;
    $("#btn-walk").disabled = false;
    updateLifelineButtons();
    startTimer(timeFor(lvl));
  }

  function updateLifelineButtons() {
    ["fifty", "phone", "audience"].forEach((k) => ($("#ll-" + k).disabled = state.used[k] || state.locked));
  }

  // ---------- časomíra ----------
  function startTimer(sec) {
    stopTimer();
    state.timeLeft = sec;
    const ring = $("#timer-ring");
    const C = 119.38; // obvod kružnice r=19
    ring.style.transition = "none";
    ring.style.strokeDashoffset = 0;
    void ring.getBoundingClientRect();
    ring.style.transition = "";
    const draw = () => {
      $("#timer-text").textContent = state.timeLeft;
      ring.style.strokeDashoffset = C * (1 - state.timeLeft / sec);
      $("#timer").classList.toggle("warn", state.timeLeft <= 10);
    };
    draw();
    state.timerId = setInterval(() => {
      state.timeLeft--;
      draw();
      if (state.timeLeft <= 10 && state.timeLeft > 0) sfx.tick();
      if (state.timeLeft <= 0) {
        stopTimer();
        onTimeout();
      }
    }, 1000);
  }
  function stopTimer() {
    if (state.timerId) clearInterval(state.timerId);
    state.timerId = null;
  }

  function lockUi() {
    state.locked = true;
    stopTimer();
    document.querySelectorAll(".answer").forEach((b) => (b.disabled = true));
    $("#btn-walk").disabled = true;
    updateLifelineButtons();
  }

  // ---------- odpověď (bez potvrzování) ----------
  function answer(i) {
    if (state.locked || state.removed.has(i)) return;
    lockUi();
    sfx.lock();
    const btns = document.querySelectorAll(".answer");
    btns[i].classList.add("selected");
    state.chosen = i;
    const ok = state.answers[i].correct;
    const correctIdx = state.answers.findIndex((a) => a.correct);

    setTimeout(() => {
      btns[i].classList.remove("selected");
      if (ok) {
        btns[i].classList.add("correct");
        state.level++;
        if (state.level === 15) {
          sfx.win();
          setTimeout(() => endGame("win"), 1500);
        } else {
          sfx.correct();
          renderLadder($("#ladder"), state.level);
          setTimeout(nextQuestion, 1600);
        }
      } else {
        btns[i].classList.add("wrong");
        btns[correctIdx].classList.add("correct");
        sfx.wrong();
        setTimeout(() => endGame("wrong"), 2200);
      }
    }, 1000);
  }

  function onTimeout() {
    if (state.locked) return;
    lockUi();
    sfx.wrong();
    const correctIdx = state.answers.findIndex((a) => a.correct);
    document.querySelectorAll(".answer")[correctIdx].classList.add("correct");
    setTimeout(() => endGame("timeout"), 2200);
  }

  function walkAway() {
    if (state.locked) return;
    lockUi();
    const correctIdx = state.answers.findIndex((a) => a.correct);
    document.querySelectorAll(".answer")[correctIdx].classList.add("correct");
    setTimeout(() => endGame("walk"), 1500);
  }

  function endGame(reason) {
    stopTimer();
    const lvl = state.level;
    let amount, title, text, icon;
    const correctText = state.q ? state.q.correct : "";
    switch (reason) {
      case "win":
        amount = PRIZES[14]; icon = "🏆"; title = "Gratulujeme!";
        text = "Správně jsi zodpověděl(a) všech 15 otázek a vyhráváš hlavní výhru!";
        break;
      case "walk":
        amount = current(lvl); icon = "🚪"; title = "Odcházíš s výhrou";
        text = `Rozhodl(a) ses odejít. Správná odpověď byla: „${correctText}“.`;
        break;
      case "timeout": {
        const keep = load(LS.timeout, "safe") === "keep";
        amount = keep ? current(lvl) : guaranteed(lvl);
        icon = "⏰"; title = "Čas vypršel";
        text = `Správná odpověď byla: „${correctText}“.`;
        break;
      }
      default:
        amount = guaranteed(lvl); icon = "❌"; title = "Špatná odpověď";
        text = `Správná odpověď byla: „${correctText}“.`;
    }
    $("#end-icon").textContent = icon;
    $("#end-title").textContent = title;
    $("#end-reason").textContent = text;
    $("#end-amount").textContent = fmt(amount);
    $("#end-correct").textContent = `Počet správných odpovědí: ${lvl} z 15`;
    renderExplanation(reason);
    if (amount > load(LS.best, 0)) save(LS.best, amount);
    show("screen-end");
  }

  // ---------- vysvětlení (naučná část) ----------
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  function renderExplanation(reason) {
    const box = $("#explain");
    if (reason === "win" || !state.q || !state.q.expl) {
      box.hidden = true;
      box.innerHTML = "";
      return;
    }
    const items = state.answers.map((a, i) => {
      const cls = a.correct ? "ok" : i === state.chosen ? "bad" : "";
      const tag = a.correct ? "✅ správně" : i === state.chosen ? "❌ tvoje odpověď" : "";
      return `<li class="${cls}"><span class="ex-key">${LETTERS[i]}</span><div><b>${esc(a.text)}</b>${tag ? ` <span class="ex-tag">${tag}</span>` : ""}<br><span class="ex-note">${esc(a.note)}</span></div></li>`;
    });
    box.innerHTML = `<h3>📖 Proč je to tak?</h3><p class="ex-q">${esc(state.q.text)}</p><ul>${items.join("")}</ul>`;
    box.hidden = false;
  }

  // ---------- nápovědy ----------
  function visibleIdx() {
    return [0, 1, 2, 3].filter((i) => !state.removed.has(i));
  }

  function useFifty() {
    if (state.locked || state.used.fifty) return;
    state.used.fifty = true;
    sfx.help();
    const wrong = shuffle(visibleIdx().filter((i) => !state.answers[i].correct)).slice(0, 2);
    wrong.forEach((i) => {
      state.removed.add(i);
      const b = document.querySelectorAll(".answer")[i];
      b.classList.add("removed");
      b.disabled = true;
    });
    updateLifelineButtons();
  }

  const FRIENDS = ["Petr", "Jana", "strejda Karel", "Lucie", "děda Josef", "Martin", "Eva", "Tomáš"];
  const LETTERS = ["A", "B", "C", "D"];

  function usePhone() {
    if (state.locked || state.used.phone) return;
    state.used.phone = true;
    sfx.help();
    const d = state.q.d;
    const pKnow = [0.95, 0.85, 0.72, 0.58, 0.45][d - 1];
    const vis = visibleIdx();
    const correctIdx = state.answers.findIndex((a) => a.correct);
    const knows = Math.random() < pKnow;
    const pick = knows ? correctIdx : shuffle(vis.filter((i) => i !== correctIdx))[0];
    const name = FRIENDS[Math.floor(Math.random() * FRIENDS.length)];
    const ans = `${LETTERS[pick]} – „${state.answers[pick].text}“`;
    let msg;
    if (knows && d <= 2) msg = `Tohle vím jistě, je to ${ans}.`;
    else if (knows) msg = `Myslím, že je to ${ans}. Jsem si docela jistý(á).`;
    else msg = `Hmm, tím si vůbec nejsem jistý(á)… Tipl(a) bych ${ans}.`;
    const help = $("#help-panel");
    help.innerHTML = `<span class="who">📞 ${name}:</span> ${msg}`;
    help.hidden = false;
    updateLifelineButtons();
  }

  function useAudience() {
    if (state.locked || state.used.audience) return;
    state.used.audience = true;
    sfx.help();
    const d = state.q.d;
    const vis = visibleIdx();
    const correctIdx = state.answers.findIndex((a) => a.correct);
    const [lo, hi] = [[55, 85], [45, 72], [35, 60], [28, 50], [22, 44]][d - 1];
    const weights = [0, 0, 0, 0];
    // u těžkých otázek se publikum občas splete
    const misled = d >= 4 && Math.random() < 0.2 && vis.length > 1;
    const favorite = misled ? shuffle(vis.filter((i) => i !== correctIdx))[0] : correctIdx;
    weights[favorite] = rand(lo, hi);
    vis.filter((i) => i !== favorite).forEach((i) => (weights[i] = rand(5, 30)));
    if (vis.length === 2) {
      // po 50:50 má favorit jasnější převahu
      weights[favorite] = rand(lo + 10, hi + 10);
    }
    const sum = weights.reduce((a, b) => a + b, 0);
    let pct = weights.map((w) => Math.round((w / sum) * 100));
    const diff = 100 - pct.reduce((a, b) => a + b, 0);
    pct[favorite] += diff;

    const help = $("#help-panel");
    help.innerHTML = `<span class="who">👥 Hlasování publika</span><div class="bars">${[0, 1, 2, 3]
      .map((i) => `<div class="bar"><span>${state.removed.has(i) ? "" : pct[i] + " %"}</span><div class="fill" data-h="${state.removed.has(i) ? 0 : pct[i]}"></div><span class="lbl">${LETTERS[i]}</span></div>`)
      .join("")}</div>`;
    help.hidden = false;
    requestAnimationFrame(() =>
      requestAnimationFrame(() => help.querySelectorAll(".fill").forEach((f) => (f.style.height = Math.max(f.dataset.h * 0.8, 0) + "%")))
    );
    updateLifelineButtons();
  }

  // ---------- události ----------
  function bind() {
    $("#btn-start").addEventListener("click", startGame);
    $("#btn-again").addEventListener("click", startGame);
    $("#btn-menu").addEventListener("click", () => { renderBest(); show("screen-start"); });
    document.querySelectorAll(".answer").forEach((b) => b.addEventListener("click", () => answer(+b.dataset.i)));
    $("#btn-walk").addEventListener("click", walkAway);
    $("#ll-fifty").addEventListener("click", useFifty);
    $("#ll-phone").addEventListener("click", usePhone);
    $("#ll-audience").addEventListener("click", useAudience);
    $("#btn-sound").addEventListener("click", () => setSound(!soundOn));
    $("#btn-ladder").addEventListener("click", () => $("#side").classList.toggle("open"));
    $("#side").addEventListener("click", () => $("#side").classList.remove("open"));

    // klávesnice: A–D nebo 1–4
    document.addEventListener("keydown", (e) => {
      if (!$("#screen-game").classList.contains("active")) return;
      const k = e.key.toLowerCase();
      const map = { a: 0, b: 1, c: 2, d: 3, 1: 0, 2: 1, 3: 2, 4: 3 };
      if (k in map) answer(map[k]);
    });

    // když uživatel přepne aplikaci, čas běží dál (jako v soutěži) – nic nepozastavujeme
  }

  // ---------- start ----------
  function init() {
    renderSettings();
    renderLadder($("#ladder-static"));
    renderBest();
    setSound(soundOn);
    bind();
    $("#version").textContent = "v" + APP_VERSION;

    if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    }
  }

  // zpřístupnění pro automatické testy
  window.__game = { state, PRIZES, ALL, guaranteed, timeFor, difficultyFor };

  init();
})();
