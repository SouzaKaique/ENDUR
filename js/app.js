/* ENDUR — lógica da interface (JavaScript puro, sem build) */
(function () {
  'use strict';

  var DATA = window.ENDUR_DATA || { days: [] };
  var DAYS = DATA.days;
  var STORAGE_KEY = 'endur.v1';
  var REST_PRESETS = [60, 90, 120];

  /* =========================================================
   * Armazenamento (localStorage com try/catch)
   * ======================================================= */
  function defaultState() {
    return { days: {}, history: [], settings: { rest: 90 } };
  }

  function normalizeState(raw) {
    var s = defaultState();
    if (!raw || typeof raw !== 'object') return s;
    if (raw.days && typeof raw.days === 'object') s.days = raw.days;
    if (Array.isArray(raw.history)) s.history = raw.history.filter(function (h) { return h && h.date && h.dayId; });
    if (raw.settings && typeof raw.settings === 'object') {
      var r = Number(raw.settings.rest);
      if (REST_PRESETS.indexOf(r) !== -1) s.settings.rest = r;
    }
    return s;
  }

  function loadState() {
    try {
      var txt = localStorage.getItem(STORAGE_KEY);
      return txt ? normalizeState(JSON.parse(txt)) : defaultState();
    } catch (e) {
      console.warn('Falha ao ler dados salvos', e);
      return defaultState();
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      console.warn('Falha ao salvar', e);
      toast('Não foi possível salvar os dados');
      return false;
    }
  }

  var state = loadState();

  function dayState(dayId) {
    var d = state.days[dayId];
    if (!d || typeof d !== 'object') d = state.days[dayId] = {};
    if (!d.sets || typeof d.sets !== 'object') d.sets = {};
    if (!d.loads || typeof d.loads !== 'object') d.loads = {};
    if (!d.notes || typeof d.notes !== 'object') d.notes = {};
    if (typeof d.rounds !== 'number') d.rounds = 0;
    return d;
  }

  function setsFor(dayId, ex) {
    var d = dayState(dayId);
    var arr = Array.isArray(d.sets[ex.id]) ? d.sets[ex.id] : [];
    var out = [];
    for (var i = 0; i < ex.sets; i++) out.push(!!arr[i]);
    d.sets[ex.id] = out;
    return out;
  }

  /* =========================================================
   * Utilidades
   * ======================================================= */
  function $(id) { return document.getElementById(id); }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function fmt(sec) {
    sec = Math.max(0, Math.ceil(sec));
    var m = Math.floor(sec / 60);
    var s = sec % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  function fmtUp(sec) {
    sec = Math.max(0, Math.floor(sec));
    var m = Math.floor(sec / 60);
    var s = sec % 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }

  function findDay(id) {
    for (var i = 0; i < DAYS.length; i++) if (DAYS[i].id === id) return DAYS[i];
    return null;
  }

  /** Segunda (1) → 1º dia … ; domingo ou dia sem treino (ex.: sábado com 5 dias) → 1º dia */
  function todayDayId() {
    var dow = new Date().getDay();
    var idx = dow === 0 ? 0 : dow - 1;
    return (DAYS[idx] || DAYS[0]).id;
  }

  var toastTimer = null;
  function toast(msg) {
    var el = $('toast');
    el.textContent = msg;
    el.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-visible'); }, 2400);
  }

  /* =========================================================
   * Áudio (Web Audio API) — desbloqueio no primeiro toque (iOS)
   * ======================================================= */
  var audioCtx = null;

  function unlockAudio() {
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      // buffer silencioso para "destravar" o áudio no iOS
      var buf = audioCtx.createBuffer(1, 1, 22050);
      var src = audioCtx.createBufferSource();
      src.buffer = buf;
      src.connect(audioCtx.destination);
      src.start(0);
    } catch (e) { /* sem áudio, sem problema */ }
  }

  function beep(freq, duration, volume) {
    if (!audioCtx) return;
    try {
      if (audioCtx.state === 'suspended') audioCtx.resume();
      var t = audioCtx.currentTime;
      var osc = audioCtx.createOscillator();
      var gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(volume || 0.5, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(t);
      osc.stop(t + duration + 0.05);
    } catch (e) { /* ignora */ }
  }

  function beepShort() { beep(880, 0.12, 0.45); }
  function beepLong() { beep(1320, 0.45, 0.6); }
  function beepDone() {
    beepLong();
    setTimeout(beepLong, 550);
    setTimeout(function () { beep(1760, 0.6, 0.6); }, 1100);
  }

  /* =========================================================
   * Tela ligada (Screen Wake Lock API) — opcional
   * ======================================================= */
  var wakeLock = null;
  var wantWakeLock = false;

  function requestWakeLock() {
    wantWakeLock = true;
    if (!('wakeLock' in navigator)) return;
    if (wakeLock || document.visibilityState !== 'visible') return;
    try {
      navigator.wakeLock.request('screen').then(function (lock) {
        wakeLock = lock;
        lock.addEventListener('release', function () { wakeLock = null; });
      }).catch(function () { /* ignora */ });
    } catch (e) { /* ignora */ }
  }

  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') {
      if (wantWakeLock) requestWakeLock();
      tick(); // atualiza timers imediatamente ao voltar
    }
  });

  function onFirstInteraction() {
    unlockAudio();
    requestWakeLock();
  }
  // Mantidos ativos: o iOS pode suspender o áudio ao voltar do segundo plano
  document.addEventListener('touchend', onFirstInteraction, { passive: true });
  document.addEventListener('click', onFirstInteraction);

  /* =========================================================
   * Estado da interface
   * ======================================================= */
  var currentDayId = todayDayId();
  var currentView = 'treino';

  /* ---------- Descanso ---------- */
  var rest = { running: false, endAt: 0, finished: false, lastKey: null };

  /* ---------- Condicionamento (um timer por dia) ---------- */
  var condTimers = {}; // dayId -> { running, startedAt, base, lastKey, done }
  var LEAD_IN = 3; // contagem 3-2-1 antes de começar (EMOM, AMRAP, intervalado)

  function condTimer(dayId) {
    if (!condTimers[dayId]) condTimers[dayId] = { running: false, startedAt: 0, base: 0, lastKey: null, done: false };
    return condTimers[dayId];
  }

  function condElapsed(t) {
    return t.base + (t.running ? (Date.now() - t.startedAt) / 1000 : 0);
  }

  /* =========================================================
   * Renderização
   * ======================================================= */
  function renderTabs() {
    var today = todayDayId();
    $('dayTabs').innerHTML = DAYS.map(function (d) {
      var cls = 'day-tab' + (d.id === currentDayId ? ' is-active' : '') + (d.id === today ? ' is-today' : '');
      return '<button type="button" role="tab" class="' + cls + '" data-day="' + esc(d.id) + '" data-color="' + esc(d.color) +
        '" aria-selected="' + (d.id === currentDayId) + '">' + esc(d.label) + '</button>';
    }).join('');
  }

  function lastLoadFor(exId) {
    for (var i = 0; i < state.history.length; i++) {
      var h = state.history[i];
      var list = h.exercises || [];
      for (var j = 0; j < list.length; j++) {
        if (list[j].id === exId && list[j].load && String(list[j].load).trim()) {
          return { load: String(list[j].load).trim(), date: h.date };
        }
      }
    }
    return null;
  }

  function shortDate(iso) {
    try {
      return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
    } catch (e) { return ''; }
  }

  function renderDay() {
    var day = findDay(currentDayId);
    if (!day) return;
    var ds = dayState(day.id);
    document.body.setAttribute('data-color', day.color);

    $('dayHeader').innerHTML =
      '<p class="day-label">' + esc(day.label) + '</p>' +
      '<p class="day-title">' + esc(day.title) + '</p>';

    $('exerciseList').innerHTML = day.exercises.map(function (ex) {
      var sets = setsFor(day.id, ex);
      var allDone = sets.length && sets.every(Boolean);
      var last = lastLoadFor(ex.id);
      var btns = sets.map(function (done, i) {
        return '<button type="button" class="set-btn' + (done ? ' is-done' : '') + '" data-ex="' + esc(ex.id) +
          '" data-set="' + i + '" aria-pressed="' + done + '" aria-label="Série ' + (i + 1) + '">' + (i + 1) + '</button>';
      }).join('');
      return '' +
        '<article class="exercise' + (allDone ? ' is-done' : '') + '" data-ex="' + esc(ex.id) + '">' +
          '<div class="ex-head">' +
            '<h3 class="ex-name">' + esc(ex.name) + '</h3>' +
            '<span class="ex-scheme">' + (ex.sets > 1 ? esc(ex.sets) + '×' : '') + esc(ex.reps) + '</span>' +
          '</div>' +
          (ex.cardio ? '<p class="ex-cardio">+ ' + esc(ex.cardio) + '</p>' : '') +
          (ex.note ? '<p class="ex-note">' + esc(ex.note) + '</p>' : '') +
          (ex.timer ? '<button type="button" class="ex-timer" data-timer="' + esc(ex.id) + '">' +
            '<span class="ex-timer-label">⏱ ' + esc(ex.timer.label || 'Timer') + '</span>' +
            '<span class="ex-timer-time" data-timer-time="' + esc(ex.id) + '">' + fmt(ex.timer.seconds) + '</span></button>' : '') +
          '<div class="sets">' + btns + '</div>' +
          '<div class="ex-fields">' +
            '<label class="field">' +
              '<span class="field-label">Carga (kg)' +
                (last ? '<span class="last-load" title="Última carga usada">últ. ' + esc(last.load) + ' · ' + esc(shortDate(last.date)) + '</span>' : '') +
              '</span>' +
              '<input class="input" type="text" inputmode="decimal" autocomplete="off" data-field="loads" data-ex="' + esc(ex.id) +
                '" value="' + esc(ds.loads[ex.id] || '') + '" placeholder="' + (last ? esc(last.load) : '—') + '">' +
            '</label>' +
            '<label class="field">' +
              '<span class="field-label">Observação</span>' +
              '<input class="input" type="text" autocomplete="off" data-field="notes" data-ex="' + esc(ex.id) +
                '" value="' + esc(ds.notes[ex.id] || '') + '" placeholder="Ex.: subir carga">' +
            '</label>' +
          '</div>' +
        '</article>';
    }).join('');

    renderCond(day);
    updateExTimersUI(false);
    renderProgress();
    $('footerNote').textContent = DATA.footer || '';
    saveState();
  }

  function renderProgress() {
    var day = findDay(currentDayId);
    var total = 0, done = 0;
    day.exercises.forEach(function (ex) {
      var sets = setsFor(day.id, ex);
      total += sets.length;
      done += sets.filter(Boolean).length;
    });
    var pct = total ? Math.round((done / total) * 100) : 0;
    $('progressText').textContent = done + ' de ' + total + ' séries feitas';
    $('progressPct').textContent = pct + '%';
    $('progressFill').style.width = pct + '%';
  }

  function renderCond(day) {
    var box = $('condBlock');
    var c = day.conditioning;
    if (!c) {
      box.innerHTML = '';
      return;
    }
    box.innerHTML = '' +
      '<section class="cond">' +
        '<p class="cond-label">' + esc(c.label || 'Condicionamento') + '</p>' +
        '<p class="cond-title">' + esc(c.title) + '</p>' +
        (c.desc ? '<p class="cond-desc">' + esc(c.desc) + '</p>' : '') +
        '<div class="timer">' +
          '<div class="timer-phase" id="tPhase"></div>' +
          '<div class="timer-clock" id="tClock">0:00</div>' +
          '<div class="timer-sub" id="tSub"></div>' +
          '<div class="timer-station" id="tStation"></div>' +
          '<div class="timer-controls">' +
            '<button type="button" class="btn btn-cond" id="tStart">Iniciar</button>' +
            '<button type="button" class="btn btn-secondary" id="tReset">Zerar</button>' +
          '</div>' +
          '<div class="rounds">' +
            '<button type="button" class="round-btn" id="rMinus" aria-label="Diminuir round">−</button>' +
            '<span class="rounds-value" id="rValue"></span>' +
            '<button type="button" class="round-btn" id="rPlus" aria-label="Somar round">+</button>' +
          '</div>' +
        '</div>' +
      '</section>';
    renderRounds(day);
    updateCondUI(false);
  }

  function renderRounds(day) {
    var el = $('rValue');
    if (!el) return;
    var ds = dayState(day.id);
    var tm = day.conditioning && day.conditioning.timer;
    var target = tm && tm.type === 'stopwatch' && tm.rounds ? tm.rounds : null;
    el.innerHTML = 'Rounds: ' + ds.rounds + (target ? ' <small>/ ' + target + '</small>' : '');
  }

  /* =========================================================
   * Lógica dos timers de condicionamento
   * ======================================================= */

  /** Calcula o que mostrar para o timer em `e` segundos (pode ser negativo no 3-2-1). */
  function condView(tm, e) {
    var v = { phase: '', phaseClass: '', clock: '0:00', sub: '', station: '', key: null, kind: null, finished: false };
    var type = tm.type;

    if (e < 0) { // contagem inicial
      var n = Math.ceil(-e);
      v.phase = 'Prepare';
      v.clock = String(n);
      v.key = 'lead-' + n;
      v.kind = 'short';
      if (type === 'emom' && tm.stations && tm.stations.length) v.station = tm.stations[0];
      return v;
    }

    if (type === 'emom') {
      var total = tm.minutes * 60;
      if (e >= total) { v.finished = true; v.phase = 'Fim'; v.clock = '0:00'; v.sub = tm.minutes + ' minutos concluídos'; v.key = 'end'; v.kind = 'done'; return v; }
      var minute = Math.floor(e / 60) + 1;
      var left = 60 - (e % 60);
      var stations = tm.stations || [];
      v.phase = 'EMOM';
      v.phaseClass = 'is-work';
      v.clock = fmt(left);
      v.sub = 'Minuto ' + minute + ' de ' + tm.minutes;
      v.station = stations.length ? stations[(minute - 1) % stations.length] : '';
      var secLeft = Math.ceil(left);
      if (Math.floor(e) % 60 === 0) { v.key = 'min-' + minute; v.kind = 'long'; }
      else if (secLeft <= 3) { v.key = 'min-' + minute + '-' + secLeft; v.kind = 'short'; }
      return v;
    }

    if (type === 'amrap') {
      var totalA = tm.minutes * 60;
      var leftA = totalA - e;
      if (leftA <= 0) { v.finished = true; v.phase = 'Fim'; v.clock = '0:00'; v.sub = 'AMRAP concluído'; v.key = 'end'; v.kind = 'done'; return v; }
      v.phase = 'AMRAP ' + tm.minutes + "'";
      v.phaseClass = 'is-work';
      v.clock = fmt(leftA);
      v.sub = 'Máximo de rounds possível';
      var sl = Math.ceil(leftA);
      if (e < 1) { v.key = 'start'; v.kind = 'long'; }
      else if (sl <= 3) { v.key = 'a-' + sl; v.kind = 'short'; }
      return v;
    }

    if (type === 'interval') {
      var work = tm.work, restS = tm.rest, rounds = tm.rounds;
      var cycle = work + restS;
      var totalI = rounds * cycle - restS; // termina no fim do último "forte"
      if (e >= totalI) { v.finished = true; v.phase = 'Fim'; v.clock = '0:00'; v.sub = rounds + ' rounds concluídos'; v.key = 'end'; v.kind = 'done'; return v; }
      var round = Math.floor(e / cycle) + 1;
      var inCycle = e % cycle;
      var isWork = inCycle < work;
      var leftI = isWork ? work - inCycle : cycle - inCycle;
      v.phase = isWork ? (tm.workLabel || 'Forte') : (tm.restLabel || 'Leve');
      v.phaseClass = isWork ? 'is-work' : 'is-rest';
      v.clock = fmt(leftI);
      v.sub = 'Round ' + round + ' de ' + rounds;
      var phaseId = round + (isWork ? 'w' : 'r');
      var sli = Math.ceil(leftI);
      var phaseStart = isWork ? inCycle : inCycle - work;
      if (phaseStart < 1) { v.key = 'p-' + phaseId; v.kind = 'long'; }
      else if (sli <= 3) { v.key = 'p-' + phaseId + '-' + sli; v.kind = 'short'; }
      return v;
    }

    // stopwatch (progressivo)
    v.phase = 'Cronômetro';
    v.phaseClass = 'is-work';
    v.clock = fmtUp(e);
    v.sub = tm.rounds ? 'Meta: ' + tm.rounds + ' rounds' : '';
    if (e < 1) { v.key = 'start'; v.kind = 'long'; }
    return v;
  }

  function updateCondUI(withSound) {
    var day = findDay(currentDayId);
    if (!day || !day.conditioning || !$('tClock')) return;
    var tm = day.conditioning.timer;
    var t = condTimer(day.id);
    var started = t.running || t.base !== 0;
    var e = condElapsed(t);
    var v;

    if (!started) {
      // estado inicial (parado e zerado)
      v = condView(tm, 0);
      v.key = null;
      if (tm.type === 'stopwatch') v.clock = '00:00';
      if (tm.type === 'emom') { v.clock = '1:00'; }
      if (tm.type === 'interval') { v.phase = tm.workLabel || 'Forte'; }
      v.phase = v.phase + ' · pronto';
      v.phaseClass = '';
    } else {
      v = condView(tm, e);
    }

    if (withSound && v.key && v.key !== t.lastKey) {
      t.lastKey = v.key;
      if (v.kind === 'short') beepShort();
      else if (v.kind === 'long') beepLong();
      else if (v.kind === 'done') beepDone();
    }

    if (v.finished && t.running) {
      t.base = e;
      t.running = false;
      t.done = true;
    }

    var phase = $('tPhase');
    phase.textContent = v.phase;
    phase.className = 'timer-phase ' + v.phaseClass;
    $('tClock').textContent = v.clock;
    $('tSub').textContent = v.sub;
    $('tStation').textContent = v.station;
    $('tStart').textContent = t.running ? 'Pausar' : (t.done ? 'Recomeçar' : (started ? 'Continuar' : 'Iniciar'));
  }

  function startPauseCond() {
    var day = findDay(currentDayId);
    var tm = day.conditioning.timer;
    var t = condTimer(day.id);
    unlockAudio();
    requestWakeLock();
    if (t.running) {
      t.base = condElapsed(t);
      t.running = false;
    } else {
      if (t.done) resetCond(day.id);
      if (t.base === 0 && tm.type !== 'stopwatch') t.base = -LEAD_IN;
      t.startedAt = Date.now();
      t.running = true;
    }
    updateCondUI(true);
    ensureTicking();
  }

  function resetCond(dayId) {
    condTimers[dayId] = { running: false, startedAt: 0, base: 0, lastKey: null, done: false };
  }

  /* =========================================================
   * Descanso
   * ======================================================= */
  function startRest() {
    rest.running = true;
    rest.finished = false;
    rest.lastKey = null;
    rest.endAt = Date.now() + state.settings.rest * 1000;
    updateRestUI(false);
    ensureTicking();
  }

  function stopRest() {
    rest.running = false;
    rest.finished = false;
    updateRestUI(false);
  }

  function updateRestUI(withSound) {
    var bar = $('restBar');
    var label = $('restLabel');
    var time = $('restTime');
    var btn = $('restToggle');

    if (rest.running) {
      var left = (rest.endAt - Date.now()) / 1000;
      if (left <= 0) {
        rest.running = false;
        rest.finished = true;
        if (withSound) beepDone();
      } else {
        var s = Math.ceil(left);
        if (withSound && s <= 3 && rest.lastKey !== s) { rest.lastKey = s; beepShort(); }
        time.textContent = fmt(left);
        label.textContent = 'Descansando';
      }
    }

    if (!rest.running) {
      if (rest.finished) {
        time.textContent = '0:00';
        label.textContent = 'Bora!';
      } else {
        time.textContent = fmt(state.settings.rest);
        label.textContent = 'Descanso';
      }
    }

    bar.classList.toggle('is-running', rest.running);
    bar.classList.toggle('is-finished', rest.finished);
    btn.textContent = rest.running ? '■' : '▶';
    btn.setAttribute('aria-label', rest.running ? 'Parar descanso' : 'Iniciar descanso');

    Array.prototype.forEach.call(document.querySelectorAll('.rest-preset'), function (b) {
      b.classList.toggle('is-active', Number(b.getAttribute('data-rest')) === state.settings.rest);
    });
  }

  /* =========================================================
   * Timer do exercício (ex.: Remo 90 s, Escalada 5 min)
   * ======================================================= */
  var exTimers = {}; // "dia|exercicio" -> { running, endAt, lastKey, finished }

  function exTimerKey(dayId, exId) { return dayId + '|' + exId; }

  function findExercise(day, exId) {
    for (var i = 0; i < day.exercises.length; i++) if (day.exercises[i].id === exId) return day.exercises[i];
    return null;
  }

  function toggleExTimer(exId) {
    var day = findDay(currentDayId);
    var ex = findExercise(day, exId);
    if (!ex || !ex.timer) return;
    var key = exTimerKey(day.id, exId);
    var t = exTimers[key];
    unlockAudio();
    requestWakeLock();
    if (t && t.running) {
      delete exTimers[key];
    } else {
      exTimers[key] = { running: true, endAt: Date.now() + ex.timer.seconds * 1000, lastKey: null, finished: false };
      beepLong();
      ensureTicking();
    }
    updateExTimersUI(false);
  }

  function updateExTimersUI(withSound) {
    for (var key in exTimers) {
      var t = exTimers[key];
      if (!t.running) continue;
      var left = (t.endAt - Date.now()) / 1000;
      if (left <= 0) {
        t.running = false;
        t.finished = true;
        if (withSound) beepDone();
      } else {
        var s = Math.ceil(left);
        if (withSound && s <= 3 && t.lastKey !== s) { t.lastKey = s; beepShort(); }
      }
    }
    var day = findDay(currentDayId);
    Array.prototype.forEach.call(document.querySelectorAll('.ex-timer'), function (btn) {
      var exId = btn.getAttribute('data-timer');
      var ex = findExercise(day, exId);
      var t = exTimers[exTimerKey(day.id, exId)];
      var timeEl = btn.querySelector('.ex-timer-time');
      btn.classList.toggle('is-running', !!(t && t.running));
      btn.classList.toggle('is-finished', !!(t && t.finished));
      if (t && t.running) timeEl.textContent = fmt((t.endAt - Date.now()) / 1000);
      else if (t && t.finished) timeEl.textContent = 'Fim!';
      else timeEl.textContent = fmt(ex.timer.seconds);
    });
  }

  /* =========================================================
   * Loop de atualização (baseado em Date.now, resiste a pausas)
   * ======================================================= */
  var tickHandle = null;

  function anyRunning() {
    if (rest.running) return true;
    for (var x in exTimers) if (exTimers[x].running) return true;
    for (var k in condTimers) if (condTimers[k].running) return true;
    return false;
  }

  function tick() {
    updateRestUI(true);
    updateExTimersUI(true);
    // timers de outros dias continuam contando; só o do dia aberto é exibido
    for (var k in condTimers) {
      var t = condTimers[k];
      if (!t.running) continue;
      if (k === currentDayId) continue;
      var day = findDay(k);
      var v = condView(day.conditioning.timer, condElapsed(t));
      if (v.key && v.key !== t.lastKey) {
        t.lastKey = v.key;
        if (v.kind === 'short') beepShort(); else if (v.kind === 'long') beepLong(); else if (v.kind === 'done') beepDone();
      }
      if (v.finished) { t.base = condElapsed(t); t.running = false; t.done = true; }
    }
    updateCondUI(true);
    if (!anyRunning() && tickHandle) {
      clearInterval(tickHandle);
      tickHandle = null;
    }
  }

  function ensureTicking() {
    if (!tickHandle) tickHandle = setInterval(tick, 200);
  }

  /* =========================================================
   * Histórico
   * ======================================================= */
  function finishDay() {
    var day = findDay(currentDayId);
    var ds = dayState(day.id);
    var total = 0, done = 0;
    var exercises = day.exercises.map(function (ex) {
      var sets = setsFor(day.id, ex);
      var n = sets.filter(Boolean).length;
      total += sets.length;
      done += n;
      return {
        id: ex.id,
        name: ex.name,
        reps: ex.reps,
        sets: ex.sets,
        setsDone: n,
        load: (ds.loads[ex.id] || '').trim(),
        note: (ds.notes[ex.id] || '').trim()
      };
    });

    var msg = done === 0
      ? 'Nenhuma série marcada. Concluir o treino de ' + day.label + ' mesmo assim?'
      : 'Concluir o treino de ' + day.label + ' (' + done + ' de ' + total + ' séries)? Ele vai para o histórico e as séries serão zeradas.';
    if (!window.confirm(msg)) return;

    var cond = day.conditioning;
    var t = condTimers[day.id];
    var entry = {
      id: Date.now().toString(36),
      date: new Date().toISOString(),
      dayId: day.id,
      label: day.label,
      title: day.title,
      color: day.color,
      setsDone: done,
      setsTotal: total,
      exercises: exercises,
      conditioning: cond ? {
        title: cond.title,
        rounds: ds.rounds,
        seconds: t && (t.running || t.base > 0) ? Math.max(0, Math.round(condElapsed(t))) : null
      } : null
    };

    state.history.unshift(entry);
    state.history.sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });

    // zera séries e rounds; mantém cargas e observações para a próxima vez
    ds.sets = {};
    ds.rounds = 0;
    resetCond(day.id);
    stopRest();
    saveState();
    renderDay();
    toast('Treino salvo no histórico 💪');
  }

  function renderHistory() {
    var list = $('historyList');
    if (!state.history.length) {
      list.innerHTML = '<div class="empty">Nenhum treino concluído ainda.<br>Toque em “Concluir treino” ao final do dia.</div>';
      return;
    }
    list.innerHTML = state.history.map(function (h) {
      var d = new Date(h.date);
      var dateStr = isNaN(d) ? '' : d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' }) +
        ' · ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      var exs = (h.exercises || []).map(function (ex) {
        var right = (ex.setsDone || 0) + '/' + (ex.sets || 0) + (ex.load ? ' · ' + esc(ex.load) + ' kg' : '');
        return '<div class="h-ex"><div>' + esc(ex.name) + (ex.note ? '<div class="h-ex-note">' + esc(ex.note) + '</div>' : '') +
          '</div><div class="h-ex-right">' + right + '</div></div>';
      }).join('');
      var cond = '';
      if (h.conditioning) {
        cond = '<div class="h-ex"><div>' + esc(h.conditioning.title) + '</div><div class="h-ex-right">' +
          (h.conditioning.rounds ? h.conditioning.rounds + ' rounds' : '') +
          (h.conditioning.seconds ? (h.conditioning.rounds ? ' · ' : '') + fmtUp(h.conditioning.seconds) : '') +
          '</div></div>';
      }
      return '' +
        '<details class="history-item" data-color="' + esc(h.color) + '">' +
          '<summary>' +
            '<div><div class="h-date">' + esc(dateStr) + '</div>' +
            '<div class="h-title">' + esc(h.label) + ' · ' + esc(h.title) + '</div></div>' +
            '<span class="h-sets">' + (h.setsDone || 0) + '/' + (h.setsTotal || 0) + '</span>' +
          '</summary>' +
          exs + cond +
          '<button type="button" class="h-delete" data-delete="' + esc(h.id) + '">Apagar este registro</button>' +
        '</details>';
    }).join('');
  }

  /* =========================================================
   * Backup: exportar / importar
   * ======================================================= */
  function exportData() {
    var payload = { app: 'ENDUR', version: 1, exportedAt: new Date().toISOString(), data: state };
    var json = JSON.stringify(payload, null, 2);
    var stamp = new Date().toISOString().slice(0, 10);
    var filename = 'endur-backup-' + stamp + '.json';
    var isTouch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;

    // No iPhone, a planilha de compartilhamento tem "Salvar em Arquivos"
    try {
      var file = new File([json], filename, { type: 'application/json' });
      if (isTouch && navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], title: 'Backup ENDUR' }).catch(function (err) {
          if (err && err.name !== 'AbortError') downloadBlob(json, filename);
        });
        return;
      }
    } catch (e) { /* cai no download */ }
    downloadBlob(json, filename);
  }

  function downloadBlob(text, filename) {
    try {
      var blob = new Blob([text], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1000);
      toast('Backup gerado: ' + filename);
    } catch (e) {
      toast('Não foi possível exportar');
    }
  }

  function importData(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var parsed = JSON.parse(String(reader.result));
        var raw = parsed && parsed.data ? parsed.data : parsed;
        if (!raw || typeof raw !== 'object' || (!Array.isArray(raw.history) && !raw.days)) {
          throw new Error('formato');
        }
        var n = Array.isArray(raw.history) ? raw.history.length : 0;
        if (!window.confirm('Importar backup com ' + n + ' treino(s) no histórico? Isso substitui os dados atuais deste aparelho.')) return;
        state = normalizeState(raw);
        saveState();
        renderAll();
        toast('Dados importados');
      } catch (e) {
        toast('Arquivo inválido');
      }
    };
    reader.onerror = function () { toast('Não foi possível ler o arquivo'); };
    reader.readAsText(file);
  }

  /* =========================================================
   * Eventos
   * ======================================================= */
  function setView(view) {
    currentView = view;
    $('viewTreino').hidden = view !== 'treino';
    $('viewHistorico').hidden = view !== 'historico';
    Array.prototype.forEach.call(document.querySelectorAll('.view-btn'), function (b) {
      var on = b.getAttribute('data-view') === view;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', String(on));
    });
    $('dayTabs').hidden = view !== 'treino';
    if (view === 'historico') renderHistory();
    window.scrollTo(0, 0);
  }

  function bindEvents() {
    document.querySelector('.view-switch').addEventListener('click', function (e) {
      var b = e.target.closest('.view-btn');
      if (b) setView(b.getAttribute('data-view'));
    });

    $('dayTabs').addEventListener('click', function (e) {
      var b = e.target.closest('.day-tab');
      if (!b) return;
      currentDayId = b.getAttribute('data-day');
      renderTabs();
      renderDay();
      window.scrollTo(0, 0);
    });

    // séries
    $('exerciseList').addEventListener('click', function (e) {
      var tb = e.target.closest('.ex-timer');
      if (tb) { toggleExTimer(tb.getAttribute('data-timer')); return; }
      var b = e.target.closest('.set-btn');
      if (!b) return;
      var exId = b.getAttribute('data-ex');
      var idx = Number(b.getAttribute('data-set'));
      var day = findDay(currentDayId);
      var ex = day.exercises.filter(function (x) { return x.id === exId; })[0];
      var sets = setsFor(day.id, ex);
      sets[idx] = !sets[idx];
      b.classList.toggle('is-done', sets[idx]);
      b.setAttribute('aria-pressed', String(sets[idx]));
      b.closest('.exercise').classList.toggle('is-done', sets.every(Boolean));
      saveState();
      renderProgress();
      if (sets[idx]) startRest();
    });

    // carga e observação
    $('exerciseList').addEventListener('input', function (e) {
      var el = e.target;
      var field = el.getAttribute('data-field');
      if (!field) return;
      dayState(currentDayId)[field][el.getAttribute('data-ex')] = el.value;
      saveState();
    });

    // condicionamento
    $('condBlock').addEventListener('click', function (e) {
      var id = e.target.closest('button') && e.target.closest('button').id;
      var day = findDay(currentDayId);
      var ds = dayState(day.id);
      if (id === 'tStart') startPauseCond();
      else if (id === 'tReset') {
        var t = condTimer(day.id);
        if ((t.running || t.base !== 0) && !window.confirm('Zerar o timer?')) return;
        resetCond(day.id);
        updateCondUI(false);
      } else if (id === 'rPlus') {
        ds.rounds += 1; saveState(); renderRounds(day); beepShort();
      } else if (id === 'rMinus') {
        ds.rounds = Math.max(0, ds.rounds - 1); saveState(); renderRounds(day);
      }
    });

    $('btnResetDay').addEventListener('click', function () {
      var day = findDay(currentDayId);
      if (!window.confirm('Recomeçar o treino de ' + day.label + '? As séries marcadas e os rounds serão zerados (cargas e observações ficam).')) return;
      var ds = dayState(day.id);
      ds.sets = {};
      ds.rounds = 0;
      resetCond(day.id);
      stopRest();
      saveState();
      renderDay();
    });

    $('btnFinish').addEventListener('click', finishDay);

    // descanso
    document.querySelector('.rest-presets').addEventListener('click', function (e) {
      var b = e.target.closest('.rest-preset');
      if (!b) return;
      state.settings.rest = Number(b.getAttribute('data-rest'));
      saveState();
      if (rest.running) startRest(); else { rest.finished = false; updateRestUI(false); }
    });

    $('restToggle').addEventListener('click', function () {
      unlockAudio();
      if (rest.running) stopRest(); else startRest();
    });

    // histórico
    $('historyList').addEventListener('click', function (e) {
      var b = e.target.closest('[data-delete]');
      if (!b) return;
      if (!window.confirm('Apagar este registro do histórico?')) return;
      var id = b.getAttribute('data-delete');
      state.history = state.history.filter(function (h) { return h.id !== id; });
      saveState();
      renderHistory();
    });

    $('btnExport').addEventListener('click', exportData);
    $('fileImport').addEventListener('change', function (e) {
      importData(e.target.files && e.target.files[0]);
      e.target.value = '';
    });
  }

  function renderAll() {
    renderTabs();
    renderDay();
    updateRestUI(false);
    if (currentView === 'historico') renderHistory();
  }

  /* =========================================================
   * Início
   * ======================================================= */
  bindEvents();
  renderAll();

  // Service worker (só funciona em HTTPS ou localhost)
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js').catch(function (e) {
        console.warn('Service worker não registrado', e);
      });
    });
  }
})();
