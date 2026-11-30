/*
 * ENDUR — leitor de treino em texto
 * Transforma um texto colado (ex.: o PDF do treinador) em dias e exercícios.
 *
 * Exemplo aceito:
 *   Treino A - Peito e Tríceps
 *   ● Supino reto articulado - 4x8 a 10
 *   ● Sled push and pull (3x2 ida e volta) + Corrida na esteira (3x500metros)
 *   ● Air bike (90 segundos) + Rosca alternada com halter - 4x10 a 12
 */
(function () {
  'use strict';

  var DAY_IDS = ['seg', 'ter', 'qua', 'qui', 'sex', 'sab'];
  var BULLET = /^\s*(?:[●•▪◦‣∙·*–—-]|\d{1,2}[.)])\s*/;
  var HEADER = /^\s*(?:treino|dia|day)\s+([a-z0-9]{1,2})\b\s*[-–—:·.]?\s*(.*)$/i;
  var CARDIO = /corrida|esteira|trote|caminhada|remo\b|air ?bike|bike|bicicleta|escalada|el[ií]ptico|corda|ski|run|row/i;

  function slug(str) {
    return String(str).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'exercicio';
  }

  function cap(str) { str = String(str).trim(); return str.charAt(0).toUpperCase() + str.slice(1); }

  function tidyReps(r) {
    return String(r || '').trim()
      .replace(/\s+a\s+/gi, '–')
      .replace(/(\d)\s*metros?\b/gi, '$1 m')
      .replace(/(\d)\s*(?:minutos?|min)\b/gi, '$1 min')
      .replace(/(\d)\s*(?:segundos?|seg|s)\b/gi, '$1 s')
      .replace(/\s+/g, ' ');
  }

  function seconds(text) {
    var m = /(\d+(?:[.,]\d+)?)\s*(?:minutos?|min)\b/i.exec(text);
    if (m) return Math.round(parseFloat(m[1].replace(',', '.')) * 60);
    m = /(\d+)\s*(?:segundos?|seg|s)\b/i.exec(text);
    return m ? Number(m[1]) : null;
  }

  /** "Supino - 4x8 a 10" | "Sled (3x2 ida e volta)" | "Air bike (90 segundos)" */
  function parsePart(text) {
    text = text.trim();
    var m = /^(.*?)\s*(?:[-–—:]\s*|\(\s*)(\d+)\s*[x×]\s*([^)]*?)\s*\)?\s*$/i.exec(text);
    if (m && m[1]) return { name: cap(m[1]), sets: Number(m[2]), reps: tidyReps(m[3]) };
    m = /^(.*?)\s*\(\s*([^)]*)\)\s*$/.exec(text);
    if (m && m[1]) return { name: cap(m[1]), sets: null, reps: tidyReps(m[2]) };
    m = /^(.*?)\s*[-–—]\s*(.+)$/.exec(text);
    if (m && /\d/.test(m[2])) return { name: cap(m[1]), sets: null, reps: tidyReps(m[2]) };
    return { name: cap(text), sets: null, reps: '' };
  }

  function buildExercise(line) {
    var parts = line.split(/\s\+\s/).map(parsePart).filter(function (p) { return p.name; });
    if (!parts.length) return null;
    var main = parts[0], extra = null;
    if (parts.length > 1) {
      var c0 = CARDIO.test(parts[0].name), c1 = CARDIO.test(parts[1].name);
      if (c0 && !c1) { main = parts[1]; extra = parts[0]; } else { main = parts[0]; extra = parts[1]; }
    }
    var ex = {
      name: main.name,
      sets: main.sets || (extra && extra.sets) || 3,
      reps: main.reps || ''
    };
    var mainSec = seconds(main.reps);
    if (extra) {
      ex.cardio = extra.name + (extra.reps ? ' · ' + extra.reps : '');
      var exSec = seconds(extra.reps);
      if (exSec) ex.timer = { seconds: exSec, label: extra.name.split(/\s+/).slice(0, 2).join(' ') };
      else if (mainSec) ex.timer = { seconds: mainSec, label: main.name.split(/\s+/).slice(0, 2).join(' ') };
      if (parts.length > 2) ex.note = 'Também: ' + parts.slice(2).map(function (p) { return p.name; }).join(', ');
    } else if (mainSec) {
      ex.timer = { seconds: mainSec, label: main.name.split(/\s+/).slice(0, 2).join(' ') };
    }
    return ex;
  }

  /**
   * @returns {{ days: Array, warnings: string[] }}
   */
  function parse(text) {
    var lines = String(text || '').replace(/\r/g, '').split('\n').map(function (l) { return l.replace(/\s+$/, ''); });
    var hasBullets = lines.some(function (l) { return BULLET.test(l) && /[a-zà-ú]/i.test(l.replace(BULLET, '')); });
    var days = [], warnings = [];
    var cur = null, lastRaw = null;

    function pushLast() {
      if (cur && lastRaw) {
        var ex = buildExercise(lastRaw);
        if (ex) cur.exercises.push(ex);
      }
      lastRaw = null;
    }

    lines.forEach(function (line) {
      if (!line.trim()) return;
      var h = HEADER.exec(line);
      if (h && !BULLET.test(line)) {
        pushLast();
        cur = { tag: h[1].toUpperCase(), title: cap(h[2] || 'Treino ' + h[1].toUpperCase()), exercises: [] };
        days.push(cur);
        return;
      }
      var isItem = hasBullets ? BULLET.test(line) : true;
      if (isItem) {
        pushLast();
        if (!cur) { cur = { tag: String.fromCharCode(65 + days.length), title: 'Treino', exercises: [] }; days.push(cur); }
        lastRaw = line.replace(BULLET, '').trim();
      } else if (lastRaw) {
        lastRaw += ' ' + line.trim(); // linha quebrada no PDF
      }
    });
    pushLast();

    days = days.filter(function (d) { return d.exercises.length; });
    if (days.length > DAY_IDS.length) {
      warnings.push('Só cabem ' + DAY_IDS.length + ' dias; os demais foram ignorados.');
      days = days.slice(0, DAY_IDS.length);
    }
    days.forEach(function (d, i) {
      d.id = DAY_IDS[i];
      d.color = 'forca';
      var used = {};
      d.exercises.forEach(function (ex) {
        var id = slug(ex.name), n = 2;
        while (used[id]) id = slug(ex.name) + '-' + n++;
        used[id] = true;
        ex.id = id;
      });
      d.conditioning = null;
    });
    return { days: days, warnings: warnings };
  }

  window.ENDUR_PARSER = { parse: parse, slug: slug };
})();
