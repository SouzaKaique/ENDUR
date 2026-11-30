/* ENDUR — lógica da interface (JavaScript puro, sem build) */
(function () {
  'use strict';

  var APP_VERSION = '3.0';
  var DATA = window.ENDUR_DATA || { days: [] };
  var I = window.ENDUR_ICONS || {};
  var PARSER = window.ENDUR_PARSER;
  var SHARE = window.ENDUR_SHARE;
  var STORAGE_KEY = 'endur.v1';
  var REST_PRESETS = [60, 90, 120];
  var DAY_IDS = ['seg', 'ter', 'qua', 'qui', 'sex', 'sab'];
  var DAY_LABELS = ['SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'];
  var WEEKDAY_NAMES = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
  var COLORS = { forca: '#4c8dff', cond: '#ff6a2b', bracos: '#c7f24a' };
  var COLOR_NAMES = { forca: 'Azul', cond: 'Laranja', bracos: 'Verde' };
  var LOAD_STEP = 2.5;

  function icon(name, cls) {
    var svg = I[name] || '';
    return cls ? svg.replace('class="ic"', 'class="ic ' + cls + '"') : svg;
  }

  /* =========================================================
   * Armazenamento (localStorage com try/catch)
   * ======================================================= */
  function defaultState() {
    return {
      days: {},
      history: [],
      plan: null,
      profile: { name: '' },
      onboarded: false,
      settings: { rest: 90, autoRest: true, sound: true, wake: true, installDismissed: false }
    };
  }

  function sanitizePlan(plan) {
    if (!plan || !Array.isArray(plan.days)) return null;
    var days = plan.days.slice(0, DAY_IDS.length).map(function (d, i) {
      if (!d || !Array.isArray(d.exercises)) return null;
      var ex = d.exercises.filter(function (e) { return e && e.id && e.name; }).map(function (e) {
        var out = { id: String(e.id), name: String(e.name), sets: Math.max(1, Math.min(12, parseInt(e.sets, 10) || 3)), reps: String(e.reps || '') };
        if (e.cardio) out.cardio = String(e.cardio);
        if (e.note) out.note = String(e.note);
        if (e.timer && Number(e.timer.seconds) > 0) out.timer = { seconds: Math.round(Number(e.timer.seconds)), label: String(e.timer.label || 'Timer') };
        return out;
      });
      if (!ex.length) return null;
      return {
        id: DAY_IDS[i], label: DAY_LABELS[i],
        tag: d.tag ? String(d.tag).slice(0, 2).toUpperCase() : '',
        title: String(d.title || 'Treino'),
        color: COLORS[d.color] ? d.color : 'forca',
        exercises: ex,
        conditioning: d.conditioning || null
      };
    }).filter(Boolean);
    days.forEach(function (d, i) { d.id = DAY_IDS[i]; d.label = DAY_LABELS[i]; });
    return days.length ? { days: days } : null;
  }

  function normalizeState(raw) {
    var s = defaultState();
    if (!raw || typeof raw !== 'object') return s;
    if (raw.days && typeof raw.days === 'object') s.days = raw.days;
    if (Array.isArray(raw.history)) s.history = raw.history.filter(function (h) { return h && h.date && h.dayId; });
    s.history.sort(byDateDesc);
    s.plan = sanitizePlan(raw.plan);
    if (raw.profile && typeof raw.profile.name === 'string') s.profile.name = raw.profile.name.slice(0, 40);
    s.onboarded = !!raw.onboarded || !!s.profile.name;
    var st = raw.settings;
    if (st && typeof st === 'object') {
      if (REST_PRESETS.indexOf(Number(st.rest)) !== -1) s.settings.rest = Number(st.rest);
      ['autoRest', 'sound', 'wake', 'installDismissed'].forEach(function (k) {
        if (typeof st[k] === 'boolean') s.settings[k] = st[k];
      });
    }
    return s;
  }

  function byDateDesc(a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; }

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

  /** Treinos ativos: os editados no app (state.plan) ou os de data.js */
  function activeDays() { return state.plan ? state.plan.days : DATA.days; }
  var DAYS = activeDays();

  function dayState(dayId) {
    var d = state.days[dayId];
    if (!d || typeof d !== 'object') d = state.days[dayId] = {};
    if (!d.sets || typeof d.sets !== 'object') d.sets = {};
    if (!d.loads || typeof d.loads !== 'object') d.loads = {};
    if (!d.notes || typeof d.notes !== 'object') d.notes = {};
    if (typeof d.rounds !== 'number') d.rounds = 0;
    if (typeof d.startedAt !== 'number') d.startedAt = null;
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
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function fmt(sec) {
    sec = Math.max(0, Math.ceil(sec));
    var m = Math.floor(sec / 60), s = sec % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  function fmtUp(sec) {
    sec = Math.max(0, Math.floor(sec));
    var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    var mm = (m < 10 ? '0' : '') + m, ss = (s < 10 ? '0' : '') + s;
    return h ? h + ':' + mm + ':' + ss : mm + ':' + ss;
  }

  function fmtDuration(sec) {
    if (!sec) return '—';
    if (sec < 60) return '<1 min';
    var m = Math.round(sec / 60);
    if (m < 60) return m + ' min';
    return Math.floor(m / 60) + 'h' + (m % 60 ? String(m % 60).padStart(2, '0') : '');
  }

  function parseLoad(str) {
    var nums = String(str || '').replace(/,/g, '.').match(/\d+(?:\.\d+)?/g);
    if (!nums) return null;
    return Math.max.apply(null, nums.map(Number));
  }

  function fmtKg(n) {
    if (n == null) return '';
    return String(Math.round(n * 100) / 100).replace('.', ',');
  }

  function findDay(id) {
    for (var i = 0; i < DAYS.length; i++) if (DAYS[i].id === id) return DAYS[i];
    return null;
  }

  function findExercise(day, exId) {
    for (var i = 0; i < day.exercises.length; i++) if (day.exercises[i].id === exId) return day.exercises[i];
    return null;
  }

  function findExerciseAnywhere(exId) {
    for (var i = 0; i < DAYS.length; i++) { var e = findExercise(DAYS[i], exId); if (e) return e; }
    return null;
  }

  function dayName(day) { return day.tag ? 'Treino ' + day.tag : day.label; }

  function firstName() { return (state.profile.name || '').trim().split(/\s+/)[0] || ''; }

  function initials() {
    var parts = (state.profile.name || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '';
    return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
  }

  function greeting() {
    var h = new Date().getHours();
    var g = h < 5 ? 'Boa noite' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
    return g + (firstName() ? ', ' + firstName() : '');
  }

  function todayDayId() {
    var dow = new Date().getDay();
    var idx = dow === 0 ? 0 : dow - 1;
    return (DAYS[idx] || DAYS[0]).id;
  }

  function todayTrainingId() {
    var dow = new Date().getDay();
    return dow >= 1 && DAYS[dow - 1] ? DAYS[dow - 1].id : null;
  }

  function weekStart(date) {
    var d = new Date(date);
    d.setHours(0, 0, 0, 0);
    var dow = d.getDay();
    d.setDate(d.getDate() - (dow === 0 ? 6 : dow - 1));
    return d.getTime();
  }

  function doneThisWeek() {
    var ws = weekStart(new Date()), set = {};
    state.history.forEach(function (h) { if (new Date(h.date).getTime() >= ws) set[h.dayId] = true; });
    return set;
  }

  var toastTimer = null;
  function toast(msg) {
    var el = $('toast');
    el.textContent = msg;
    el.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-visible'); }, 2600);
  }

  /* =========================================================
   * Folha modal (substitui confirm/alert)
   *   actions: [{ label, value, style, icon, onClick }]
   *   onClick roda no próprio toque (necessário para o compartilhar do iOS)
   * ======================================================= */
  var sheetResolve = null;

  function sheet(opts) {
    return new Promise(function (resolve) {
      if (sheetResolve) sheetResolve(null);
      sheetResolve = resolve;
      var ic = $('sheetIcon');
      ic.hidden = !opts.icon;
      ic.innerHTML = opts.icon ? icon(opts.icon) : '';
      ic.style.setProperty('--t', opts.iconColor || 'var(--accent)');
      $('sheetTitle').textContent = opts.title || '';
      $('sheetMsg').textContent = opts.message || '';
      $('sheetMsg').hidden = !opts.message;
      $('sheetContent').innerHTML = opts.html || '';
      $('sheetContent').hidden = !opts.html;
      var actions = opts.actions || [];
      $('sheetActions').innerHTML = actions.map(function (a, i) {
        return '<button type="button" class="btn btn-block ' + (a.style || 'btn-gray') + '" data-i="' + i + '">' + (a.icon ? icon(a.icon) : '') + esc(a.label) + '</button>';
      }).join('');
      $$('#sheetActions button').forEach(function (b) {
        b.addEventListener('click', function () {
          var a = actions[Number(b.getAttribute('data-i'))];
          if (a.onClick && a.onClick() === false) return;
          closeSheet(a.value);
        });
      });
      var bd = $('sheetBackdrop'), sh = $('sheet');
      bd.hidden = false; sh.hidden = false;
      void sh.offsetWidth;
      bd.classList.add('is-open'); sh.classList.add('is-open');
      if (opts.focus) setTimeout(function () { var f = $(opts.focus); if (f) f.focus(); }, 350);
    });
  }

  function closeSheet(value) {
    var bd = $('sheetBackdrop'), sh = $('sheet');
    if (document.activeElement && sh.contains(document.activeElement)) document.activeElement.blur();
    bd.classList.remove('is-open'); sh.classList.remove('is-open');
    setTimeout(function () { if (!sh.classList.contains('is-open')) { bd.hidden = true; sh.hidden = true; } }, 320);
    var r = sheetResolve; sheetResolve = null;
    if (r) r(value);
  }

  function confirmSheet(title, message, okLabel, danger, iconName) {
    return sheet({
      title: title, message: message,
      icon: iconName || (danger ? 'trash' : null),
      iconColor: danger ? 'var(--danger)' : null,
      actions: [
        { label: okLabel, value: true, style: danger ? 'btn-danger' : 'btn-primary' },
        { label: 'Cancelar', value: false, style: 'btn-plain' }
      ]
    });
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
      var buf = audioCtx.createBuffer(1, 1, 22050);
      var src = audioCtx.createBufferSource();
      src.buffer = buf;
      src.connect(audioCtx.destination);
      src.start(0);
    } catch (e) { /* sem áudio */ }
  }

  function beep(freq, duration, volume) {
    if (!audioCtx || !state.settings.sound) return;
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
  function playKind(kind) {
    if (kind === 'short') beepShort();
    else if (kind === 'long') beepLong();
    else if (kind === 'done') beepDone();
  }

  /* =========================================================
   * Tela ligada (Screen Wake Lock API) — opcional
   * ======================================================= */
  var wakeLock = null;
  var wantWakeLock = false;

  function requestWakeLock() {
    if (!state.settings.wake) return;
    wantWakeLock = true;
    if (!('wakeLock' in navigator) || wakeLock || document.visibilityState !== 'visible') return;
    try {
      navigator.wakeLock.request('screen').then(function (lock) {
        wakeLock = lock;
        lock.addEventListener('release', function () { wakeLock = null; });
      }).catch(function () { /* ignora */ });
    } catch (e) { /* ignora */ }
  }

  function releaseWakeLock() {
    wantWakeLock = false;
    try { if (wakeLock) wakeLock.release(); } catch (e) { /* ignora */ }
    wakeLock = null;
  }

  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') {
      if (wantWakeLock) requestWakeLock();
      tick();
    }
  });

  function onInteraction() { unlockAudio(); requestWakeLock(); }
  document.addEventListener('touchend', onInteraction, { passive: true });
  document.addEventListener('click', onInteraction);

  /* =========================================================
   * Estado da interface
   * ======================================================= */
  var currentDayId = todayDayId();
  var currentView = 'treino';
  var openCards = {};
  var progressExId = null;
  var draft = null;          // cópia dos treinos sendo editada
  var draftDay = 0;          // índice do dia no editor

  var rest = { running: false, endAt: 0, total: 0, finished: false, lastKey: null };
  var exTimers = {};
  var condTimers = {};
  var LEAD_IN = 3;

  /* =========================================================
   * Histórico: consultas
   * ======================================================= */
  function lastLoadFor(exId) {
    for (var i = 0; i < state.history.length; i++) {
      var list = state.history[i].exercises || [];
      for (var j = 0; j < list.length; j++) {
        if (list[j].id === exId && list[j].load && String(list[j].load).trim()) {
          return { load: String(list[j].load).trim(), date: state.history[i].date };
        }
      }
    }
    return null;
  }

  function loadSeries(exId) {
    var pts = [];
    for (var i = state.history.length - 1; i >= 0; i--) {
      var h = state.history[i];
      (h.exercises || []).forEach(function (ex) {
        if (ex.id !== exId) return;
        var v = parseLoad(ex.load);
        if (v != null && v > 0) pts.push({ date: h.date, v: v, raw: ex.load, setsDone: ex.setsDone, sets: ex.sets });
      });
    }
    return pts;
  }

  /** Distância (m) de cardio com metragem: "Corrida na esteira · 500 m" × séries feitas */
  function cardioMeters(cardio, setsDone) {
    var m = /(\d+(?:[.,]\d+)?)\s*(km|m)\b/i.exec(cardio || '');
    if (!m) return 0;
    var v = parseFloat(m[1].replace(',', '.')) * (m[2].toLowerCase() === 'km' ? 1000 : 1);
    return v * (setsDone || 0);
  }

  function fmtDistance(m) {
    if (!m) return '';
    return m >= 1000 ? String(Math.round(m / 100) / 10).replace('.', ',') + ' km' : Math.round(m) + ' m';
  }

  function entryDistance(h) {
    return (h.exercises || []).reduce(function (sum, ex) {
      var cardio = ex.cardio;
      if (cardio == null) { var cur = findExerciseAnywhere(ex.id); cardio = cur && cur.cardio; }
      return sum + cardioMeters(cardio, ex.setsDone);
    }, 0);
  }

  /* =========================================================
   * Tela: Treino
   * ======================================================= */
  function renderTreino() {
    var day = findDay(currentDayId);
    if (!day) { currentDayId = todayDayId(); day = findDay(currentDayId); }
    document.body.setAttribute('data-color', day.color);

    var idx = DAYS.indexOf(day);
    var isToday = todayTrainingId() === day.id;
    $('greet').textContent = greeting();
    var ini = initials();
    $('avatarBtn').innerHTML = ini ? esc(ini) : icon('user');
    $('dayEyebrow').textContent = (isToday ? 'Hoje · ' : '') + (WEEKDAY_NAMES[idx] || day.label);
    $('dayTitle').textContent = dayName(day);
    $('daySub').textContent = day.title;
    $('btnFinish').innerHTML = icon('check') + 'Concluir treino';
    $('btnResetDay').innerHTML = icon('restart') + 'Recomeçar o dia';

    renderInstallHint();
    renderWeek();
    renderHero();
    renderExercises();
    renderCond(day);
    updateExTimersUI(false);
    updateTopbar();
  }

  function renderWeek() {
    var done = doneThisWeek(), todayId = todayTrainingId();
    $('week').innerHTML = DAYS.map(function (d) {
      var cls = 'wk press' + (d.id === currentDayId ? ' is-active' : '') + (d.id === todayId ? ' is-today' : '') + (done[d.id] ? ' is-done' : '');
      return '<button type="button" class="' + cls + '" data-day="' + esc(d.id) + '" data-color="' + esc(d.color) + '" aria-label="' + esc(dayName(d) + ' · ' + d.title) + '">' +
        '<span class="wk-day">' + esc(d.label) + '</span>' +
        '<span class="wk-tag">' + esc(d.tag || d.label.charAt(0)) + '</span>' +
        '<span class="wk-dot">' + (done[d.id] ? icon('check') : '') + '</span>' +
      '</button>';
    }).join('');
  }

  function dayTotals(day) {
    var total = 0, done = 0, exDone = 0;
    day.exercises.forEach(function (ex) {
      var sets = setsFor(day.id, ex), n = sets.filter(Boolean).length;
      total += sets.length; done += n;
      if (n === sets.length) exDone++;
    });
    return { total: total, done: done, exDone: exDone, pct: total ? Math.round((done / total) * 100) : 0 };
  }

  function dayMeters(day) {
    return day.exercises.reduce(function (sum, ex) { return sum + cardioMeters(ex.cardio, ex.sets); }, 0);
  }

  function renderHero() {
    var day = findDay(currentDayId);
    var ds = dayState(day.id);
    var t = dayTotals(day);
    var combos = day.exercises.filter(function (e) { return e.cardio; }).length;
    var meters = dayMeters(day);
    var C = 2 * Math.PI * 26;
    var session = ds.startedAt
      ? '<div class="session"><div class="session-info"><span class="live-dot"></span>Em andamento</div>' +
          '<span class="session-time" id="sessionTime">' + fmtUp((Date.now() - ds.startedAt) / 1000) + '</span></div>'
      : '<div class="session"><div class="session-info">' + icon('timer') + 'Cronometre sua sessão</div>' +
          '<button type="button" class="btn btn-sm btn-primary" id="btnStartSession">' + icon('play') + 'Iniciar</button></div>';

    $('hero').innerHTML =
      '<div class="hero-top">' +
        '<div class="ring"><svg viewBox="0 0 62 62"><circle class="ring-track" cx="31" cy="31" r="26" fill="none" stroke-width="6"/>' +
          '<circle class="ring-fill" id="ringFill" cx="31" cy="31" r="26" fill="none" stroke-width="6" stroke-dasharray="' + C + '" stroke-dashoffset="' + (C * (1 - t.pct / 100)) + '"/></svg>' +
          '<span class="ring-label" id="ringLabel">' + t.pct + '%</span></div>' +
        '<div class="hero-stats">' +
          '<div class="hero-main" id="heroMain">' + t.done + ' de ' + t.total + ' séries</div>' +
          '<div class="hero-chips">' +
            '<span class="chip">' + icon('dumbbell') + day.exercises.length + ' exercícios</span>' +
            (combos ? '<span class="chip chip-cond">' + icon('run') + (meters ? fmtDistance(meters) : combos + ' cardio') + '</span>' : '') +
          '</div>' +
        '</div>' +
      '</div>' + session;
  }

  function updateHeroProgress() {
    var t = dayTotals(findDay(currentDayId));
    var C = 2 * Math.PI * 26;
    if ($('ringFill')) $('ringFill').setAttribute('stroke-dashoffset', String(C * (1 - t.pct / 100)));
    if ($('ringLabel')) $('ringLabel').textContent = t.pct + '%';
    if ($('heroMain')) $('heroMain').textContent = t.done + ' de ' + t.total + ' séries';
  }

  function cardKey(dayId, exId) { return dayId + '|' + exId; }

  function isCollapsed(day, ex) {
    var key = cardKey(day.id, ex.id);
    if (key in openCards) return !openCards[key];
    return setsFor(day.id, ex).every(Boolean);
  }

  function cardHTML(day, ex, i) {
    var ds = dayState(day.id);
    var sets = setsFor(day.id, ex);
    var done = sets.every(Boolean);
    var collapsed = isCollapsed(day, ex);
    var last = lastLoadFor(ex.id);
    var tags = '';
    if (ex.cardio) tags += '<span class="tag tag-cardio">' + icon('run') + esc(ex.cardio) + '</span>';
    if (ex.timer && !ex.cardio) tags += '<span class="tag">' + icon('timer') + esc(fmt(ex.timer.seconds)) + '</span>';
    if (last) tags += '<span class="tag tag-last">' + icon('trophy') + 'Últ. ' + esc(last.load) + ' kg</span>';
    if (collapsed && done && ds.loads[ex.id]) tags += '<span class="tag">' + esc(ds.loads[ex.id]) + ' kg</span>';

    var setBtns = sets.map(function (d, s) {
      return '<button type="button" class="set' + (d ? ' is-done' : '') + '" data-set="' + s + '" aria-pressed="' + d + '" aria-label="Série ' + (s + 1) + '">' + (s + 1) + '</button>';
    }).join('');

    return '' +
      '<article class="ex' + (done ? ' is-done' : '') + (collapsed ? ' is-collapsed' : '') + '" data-ex="' + esc(ex.id) + '">' +
        '<button type="button" class="ex-head" aria-expanded="' + !collapsed + '">' +
          '<span class="ex-num">' + (done ? icon('check') : (i + 1)) + '</span>' +
          '<span class="ex-main">' +
            '<span class="ex-title-row"><span class="ex-name">' + esc(ex.name) + '</span>' +
              '<span class="ex-scheme">' + (ex.sets > 1 ? esc(ex.sets) + '×' : '') + esc(ex.reps) + '</span></span>' +
            (tags ? '<span class="ex-tags">' + tags + '</span>' : '') +
          '</span>' +
          '<span class="ex-chevron">' + icon('down') + '</span>' +
        '</button>' +
        '<div class="ex-body">' +
          (ex.note ? '<p class="ex-note-static">' + esc(ex.note) + '</p>' : '') +
          (ex.timer ? '<button type="button" class="ex-timer press" data-timer="' + esc(ex.id) + '">' +
            '<span class="ex-timer-label">' + icon('timer') + esc(ex.timer.label || 'Timer') + '</span>' +
            '<span class="ex-timer-time">' + fmt(ex.timer.seconds) + '</span></button>' : '') +
          '<div class="sets">' + setBtns + '</div>' +
          '<div class="ex-fields">' +
            '<div class="stepper">' +
              '<button type="button" data-step="-1" aria-label="Diminuir carga">−</button>' +
              '<input type="text" inputmode="decimal" autocomplete="off" data-field="loads" value="' + esc(ds.loads[ex.id] || '') + '" placeholder="' + (last ? esc(last.load) : '0') + '" aria-label="Carga em kg">' +
              '<span class="unit">kg</span>' +
              '<button type="button" data-step="1" aria-label="Aumentar carga">+</button>' +
            '</div>' +
            '<input class="note-input" type="text" autocomplete="off" data-field="notes" value="' + esc(ds.notes[ex.id] || '') + '" placeholder="Nota" aria-label="Observação">' +
          '</div>' +
        '</div>' +
      '</article>';
  }

  function renderExercises() {
    var day = findDay(currentDayId);
    $('exerciseList').innerHTML = day.exercises.map(function (ex, i) { return cardHTML(day, ex, i); }).join('');
  }

  function rerenderCard(exId) {
    var day = findDay(currentDayId);
    var ex = findExercise(day, exId);
    var el = document.querySelector('.ex[data-ex="' + exId + '"]');
    if (!ex || !el) return;
    el.outerHTML = cardHTML(day, ex, day.exercises.indexOf(ex));
    updateExTimersUI(false);
  }

  /* ---------- Bloco de condicionamento (opcional em data.js) ---------- */
  function renderCond(day) {
    var box = $('condBlock');
    var c = day.conditioning;
    if (!c || !c.timer) { box.innerHTML = ''; return; }
    box.innerHTML = '' +
      '<p class="section-label">' + esc(c.label || 'Condicionamento') + '</p>' +
      '<section class="card cond">' +
        '<p class="cond-title">' + esc(c.title) + '</p>' +
        (c.desc ? '<p class="cond-desc">' + esc(c.desc) + '</p>' : '') +
        '<div class="timer">' +
          '<div class="timer-phase" id="tPhase"></div>' +
          '<div class="timer-clock" id="tClock">0:00</div>' +
          '<div class="timer-sub" id="tSub"></div>' +
          '<div class="timer-station" id="tStation"></div>' +
          '<div class="timer-controls">' +
            '<button type="button" class="btn btn-cond" id="tStart">Iniciar</button>' +
            '<button type="button" class="btn btn-gray" id="tReset">Zerar</button>' +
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
    var tm = day.conditioning && day.conditioning.timer;
    var target = tm && tm.type === 'stopwatch' && tm.rounds ? tm.rounds : null;
    el.innerHTML = 'Rounds: ' + dayState(day.id).rounds + (target ? ' <small>/ ' + target + '</small>' : '');
  }

  function condTimer(dayId) {
    if (!condTimers[dayId]) condTimers[dayId] = { running: false, startedAt: 0, base: 0, lastKey: null, done: false };
    return condTimers[dayId];
  }

  function condElapsed(t) { return t.base + (t.running ? (Date.now() - t.startedAt) / 1000 : 0); }

  function condView(tm, e) {
    var v = { phase: '', phaseClass: '', clock: '0:00', sub: '', station: '', key: null, kind: null, finished: false };
    var type = tm.type;
    if (e < 0) {
      var n = Math.ceil(-e);
      v.phase = 'Prepare'; v.clock = String(n); v.key = 'lead-' + n; v.kind = 'short';
      if (type === 'emom' && tm.stations && tm.stations.length) v.station = tm.stations[0];
      return v;
    }
    if (type === 'emom') {
      var total = tm.minutes * 60;
      if (e >= total) { v.finished = true; v.phase = 'Fim'; v.sub = tm.minutes + ' minutos concluídos'; v.key = 'end'; v.kind = 'done'; return v; }
      var minute = Math.floor(e / 60) + 1, left = 60 - (e % 60), stations = tm.stations || [];
      v.phase = 'EMOM'; v.phaseClass = 'is-work'; v.clock = fmt(left);
      v.sub = 'Minuto ' + minute + ' de ' + tm.minutes;
      v.station = stations.length ? stations[(minute - 1) % stations.length] : '';
      var secLeft = Math.ceil(left);
      if (Math.floor(e) % 60 === 0) { v.key = 'min-' + minute; v.kind = 'long'; }
      else if (secLeft <= 3) { v.key = 'min-' + minute + '-' + secLeft; v.kind = 'short'; }
      return v;
    }
    if (type === 'amrap') {
      var leftA = tm.minutes * 60 - e;
      if (leftA <= 0) { v.finished = true; v.phase = 'Fim'; v.sub = 'AMRAP concluído'; v.key = 'end'; v.kind = 'done'; return v; }
      v.phase = 'AMRAP ' + tm.minutes + "'"; v.phaseClass = 'is-work'; v.clock = fmt(leftA); v.sub = 'Máximo de rounds possível';
      var sl = Math.ceil(leftA);
      if (e < 1) { v.key = 'start'; v.kind = 'long'; } else if (sl <= 3) { v.key = 'a-' + sl; v.kind = 'short'; }
      return v;
    }
    if (type === 'interval') {
      var cycle = tm.work + tm.rest, totalI = tm.rounds * cycle - tm.rest;
      if (e >= totalI) { v.finished = true; v.phase = 'Fim'; v.sub = tm.rounds + ' rounds concluídos'; v.key = 'end'; v.kind = 'done'; return v; }
      var round = Math.floor(e / cycle) + 1, inCycle = e % cycle, isWork = inCycle < tm.work;
      var leftI = isWork ? tm.work - inCycle : cycle - inCycle;
      v.phase = isWork ? (tm.workLabel || 'Forte') : (tm.restLabel || 'Leve');
      v.phaseClass = isWork ? 'is-work' : 'is-rest';
      v.clock = fmt(leftI); v.sub = 'Round ' + round + ' de ' + tm.rounds;
      var pid = round + (isWork ? 'w' : 'r'), sli = Math.ceil(leftI), ps = isWork ? inCycle : inCycle - tm.work;
      if (ps < 1) { v.key = 'p-' + pid; v.kind = 'long'; } else if (sli <= 3) { v.key = 'p-' + pid + '-' + sli; v.kind = 'short'; }
      return v;
    }
    v.phase = 'Cronômetro'; v.phaseClass = 'is-work'; v.clock = fmtUp(e);
    v.sub = tm.rounds ? 'Meta: ' + tm.rounds + ' rounds' : '';
    if (e < 1) { v.key = 'start'; v.kind = 'long'; }
    return v;
  }

  function updateCondUI(withSound) {
    var day = findDay(currentDayId);
    if (!day || !day.conditioning || !$('tClock')) return;
    var tm = day.conditioning.timer, t = condTimer(day.id);
    var started = t.running || t.base !== 0, e = condElapsed(t), v;
    if (!started) {
      v = condView(tm, 0); v.key = null;
      if (tm.type === 'stopwatch') v.clock = '00:00';
      if (tm.type === 'emom') v.clock = '1:00';
      if (tm.type === 'interval') v.phase = tm.workLabel || 'Forte';
      v.phase += ' · pronto'; v.phaseClass = '';
    } else v = condView(tm, e);
    if (withSound && v.key && v.key !== t.lastKey) { t.lastKey = v.key; playKind(v.kind); }
    if (v.finished && t.running) { t.base = e; t.running = false; t.done = true; }
    $('tPhase').textContent = v.phase;
    $('tPhase').className = 'timer-phase ' + v.phaseClass;
    $('tClock').textContent = v.clock;
    $('tSub').textContent = v.sub;
    $('tStation').textContent = v.station;
    $('tStart').textContent = t.running ? 'Pausar' : (t.done ? 'Recomeçar' : (started ? 'Continuar' : 'Iniciar'));
  }

  function startPauseCond() {
    var day = findDay(currentDayId), tm = day.conditioning.timer, t = condTimer(day.id);
    if (t.running) { t.base = condElapsed(t); t.running = false; }
    else {
      if (t.done) resetCond(day.id);
      t = condTimer(day.id);
      if (t.base === 0 && tm.type !== 'stopwatch') t.base = -LEAD_IN;
      t.startedAt = Date.now(); t.running = true;
    }
    updateCondUI(true);
    ensureTicking();
  }

  function resetCond(dayId) { condTimers[dayId] = { running: false, startedAt: 0, base: 0, lastKey: null, done: false }; }

  /* ---------- Timer do exercício ---------- */
  function toggleExTimer(exId) {
    var day = findDay(currentDayId), ex = findExercise(day, exId);
    if (!ex || !ex.timer) return;
    var key = cardKey(day.id, exId), t = exTimers[key];
    if (t && t.running) delete exTimers[key];
    else {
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
      if (left <= 0) { t.running = false; t.finished = true; if (withSound) beepDone(); }
      else {
        var s = Math.ceil(left);
        if (withSound && s <= 3 && t.lastKey !== s) { t.lastKey = s; beepShort(); }
      }
    }
    var day = findDay(currentDayId);
    if (!day) return;
    $$('.ex-timer').forEach(function (btn) {
      var exId = btn.getAttribute('data-timer'), ex = findExercise(day, exId);
      if (!ex) return;
      var t = exTimers[cardKey(day.id, exId)];
      var timeEl = btn.querySelector('.ex-timer-time');
      btn.classList.toggle('is-running', !!(t && t.running));
      btn.classList.toggle('is-finished', !!(t && t.finished));
      timeEl.textContent = t && t.running ? fmt((t.endAt - Date.now()) / 1000) : t && t.finished ? 'Fim!' : fmt(ex.timer.seconds);
    });
  }

  /* ---------- Descanso (dock) ---------- */
  function startRest() {
    rest.running = true; rest.finished = false; rest.lastKey = null;
    rest.total = state.settings.rest;
    rest.endAt = Date.now() + rest.total * 1000;
    updateRestUI(false);
    ensureTicking();
  }

  function stopRest() { rest.running = false; rest.finished = false; updateRestUI(false); }

  function updateRestUI(withSound) {
    var dock = $('dock'), label = $('restLabel'), time = $('restTime'), btn = $('restToggle'), bar = $('dockProgress');
    var frac = 0;
    if (rest.running) {
      var left = (rest.endAt - Date.now()) / 1000;
      if (left <= 0) {
        rest.running = false; rest.finished = true;
        if (withSound) beepDone();
      } else {
        var s = Math.ceil(left);
        if (withSound && s <= 3 && rest.lastKey !== s) { rest.lastKey = s; beepShort(); }
        time.textContent = fmt(left);
        label.textContent = 'Descansando';
        frac = left / rest.total;
      }
    }
    if (!rest.running) {
      time.textContent = rest.finished ? '0:00' : fmt(state.settings.rest);
      label.textContent = rest.finished ? 'Bora!' : 'Descanso';
    }
    bar.style.width = (frac * 100) + '%';
    dock.classList.toggle('is-running', rest.running);
    dock.classList.toggle('is-finished', rest.finished);
    btn.innerHTML = rest.running ? icon('stop') : icon('play');
    btn.setAttribute('aria-label', rest.running ? 'Parar descanso' : 'Iniciar descanso');
    $$('.dock-preset, #setRest button').forEach(function (b) {
      b.classList.toggle('is-active', Number(b.getAttribute('data-rest')) === state.settings.rest);
    });
  }

  /* ---------- Sessão ---------- */
  function startSession(dayId) {
    var ds = dayState(dayId);
    if (ds.startedAt) return;
    ds.startedAt = Date.now();
    saveState();
    requestWakeLock();
    if (dayId === currentDayId && currentView === 'treino') renderHero();
    ensureTicking();
  }

  /* =========================================================
   * Loop de atualização
   * ======================================================= */
  var tickHandle = null;

  function anyRunning() {
    if (rest.running) return true;
    for (var a in exTimers) if (exTimers[a].running) return true;
    for (var b in condTimers) if (condTimers[b].running) return true;
    for (var c in state.days) if (state.days[c] && state.days[c].startedAt) return true;
    return false;
  }

  function tick() {
    updateRestUI(true);
    updateExTimersUI(true);
    for (var k in condTimers) {
      var t = condTimers[k], d = findDay(k);
      if (!t.running || k === currentDayId || !d || !d.conditioning) continue;
      var v = condView(d.conditioning.timer, condElapsed(t));
      if (v.key && v.key !== t.lastKey) { t.lastKey = v.key; playKind(v.kind); }
      if (v.finished) { t.base = condElapsed(t); t.running = false; t.done = true; }
    }
    updateCondUI(true);
    var ds = state.days[currentDayId];
    if (ds && ds.startedAt && $('sessionTime')) $('sessionTime').textContent = fmtUp((Date.now() - ds.startedAt) / 1000);
    if (!anyRunning() && tickHandle) { clearInterval(tickHandle); tickHandle = null; }
  }

  function ensureTicking() { if (!tickHandle) tickHandle = setInterval(tick, 250); }

  /* =========================================================
   * Concluir / recomeçar
   * ======================================================= */
  function statTile(iconName, value, label, color) {
    return '<div class="stat"><span class="stat-icon" style="--t:' + (color || 'var(--accent)') + '">' + icon(iconName) + '</span>' +
      '<div class="stat-value">' + value + '</div><div class="stat-label">' + esc(label) + '</div></div>';
  }

  function finishDay() {
    var day = findDay(currentDayId);
    var ds = dayState(day.id);
    var t = dayTotals(day);
    var seconds = ds.startedAt ? Math.round((Date.now() - ds.startedAt) / 1000) : null;

    var html = '<div class="summary">' +
      statTile('timer', seconds ? fmtDuration(seconds) : '—', 'Duração') +
      statTile('check', t.done + '<small>/' + t.total + '</small>', 'Séries', 'var(--ok)') +
      statTile('dumbbell', t.exDone + '<small>/' + day.exercises.length + '</small>', 'Exercícios', 'var(--cond)') +
      '</div>';

    sheet({
      icon: 'flame', iconColor: 'var(--cond)',
      title: 'Concluir ' + dayName(day) + '?',
      message: t.done === 0 ? 'Nenhuma série marcada. Salvar mesmo assim?' : 'O treino vai para o histórico e as séries são zeradas. Cargas e notas ficam.',
      html: html,
      actions: [
        { label: 'Salvar treino', value: true, style: 'btn-primary', icon: 'check' },
        { label: 'Cancelar', value: false, style: 'btn-plain' }
      ]
    }).then(function (ok) {
      if (!ok) return;
      var ct = condTimers[day.id];
      var entry = {
        id: Date.now().toString(36),
        date: new Date().toISOString(),
        dayId: day.id,
        label: day.label,
        tag: day.tag || null,
        title: day.title,
        color: day.color,
        setsDone: t.done,
        setsTotal: t.total,
        seconds: seconds,
        exercises: day.exercises.map(function (ex) {
          var e = {
            id: ex.id, name: ex.name, reps: ex.reps, sets: ex.sets,
            setsDone: setsFor(day.id, ex).filter(Boolean).length,
            load: (ds.loads[ex.id] || '').trim(),
            note: (ds.notes[ex.id] || '').trim()
          };
          if (ex.cardio) e.cardio = ex.cardio;
          return e;
        }),
        conditioning: day.conditioning ? {
          title: day.conditioning.title,
          rounds: ds.rounds,
          seconds: ct && (ct.running || ct.base > 0) ? Math.max(0, Math.round(condElapsed(ct))) : null
        } : null
      };
      state.history.unshift(entry);
      state.history.sort(byDateDesc);
      clearDay(day.id);
      saveState();
      renderTreino();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      openShareSheet(entry, true);
    });
  }

  function clearDay(dayId) {
    var ds = dayState(dayId);
    ds.sets = {}; ds.rounds = 0; ds.startedAt = null;
    resetCond(dayId);
    Object.keys(exTimers).forEach(function (k) { if (k.indexOf(dayId + '|') === 0) delete exTimers[k]; });
    Object.keys(openCards).forEach(function (k) { if (k.indexOf(dayId + '|') === 0) delete openCards[k]; });
    stopRest();
  }

  /* =========================================================
   * Compartilhar (card estilo Strava)
   * ======================================================= */
  function shareData(h) {
    var d = new Date(h.date);
    var meters = entryDistance(h);
    var lifts = (h.exercises || []).filter(function (e) { return parseLoad(e.load); })
      .sort(function (a, b) { return parseLoad(b.load) - parseLoad(a.load); })
      .map(function (e) { return { name: e.name, value: e.load + ' kg' }; });
    var exDone = (h.exercises || []).filter(function (e) { return e.sets && e.setsDone >= e.sets; }).length;
    return {
      athlete: state.profile.name || '',
      dayName: h.tag ? 'Treino ' + h.tag : h.label,
      title: h.title,
      color: h.color,
      date: d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }),
      duration: h.seconds ? fmtDuration(h.seconds) : '',
      sets: (h.setsDone || 0) + '/' + (h.setsTotal || 0),
      exercises: exDone + '/' + (h.exercises || []).length,
      distance: fmtDistance(meters),
      lifts: lifts
    };
  }

  function openShareSheet(h, justFinished) {
    if (!SHARE) return;
    var data = shareData(h);
    SHARE.makeCard(data).then(function (blob) {
      if (!blob) { toast('Não foi possível gerar a imagem'); return; }
      var url = URL.createObjectURL(blob);
      var filename = 'endur-' + (h.tag || h.label || 'treino').toLowerCase() + '-' + h.date.slice(0, 10) + '.png';
      var file = null;
      try { file = new File([blob], filename, { type: 'image/png' }); } catch (e) { /* sem File */ }
      var canShareFile = !!(file && navigator.canShare && navigator.canShare({ files: [file] }));
      sheet({
        icon: justFinished ? 'trophy' : 'share', iconColor: 'var(--cond)',
        title: justFinished ? 'Treino concluído!' : 'Compartilhar treino',
        message: justFinished ? 'Mandou bem' + (firstName() ? ', ' + firstName() : '') + '. Compartilhe seu treino:' : '',
        html: '<img class="share-preview" src="' + url + '" alt="Resumo do treino">',
        actions: [
          {
            label: canShareFile ? 'Compartilhar' : 'Baixar imagem', value: true, style: 'btn-cond', icon: canShareFile ? 'share' : 'download',
            onClick: function () {
              if (canShareFile) {
                navigator.share({ files: [file], title: 'ENDUR · ' + data.dayName, text: data.dayName + ' · ' + data.title + ' 💪 #ENDUR' })
                  .catch(function (err) { if (err && err.name !== 'AbortError') downloadURL(url, filename); });
              } else downloadURL(url, filename);
            }
          },
          { label: justFinished ? 'Agora não' : 'Fechar', value: false, style: 'btn-plain' }
        ]
      }).then(function () { setTimeout(function () { URL.revokeObjectURL(url); }, 60000); });
    });
  }

  function downloadURL(url, filename) {
    var a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
  }

  /* =========================================================
   * Tela: Histórico
   * ======================================================= */
  function streakWeeks() {
    var weeks = {};
    state.history.forEach(function (h) { weeks[weekStart(h.date)] = true; });
    var w = weekStart(new Date()), count = 0;
    if (!weeks[w]) w = weekStart(w - 3 * 86400000);
    while (weeks[w]) { count++; w = weekStart(w - 3 * 86400000); }
    return count;
  }

  function renderHistory() {
    var done = Object.keys(doneThisWeek()).length;
    var totalMeters = state.history.reduce(function (s, h) { return s + entryDistance(h); }, 0);
    $('histStats').innerHTML =
      '<div class="card">' + statTile('calendar', done + '<small>/' + DAYS.length + '</small>', 'Nesta semana', 'var(--forca)') + '</div>' +
      '<div class="card">' + statTile('flame', streakWeeks() + '<small> sem</small>', 'Sequência', 'var(--cond)') + '</div>' +
      '<div class="card">' + (totalMeters
        ? statTile('route', fmtDistance(totalMeters).replace(/ (km|m)$/, '<small> $1</small>'), 'Corridos', 'var(--bracos)')
        : statTile('trophy', String(state.history.length), 'Treinos', 'var(--bracos)')) + '</div>';

    var list = $('historyList');
    if (!state.history.length) {
      list.innerHTML = '<p class="section-label">Treinos</p><div class="card empty">' + icon('calendar', 'empty-icon') +
        '<strong>Nenhum treino ainda</strong>Ao terminar, toque em “Concluir treino” para salvar aqui.</div>';
      return;
    }

    var html = '', lastMonth = '';
    state.history.forEach(function (h) {
      var d = new Date(h.date);
      var month = d.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
      if (month !== lastMonth) {
        if (lastMonth) html += '</div>';
        html += '<p class="section-label">' + esc(month) + '</p><div class="h-group">';
        lastMonth = month;
      }
      var name = h.tag ? 'Treino ' + h.tag + ' · ' + h.title : (h.label + ' · ' + h.title);
      var when = d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short' }) + ' · ' +
        d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      var meters = entryDistance(h);
      var rows = (h.exercises || []).map(function (ex) {
        return '<div class="h-row"><div>' + esc(ex.name) + (ex.note ? '<div class="h-row-note">' + esc(ex.note) + '</div>' : '') + '</div>' +
          '<div class="h-row-right">' + (ex.setsDone || 0) + '/' + (ex.sets || 0) + (ex.load ? ' · ' + esc(ex.load) + ' kg' : '') + '</div></div>';
      }).join('');
      if (h.conditioning) {
        rows += '<div class="h-row"><div>' + esc(h.conditioning.title) + '</div><div class="h-row-right">' +
          (h.conditioning.rounds ? h.conditioning.rounds + ' rounds' : '') +
          (h.conditioning.seconds ? (h.conditioning.rounds ? ' · ' : '') + fmtUp(h.conditioning.seconds) : '') + '</div></div>';
      }
      html += '<details class="card h-item"><summary>' +
        '<span class="h-badge" data-color="' + esc(h.color) + '">' + esc(h.tag || (h.label || '?').charAt(0)) + '</span>' +
        '<span class="h-info"><span class="h-title">' + esc(name) + '</span>' +
          '<span class="h-meta">' + esc(when) + '</span>' +
          '<span class="h-chips">' +
            (h.seconds ? '<span>' + icon('timer') + fmtDuration(h.seconds) + '</span>' : '') +
            '<span>' + icon('check') + (h.setsDone || 0) + '/' + (h.setsTotal || 0) + '</span>' +
            (meters ? '<span>' + icon('run') + fmtDistance(meters) + '</span>' : '') +
          '</span></span>' +
        '<span class="ex-chevron">' + icon('down') + '</span>' +
        '</summary><div class="h-details">' + rows +
        '<div class="h-actions">' +
          '<button type="button" class="btn btn-sm btn-tinted-cond" data-share="' + esc(h.id) + '">' + icon('share') + 'Compartilhar</button>' +
          '<button type="button" class="btn btn-sm btn-danger" data-delete="' + esc(h.id) + '">' + icon('trash') + 'Apagar</button>' +
        '</div></div></details>';
    });
    list.innerHTML = html + '</div>';
  }

  /* =========================================================
   * Tela: Progresso
   * ======================================================= */
  function renderProgressView() {
    var sel = $('progressSelect');
    if (!progressExId || !findExerciseAnywhere(progressExId)) {
      progressExId = null;
      outer: for (var i = 0; i < DAYS.length; i++) {
        for (var j = 0; j < DAYS[i].exercises.length; j++) {
          if (loadSeries(DAYS[i].exercises[j].id).length) { progressExId = DAYS[i].exercises[j].id; break outer; }
        }
      }
      if (!progressExId) progressExId = findDay(currentDayId).exercises[0].id;
    }
    sel.innerHTML = DAYS.map(function (d) {
      return '<optgroup label="' + esc(dayName(d) + ' · ' + d.title) + '">' + d.exercises.map(function (ex) {
        return '<option value="' + esc(ex.id) + '"' + (ex.id === progressExId ? ' selected' : '') + '>' + esc(ex.name) + '</option>';
      }).join('') + '</optgroup>';
    }).join('');
    renderProgressContent();
  }

  function renderProgressContent() {
    var box = $('progressContent');
    var day = null;
    DAYS.forEach(function (d) { if (findExercise(d, progressExId)) day = d; });
    var color = COLORS[(day && day.color) || 'forca'];
    var pts = loadSeries(progressExId);

    if (!pts.length) {
      box.innerHTML = '<div class="card empty" style="margin-top:10px">' + icon('chart', 'empty-icon') +
        '<strong>Sem registros de carga</strong>Preencha a carga deste exercício e conclua o treino para ver a evolução aqui.</div>';
      return;
    }

    var last = pts[pts.length - 1], first = pts[0];
    var best = Math.max.apply(null, pts.map(function (p) { return p.v; }));
    var delta = last.v - first.v;
    var deltaHtml = pts.length > 1
      ? '<span class="delta ' + (delta > 0 ? 'up' : delta < 0 ? 'down' : '') + '">' + (delta > 0 ? '+' : '') + fmtKg(delta) + ' kg</span>'
      : '';

    box.innerHTML =
      '<div class="card chart-card">' +
        '<div class="chart-head"><div><div class="chart-value">' + fmtKg(last.v) + '<small>kg</small></div>' +
          '<div class="chart-caption">Última carga · ' + new Date(last.date).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }) + '</div></div>' + deltaHtml + '</div>' +
        chartSVG(pts, color) +
      '</div>' +
      '<div class="mini-stats">' +
        '<div class="card">' + statTile('trophy', fmtKg(best) + '<small> kg</small>', 'Recorde', 'var(--bracos)') + '</div>' +
        '<div class="card">' + statTile('sparkle', fmtKg(first.v) + '<small> kg</small>', 'Primeira', 'var(--forca)') + '</div>' +
        '<div class="card">' + statTile('layers', String(pts.length), 'Sessões', 'var(--cond)') + '</div>' +
      '</div>' +
      '<p class="section-label">Registros</p>' +
      '<div class="card list">' + pts.slice().reverse().slice(0, 8).map(function (p) {
        return '<div class="list-row"><span>' + new Date(p.date).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short' }) + '</span>' +
          '<span class="r">' + esc(p.raw) + ' kg · ' + (p.setsDone || 0) + '/' + (p.sets || 0) + (p.v === best ? ' 🏆' : '') + '</span></div>';
      }).join('') + '</div>';
  }

  function chartSVG(pts, color) {
    var W = 320, H = 150, L = 30, R = 8, T = 10, B = 22;
    var vals = pts.map(function (p) { return p.v; });
    var min = Math.min.apply(null, vals), max = Math.max.apply(null, vals);
    if (min === max) { min -= 5; max += 5; }
    var pad = (max - min) * 0.15; min = Math.max(0, min - pad); max += pad;
    var n = pts.length;
    function x(i) { return n === 1 ? L + (W - L - R) / 2 : L + (i / (n - 1)) * (W - L - R); }
    function y(v) { return T + (1 - (v - min) / (max - min)) * (H - T - B); }
    var line = pts.map(function (p, i) { return (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(p.v).toFixed(1); }).join(' ');
    var area = line + ' L' + x(n - 1).toFixed(1) + ' ' + (H - B) + ' L' + x(0).toFixed(1) + ' ' + (H - B) + ' Z';
    var grid = [0, 0.5, 1].map(function (f) {
      var v = min + (max - min) * f, yy = y(v);
      return '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + yy + '" y2="' + yy + '" stroke="rgba(255,255,255,0.06)"/>' +
        '<text x="' + (L - 6) + '" y="' + (yy + 3) + '" text-anchor="end">' + Math.round(v) + '</text>';
    }).join('');
    var dots = pts.map(function (p, i) {
      var isLast = i === n - 1;
      return '<circle cx="' + x(i) + '" cy="' + y(p.v) + '" r="' + (isLast ? 4.5 : 3) + '" fill="' + (isLast ? color : '#16181d') + '" stroke="' + color + '" stroke-width="2"/>';
    }).join('');
    function dlabel(p) { return new Date(p.date).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }); }
    var xl = '<text x="' + x(0) + '" y="' + (H - 6) + '" text-anchor="' + (n === 1 ? 'middle' : 'start') + '">' + dlabel(pts[0]) + '</text>' +
      (n > 1 ? '<text x="' + x(n - 1) + '" y="' + (H - 6) + '" text-anchor="end">' + dlabel(pts[n - 1]) + '</text>' : '');
    return '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Gráfico de evolução de carga">' +
      '<defs><linearGradient id="cg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + color + '" stop-opacity="0.35"/><stop offset="1" stop-color="' + color + '" stop-opacity="0"/></linearGradient></defs>' +
      grid + (n > 1 ? '<path d="' + area + '" fill="url(#cg)"/><path d="' + line + '" fill="none" stroke="' + color + '" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>' : '') +
      dots + xl + '</svg>';
  }

  /* =========================================================
   * Tela: Ajustes
   * ======================================================= */
  function tile(iconName, color) { return '<span class="tile" style="--t:' + color + '">' + icon(iconName) + '</span>'; }

  function rowBtn(id, iconName, color, title, desc, extraCls) {
    return '<button type="button" class="setting setting-link ' + (extraCls || '') + '" id="' + id + '">' + tile(iconName, color) +
      '<span class="setting-text"><span class="setting-title">' + esc(title) + '</span>' + (desc ? '<span class="setting-desc">' + esc(desc) + '</span>' : '') + '</span>' +
      '<span class="setting-chev">' + icon('back') + '</span></button>';
  }

  function rowSwitch(id, iconName, color, title, desc, checked) {
    return '<label class="setting">' + tile(iconName, color) +
      '<span class="setting-text"><span class="setting-title">' + esc(title) + '</span>' + (desc ? '<span class="setting-desc">' + esc(desc) + '</span>' : '') + '</span>' +
      '<span class="switch"><input type="checkbox" id="' + id + '"' + (checked ? ' checked' : '') + '><span></span></span></label>';
  }

  function renderSettings() {
    var st = state.settings;
    var planInfo = state.plan ? 'Personalizado · ' + DAYS.length + ' dias' : 'Padrão · ' + DAYS.length + ' dias';
    $('settingsContent').innerHTML =
      '<div class="card profile">' +
        '<span class="avatar avatar-lg">' + (initials() ? esc(initials()) : icon('user')) + '</span>' +
        '<div class="profile-text"><label class="setting-desc" for="setName">Seu nome</label>' +
        '<input class="profile-input" id="setName" type="text" autocomplete="name" maxlength="40" placeholder="Como quer ser chamado?" value="' + esc(state.profile.name) + '"></div>' +
      '</div>' +

      '<p class="section-label">Plano de treino</p>' +
      '<div class="card settings">' +
        rowBtn('btnEditPlan', 'edit', '#4c8dff', 'Editar treinos', planInfo) +
        rowBtn('btnPastePlan', 'doc', '#ff6a2b', 'Importar treino por texto', 'Cole o treino que você recebeu') +
        (state.plan ? rowBtn('btnResetPlan', 'restart', '#8b909a', 'Restaurar treino padrão', '') : '') +
      '</div>' +

      '<p class="section-label">Treino</p>' +
      '<div class="card settings">' +
        '<div class="setting">' + tile('rest', '#34d07b') +
          '<span class="setting-text"><span class="setting-title">Descanso padrão</span></span>' +
          '<div class="segmented" id="setRest">' +
            '<button type="button" data-rest="60">60s</button><button type="button" data-rest="90">90s</button><button type="button" data-rest="120">2min</button>' +
          '</div></div>' +
        rowSwitch('setAutoRest', 'timer', '#34d07b', 'Descanso automático', 'Inicia ao marcar uma série', st.autoRest) +
        rowSwitch('setSound', 'sound', '#ff4d5e', 'Sons', 'Bipes nos timers (tire o iPhone do silencioso)', st.sound) +
        rowSwitch('setWake', 'sun', '#f5b400', 'Manter tela ligada', 'Durante o treino, se o aparelho suportar', st.wake) +
      '</div>' +

      '<p class="section-label">Dados</p>' +
      '<div class="card settings">' +
        rowBtn('btnExport', 'download', '#4c8dff', 'Exportar backup', 'Salve o .json no app Arquivos') +
        '<label class="setting setting-link file-btn">' + tile('upload', '#8e6bff') +
          '<span class="setting-text"><span class="setting-title">Importar backup</span><span class="setting-desc">Restaura um .json exportado</span></span>' +
          '<span class="setting-chev">' + icon('back') + '</span>' +
          '<input type="file" id="fileImport" accept="application/json,.json"></label>' +
        rowBtn('btnWipe', 'trash', '#ff4d5e', 'Apagar todos os dados', '', 'danger') +
      '</div>' +
      '<p class="footnote">Os dados ficam só neste aparelho. Faça backup de vez em quando.</p>' +

      '<div class="about"><img src="./icons/icon-192.png?v=4" alt="">' +
        '<strong>ENDUR</strong>Versão ' + APP_VERSION + ' · Híbrido Hyrox + hipertrofia</div>';
    updateRestUI(false);
  }

  /* =========================================================
   * Editor de treinos
   * ======================================================= */
  function openEditor(fromDays, message) {
    draft = JSON.parse(JSON.stringify(fromDays || DAYS));
    draftDay = 0;
    setView('editor');
    if (message) toast(message);
  }

  function renderEditor() {
    if (!draft) return;
    if (draftDay >= draft.length) draftDay = draft.length - 1;
    var d = draft[draftDay];
    $('edBack').innerHTML = icon('back') + 'Cancelar';

    var chips = draft.map(function (x, i) {
      return '<button type="button" class="wk press' + (i === draftDay ? ' is-active' : '') + '" data-ed-day="' + i + '" data-color="' + esc(x.color) + '">' +
        '<span class="wk-day">' + DAY_LABELS[i] + '</span><span class="wk-tag">' + esc(x.tag || '·') + '</span><span class="wk-dot"></span></button>';
    }).join('') + (draft.length < DAY_IDS.length
      ? '<button type="button" class="wk wk-add press" id="edAddDay" aria-label="Adicionar dia"><span class="wk-day">' + DAY_LABELS[draft.length] + '</span>' + icon('plus') + '<span class="wk-dot"></span></button>'
      : '');

    var swatches = Object.keys(COLORS).map(function (c) {
      return '<button type="button" class="swatch' + (d.color === c ? ' is-active' : '') + '" data-color-pick="' + c + '" style="--c:' + COLORS[c] + '" aria-label="' + COLOR_NAMES[c] + '"></button>';
    }).join('');

    var exs = d.exercises.map(function (ex, i) {
      return '<div class="card ed-ex" data-i="' + i + '">' +
        '<div class="ed-ex-head"><span class="ex-num">' + (i + 1) + '</span>' +
          '<input class="ed-input ed-name" data-k="name" value="' + esc(ex.name) + '" placeholder="Nome do exercício">' +
        '</div>' +
        '<div class="ed-grid">' +
          '<label><span>Séries</span><input class="ed-input" data-k="sets" type="number" inputmode="numeric" min="1" max="12" value="' + esc(ex.sets) + '"></label>' +
          '<label><span>Reps</span><input class="ed-input" data-k="reps" value="' + esc(ex.reps) + '" placeholder="8–10"></label>' +
          '<label class="ed-wide"><span>Cardio combinado (opcional)</span><input class="ed-input" data-k="cardio" value="' + esc(ex.cardio || '') + '" placeholder="Corrida na esteira · 500 m"></label>' +
          '<label><span>Timer (s)</span><input class="ed-input" data-k="timerSeconds" type="number" inputmode="numeric" min="0" value="' + esc(ex.timer ? ex.timer.seconds : '') + '" placeholder="—"></label>' +
          '<label><span>Nome do timer</span><input class="ed-input" data-k="timerLabel" value="' + esc(ex.timer ? ex.timer.label : '') + '" placeholder="Remo"></label>' +
        '</div>' +
        '<div class="ed-actions">' +
          '<button type="button" class="icon-btn" data-ed="up" aria-label="Subir"' + (i === 0 ? ' disabled' : '') + '>' + icon('up') + '</button>' +
          '<button type="button" class="icon-btn" data-ed="down" aria-label="Descer"' + (i === d.exercises.length - 1 ? ' disabled' : '') + '>' + icon('down') + '</button>' +
          '<button type="button" class="icon-btn danger" data-ed="del" aria-label="Remover">' + icon('trash') + '</button>' +
        '</div>' +
      '</div>';
    }).join('');

    $('editorContent').innerHTML =
      '<nav class="week">' + chips + '</nav>' +
      '<div class="card ed-day">' +
        '<div class="ed-grid">' +
          '<label><span>Letra</span><input class="ed-input" data-day-k="tag" maxlength="2" value="' + esc(d.tag || '') + '" placeholder="A"></label>' +
          '<label class="ed-wide2"><span>Nome do treino</span><input class="ed-input" data-day-k="title" value="' + esc(d.title) + '" placeholder="Peito e tríceps"></label>' +
        '</div>' +
        '<div class="ed-colors"><span>Cor</span>' + swatches + '</div>' +
      '</div>' +
      '<p class="section-label">Exercícios de ' + DAY_LABELS[draftDay] + '</p>' +
      '<div class="ed-list">' + exs + '</div>' +
      '<button type="button" class="btn btn-tinted btn-block ed-add" id="edAddEx">' + icon('plus') + 'Adicionar exercício</button>' +
      (draft.length > 1 ? '<button type="button" class="btn btn-plain btn-block ed-remove" id="edDelDay">' + icon('trash') + 'Remover ' + DAY_LABELS[draftDay] + '</button>' : '');
    document.body.setAttribute('data-color', d.color);
  }

  function saveEditor() {
    var problems = [];
    draft.forEach(function (d, i) {
      d.exercises = d.exercises.filter(function (e) { return String(e.name || '').trim(); });
      if (!d.exercises.length) problems.push(DAY_LABELS[i]);
    });
    if (problems.length) { toast('Adicione exercícios em: ' + problems.join(', ')); renderEditor(); return; }
    draft.forEach(function (d) {
      var used = {};
      d.exercises.forEach(function (e) {
        e.name = String(e.name).trim();
        if (!e.id || used[e.id]) {
          var base = PARSER ? PARSER.slug(e.name) : 'ex-' + Date.now().toString(36), id = base, n = 2;
          while (used[id]) id = base + '-' + n++;
          e.id = id;
        }
        used[e.id] = true;
      });
    });
    state.plan = sanitizePlan({ days: draft });
    DAYS = activeDays();
    draft = null;
    if (!findDay(currentDayId)) currentDayId = todayDayId();
    saveState();
    setView('treino');
    toast('Treinos salvos');
  }

  function blankExercise() { return { id: '', name: '', sets: 3, reps: '10–12' }; }

  function pastePlan() {
    sheet({
      icon: 'doc', iconColor: 'var(--cond)',
      title: 'Importar treino por texto',
      message: 'Cole o treino como recebeu (ex.: do PDF ou do WhatsApp). Cada “Treino A - …” vira um dia.',
      html: '<textarea class="paste-area" id="pasteText" placeholder="Treino A - Peito e Tríceps&#10;● Supino reto - 4x8 a 10&#10;● Sled push (3x2 ida e volta) + Corrida na esteira (3x500metros)"></textarea>',
      focus: 'pasteText',
      actions: [
        { label: 'Ler treino', value: true, style: 'btn-primary', icon: 'sparkle' },
        { label: 'Cancelar', value: false, style: 'btn-plain' }
      ]
    }).then(function (ok) {
      var text = ($('pasteText') || {}).value || '';
      if (!ok || !text.trim()) return;
      var res = PARSER.parse(text);
      if (!res.days.length) { toast('Não encontrei exercícios nesse texto'); return; }
      var nEx = res.days.reduce(function (s, d) { return s + d.exercises.length; }, 0);
      openEditor(res.days, res.days.length + ' dias e ' + nEx + ' exercícios lidos. Revise e salve.');
    });
  }

  /* =========================================================
   * Backup: exportar / importar / apagar
   * ======================================================= */
  function exportData() {
    var json = JSON.stringify({ app: 'ENDUR', version: 1, exportedAt: new Date().toISOString(), data: state }, null, 2);
    var filename = 'endur-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    var isTouch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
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
      var url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      downloadURL(url, filename);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      toast('Backup gerado');
    } catch (e) { toast('Não foi possível exportar'); }
  }

  function importData(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      var raw;
      try {
        var parsed = JSON.parse(String(reader.result));
        raw = parsed && parsed.data ? parsed.data : parsed;
        if (!raw || typeof raw !== 'object' || (!Array.isArray(raw.history) && !raw.days)) throw new Error('formato');
      } catch (e) { toast('Arquivo inválido'); return; }
      var n = Array.isArray(raw.history) ? raw.history.length : 0;
      confirmSheet('Importar backup?', 'Contém ' + n + ' treino(s). Isso substitui os dados atuais deste aparelho.', 'Importar', false, 'upload').then(function (ok) {
        if (!ok) return;
        state = normalizeState(raw);
        DAYS = activeDays();
        saveState();
        renderAll();
        toast('Dados importados');
      });
    };
    reader.onerror = function () { toast('Não foi possível ler o arquivo'); };
    reader.readAsText(file);
  }

  /* =========================================================
   * Boas-vindas e aviso de instalação
   * ======================================================= */
  function isStandalone() {
    return window.navigator.standalone === true || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
  }
  function isIOS() {
    return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }

  function renderInstallHint() {
    var box = $('installHint');
    if (!isIOS() || isStandalone() || state.settings.installDismissed) { box.innerHTML = ''; return; }
    box.innerHTML = '<div class="install"><img src="./icons/apple-touch-icon.png?v=4" alt="">' +
      '<div><strong>Instale o ENDUR</strong>Toque em ' + icon('share', 'inline') + ' Compartilhar e em “Adicionar à Tela de Início” para abrir em tela cheia e offline.</div>' +
      '<button type="button" class="install-close" id="installClose" aria-label="Fechar">' + icon('close') + '</button></div>';
  }

  function onboarding() {
    if (state.onboarded) return;
    sheet({
      icon: 'sparkle', iconColor: 'var(--cond)',
      title: 'Bem-vindo ao ENDUR',
      message: 'Seu treino híbrido em um só lugar. Como quer ser chamado?',
      html: '<input class="profile-input boxed" id="onbName" type="text" autocomplete="name" maxlength="40" placeholder="Seu nome">',
      focus: 'onbName',
      actions: [{ label: 'Começar', value: true, style: 'btn-primary' }]
    }).then(function () {
      var name = (($('onbName') || {}).value || '').trim();
      state.profile.name = name;
      state.onboarded = true;
      saveState();
      renderTreino();
      if (name) toast('Bora treinar, ' + firstName() + '!');
    });
  }

  /* =========================================================
   * Navegação
   * ======================================================= */
  var VIEWS = ['treino', 'historico', 'progresso', 'ajustes', 'editor'];
  var VIEW_TITLES = { treino: 'Treino', historico: 'Histórico', progresso: 'Progresso', ajustes: 'Ajustes', editor: 'Editar treinos' };

  function setView(view) {
    currentView = view;
    VIEWS.forEach(function (v) { $('view-' + v).hidden = v !== view; });
    var tabView = view === 'editor' ? 'ajustes' : view;
    $$('.tab').forEach(function (b) { b.classList.toggle('is-active', b.getAttribute('data-view') === tabView); });
    var showDock = view === 'treino';
    $('dock').hidden = !showDock;
    document.body.classList.toggle('no-dock', !showDock);
    if (view !== 'editor') document.body.setAttribute('data-color', (findDay(currentDayId) || DAYS[0]).color);
    if (view === 'treino') renderTreino();
    if (view === 'historico') renderHistory();
    if (view === 'progresso') renderProgressView();
    if (view === 'ajustes') renderSettings();
    if (view === 'editor') renderEditor();
    window.scrollTo(0, 0);
    updateTopbar();
  }

  function updateTopbar() {
    var title = currentView === 'treino' ? dayName(findDay(currentDayId) || DAYS[0]) : VIEW_TITLES[currentView];
    $('topbarTitle').textContent = title;
    $('topbar').classList.toggle('is-solid', window.scrollY > 36);
  }

  /* =========================================================
   * Eventos
   * ======================================================= */
  function bindEvents() {
    window.addEventListener('scroll', updateTopbar, { passive: true });

    $$('[data-icon]').forEach(function (el) { el.outerHTML = icon(el.getAttribute('data-icon')); });

    $('tabbar').addEventListener('click', function (e) {
      var b = e.target.closest('.tab');
      if (!b) return;
      if (currentView === 'editor') draft = null;
      setView(b.getAttribute('data-view'));
    });

    $('avatarBtn').addEventListener('click', function () { setView('ajustes'); });

    $('week').addEventListener('click', function (e) {
      var b = e.target.closest('.wk');
      if (!b) return;
      currentDayId = b.getAttribute('data-day');
      renderTreino();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    $('installHint').addEventListener('click', function (e) {
      if (!e.target.closest('#installClose')) return;
      state.settings.installDismissed = true;
      saveState();
      renderInstallHint();
    });

    $('hero').addEventListener('click', function (e) {
      if (e.target.closest('#btnStartSession')) startSession(currentDayId);
    });

    $('exerciseList').addEventListener('click', function (e) {
      var card = e.target.closest('.ex');
      if (!card) return;
      var exId = card.getAttribute('data-ex');
      var day = findDay(currentDayId);
      var ex = findExercise(day, exId);
      var ds = dayState(day.id);
      var key = cardKey(day.id, exId);

      if (e.target.closest('.ex-head')) { openCards[key] = isCollapsed(day, ex); rerenderCard(exId); return; }
      if (e.target.closest('.ex-timer')) { toggleExTimer(exId); return; }

      var step = e.target.closest('[data-step]');
      if (step) {
        var cur = parseLoad(ds.loads[exId]);
        if (cur == null) { var last = lastLoadFor(exId); cur = last ? parseLoad(last.load) || 0 : 0; }
        ds.loads[exId] = fmtKg(Math.max(0, cur + Number(step.getAttribute('data-step')) * LOAD_STEP));
        card.querySelector('input[data-field="loads"]').value = ds.loads[exId];
        saveState();
        return;
      }

      var setBtn = e.target.closest('.set');
      if (setBtn) {
        var idx = Number(setBtn.getAttribute('data-set'));
        var sets = setsFor(day.id, ex);
        sets[idx] = !sets[idx];
        setBtn.classList.toggle('is-done', sets[idx]);
        setBtn.setAttribute('aria-pressed', String(sets[idx]));
        saveState();
        updateHeroProgress();
        if (sets[idx]) {
          startSession(day.id);
          if (state.settings.autoRest) startRest();
        }
        var allDone = sets.every(Boolean);
        if (allDone !== card.classList.contains('is-done')) {
          delete openCards[key];
          if (allDone) setTimeout(function () { rerenderCard(exId); }, 350); else rerenderCard(exId);
        }
      }
    });

    $('exerciseList').addEventListener('input', function (e) {
      var el = e.target, field = el.getAttribute('data-field');
      if (!field) return;
      dayState(currentDayId)[field][el.closest('.ex').getAttribute('data-ex')] = el.value;
      saveState();
    });

    $('condBlock').addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      var day = findDay(currentDayId), ds = dayState(day.id);
      if (b.id === 'tStart') startPauseCond();
      else if (b.id === 'tReset') {
        var t = condTimer(day.id);
        if (!(t.running || t.base !== 0)) return;
        confirmSheet('Zerar o timer?', '', 'Zerar', true, 'restart').then(function (ok) { if (ok) { resetCond(day.id); updateCondUI(false); } });
      } else if (b.id === 'rPlus') { ds.rounds += 1; saveState(); renderRounds(day); beepShort(); }
      else if (b.id === 'rMinus') { ds.rounds = Math.max(0, ds.rounds - 1); saveState(); renderRounds(day); }
    });

    $('btnFinish').addEventListener('click', finishDay);

    $('btnResetDay').addEventListener('click', function () {
      var day = findDay(currentDayId);
      confirmSheet('Recomeçar ' + dayName(day) + '?', 'Séries, rounds e o cronômetro da sessão são zerados. Cargas e notas ficam.', 'Recomeçar', true, 'restart').then(function (ok) {
        if (!ok) return;
        clearDay(day.id);
        saveState();
        renderTreino();
      });
    });

    // descanso (dock e ajustes)
    function pickRest(e) {
      var b = e.target.closest('[data-rest]');
      if (!b) return;
      state.settings.rest = Number(b.getAttribute('data-rest'));
      saveState();
      if (rest.running) startRest(); else { rest.finished = false; updateRestUI(false); }
    }
    document.querySelector('.dock-presets').addEventListener('click', pickRest);
    $('restToggle').addEventListener('click', function () { if (rest.running) stopRest(); else startRest(); });

    // ajustes (conteúdo é re-renderizado, então usa delegação)
    var settings = $('settingsContent');
    settings.addEventListener('click', function (e) {
      if (e.target.closest('#setRest')) { pickRest(e); return; }
      var b = e.target.closest('button');
      if (!b) return;
      if (b.id === 'btnEditPlan') openEditor();
      else if (b.id === 'btnPastePlan') pastePlan();
      else if (b.id === 'btnResetPlan') {
        confirmSheet('Restaurar treino padrão?', 'Seus treinos editados serão trocados pelos do arquivo data.js. O histórico continua.', 'Restaurar', true, 'restart').then(function (ok) {
          if (!ok) return;
          state.plan = null; DAYS = activeDays();
          if (!findDay(currentDayId)) currentDayId = todayDayId();
          saveState(); renderSettings(); toast('Treino padrão restaurado');
        });
      }
      else if (b.id === 'btnExport') exportData();
      else if (b.id === 'btnWipe') {
        confirmSheet('Apagar todos os dados?', 'Histórico, cargas, treinos editados e ajustes deste aparelho serão apagados. Isso não pode ser desfeito.', 'Apagar tudo', true).then(function (ok) {
          if (!ok) return;
          state = defaultState();
          state.onboarded = true;
          DAYS = activeDays();
          Object.keys(condTimers).forEach(resetCond);
          exTimers = {}; openCards = {}; progressExId = null;
          stopRest();
          saveState();
          renderAll();
          toast('Dados apagados');
        });
      }
    });
    settings.addEventListener('change', function (e) {
      var id = e.target.id;
      if (id === 'setAutoRest') state.settings.autoRest = e.target.checked;
      else if (id === 'setSound') { state.settings.sound = e.target.checked; if (e.target.checked) beepShort(); }
      else if (id === 'setWake') { state.settings.wake = e.target.checked; if (e.target.checked) requestWakeLock(); else releaseWakeLock(); }
      else if (id === 'fileImport') { importData(e.target.files && e.target.files[0]); e.target.value = ''; return; }
      else return;
      saveState();
    });
    settings.addEventListener('input', function (e) {
      if (e.target.id !== 'setName') return;
      state.profile.name = e.target.value.slice(0, 40);
      saveState();
      var av = settings.querySelector('.avatar-lg');
      if (av) av.innerHTML = initials() ? esc(initials()) : icon('user');
    });

    // editor
    $('edBack').addEventListener('click', function () { draft = null; setView('ajustes'); });
    $('edSave').addEventListener('click', saveEditor);
    var ed = $('editorContent');
    ed.addEventListener('click', function (e) {
      var t = e.target;
      var dayBtn = t.closest('[data-ed-day]');
      if (dayBtn) { draftDay = Number(dayBtn.getAttribute('data-ed-day')); renderEditor(); return; }
      if (t.closest('#edAddDay')) {
        draft.push({ id: DAY_IDS[draft.length], label: DAY_LABELS[draft.length], tag: String.fromCharCode(65 + draft.length), title: 'Novo treino', color: 'forca', exercises: [blankExercise()], conditioning: null });
        draftDay = draft.length - 1; renderEditor(); return;
      }
      var sw = t.closest('[data-color-pick]');
      if (sw) { draft[draftDay].color = sw.getAttribute('data-color-pick'); renderEditor(); return; }
      if (t.closest('#edAddEx')) {
        draft[draftDay].exercises.push(blankExercise()); renderEditor();
        var names = $$('.ed-name'); if (names.length) names[names.length - 1].focus();
        return;
      }
      if (t.closest('#edDelDay')) {
        confirmSheet('Remover ' + DAY_LABELS[draftDay] + '?', 'O dia e seus exercícios saem do plano (só vale depois de salvar).', 'Remover', true).then(function (ok) {
          if (!ok) return;
          draft.splice(draftDay, 1); draftDay = Math.max(0, draftDay - 1); renderEditor();
        });
        return;
      }
      var act = t.closest('[data-ed]');
      if (act) {
        var i = Number(act.closest('.ed-ex').getAttribute('data-i')), list = draft[draftDay].exercises, a = act.getAttribute('data-ed');
        if (a === 'up' && i > 0) list.splice(i - 1, 0, list.splice(i, 1)[0]);
        else if (a === 'down' && i < list.length - 1) list.splice(i + 1, 0, list.splice(i, 1)[0]);
        else if (a === 'del') list.splice(i, 1);
        renderEditor();
      }
    });
    ed.addEventListener('input', function (e) {
      var t = e.target, d = draft[draftDay];
      var dk = t.getAttribute('data-day-k');
      if (dk) { d[dk] = dk === 'tag' ? t.value.toUpperCase().slice(0, 2) : t.value; return; }
      var k = t.getAttribute('data-k');
      if (!k) return;
      var ex = d.exercises[Number(t.closest('.ed-ex').getAttribute('data-i'))];
      if (k === 'sets') ex.sets = Math.max(1, Math.min(12, parseInt(t.value, 10) || 1));
      else if (k === 'timerSeconds' || k === 'timerLabel') {
        var secs = k === 'timerSeconds' ? parseInt(t.value, 10) : (ex.timer ? ex.timer.seconds : 0);
        if (k === 'timerLabel') ex._timerLabel = t.value;
        var label = k === 'timerLabel' ? t.value : (ex.timer ? ex.timer.label : (ex._timerLabel || ''));
        if (secs > 0) ex.timer = { seconds: secs, label: label || 'Timer' }; else delete ex.timer;
      } else if (k === 'cardio') { if (t.value.trim()) ex.cardio = t.value; else delete ex.cardio; }
      else ex[k] = t.value;
    });

    // histórico
    $('historyList').addEventListener('click', function (e) {
      var sb = e.target.closest('[data-share]');
      if (sb) {
        var entry = state.history.filter(function (h) { return h.id === sb.getAttribute('data-share'); })[0];
        if (entry) openShareSheet(entry, false);
        return;
      }
      var b = e.target.closest('[data-delete]');
      if (!b) return;
      confirmSheet('Apagar registro?', 'Este treino sai do histórico.', 'Apagar', true).then(function (ok) {
        if (!ok) return;
        var id = b.getAttribute('data-delete');
        state.history = state.history.filter(function (h) { return h.id !== id; });
        saveState();
        renderHistory();
      });
    });

    $('progressSelect').addEventListener('change', function (e) { progressExId = e.target.value; renderProgressContent(); });

    $('sheetBackdrop').addEventListener('click', function () { closeSheet(null); });
  }

  function renderAll() {
    setView(currentView === 'editor' ? 'ajustes' : currentView);
    updateRestUI(false);
  }

  /* =========================================================
   * Início
   * ======================================================= */
  bindEvents();
  renderAll();
  if (anyRunning()) ensureTicking();
  setTimeout(onboarding, 400);

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js').catch(function (e) { console.warn('Service worker não registrado', e); });
    });
  }
})();
