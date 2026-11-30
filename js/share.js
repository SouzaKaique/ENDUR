/*
 * ENDUR — card de treino para compartilhar (estilo Strava)
 * Desenha uma imagem 1080x1350 (formato de post do Instagram) com o resumo do treino.
 */
(function () {
  'use strict';

  var COLORS = { forca: '#4c8dff', cond: '#ff6a2b', bracos: '#c7f24a' };
  var FONT = '-apple-system, "SF Pro Display", system-ui, "Segoe UI", Roboto, sans-serif';

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function fitText(ctx, text, maxW) {
    if (ctx.measureText(text).width <= maxW) return text;
    while (text.length > 1 && ctx.measureText(text + '…').width > maxW) text = text.slice(0, -1);
    return text + '…';
  }

  function loadImage(src) {
    return new Promise(function (resolve) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { resolve(null); };
      img.src = src;
    });
  }

  /**
   * @param {object} c  resumo pronto: { athlete, dayName, title, color, date, duration, sets, exercises, distance, lifts: [{name, value}] }
   * @returns {Promise<Blob>}
   */
  function makeCard(c) {
    var W = 1080, H = 1350, P = 84;
    var canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    var ctx = canvas.getContext('2d');
    var accent = COLORS[c.color] || COLORS.forca;

    return loadImage('./icons/icon-192.png?v=4').then(function (logo) {
      // fundo
      var bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#15171c');
      bg.addColorStop(1, '#0a0b0e');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // brilhos de cor
      var g1 = ctx.createRadialGradient(W * 0.95, 60, 0, W * 0.95, 60, 720);
      g1.addColorStop(0, 'rgba(255,106,43,0.55)');
      g1.addColorStop(1, 'rgba(255,106,43,0)');
      ctx.fillStyle = g1; ctx.fillRect(0, 0, W, H);
      var g2 = ctx.createRadialGradient(0, H * 0.55, 0, 0, H * 0.55, 620);
      g2.addColorStop(0, hexA(accent, 0.22));
      g2.addColorStop(1, hexA(accent, 0));
      ctx.fillStyle = g2; ctx.fillRect(0, 0, W, H);

      // cabeçalho: logo + marca + data
      var y = P;
      if (logo) {
        ctx.save(); roundRect(ctx, P, y, 84, 84, 20); ctx.clip();
        ctx.drawImage(logo, P, y, 84, 84); ctx.restore();
      }
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 46px ' + FONT;
      ctx.textBaseline = 'middle';
      ctx.fillText('ENDUR', P + 108, y + 30);
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.font = '600 28px ' + FONT;
      ctx.fillText(c.date, P + 108, y + 66);

      // atleta
      y += 190;
      ctx.textBaseline = 'alphabetic';
      if (c.athlete) {
        ctx.fillStyle = accent;
        ctx.font = '800 34px ' + FONT;
        ctx.fillText(c.athlete.toUpperCase(), P, y);
        y += 26;
      }

      // título
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 132px ' + FONT;
      y += 112;
      ctx.fillText(fitText(ctx, c.dayName, W - 2 * P), P, y);
      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      ctx.font = '700 44px ' + FONT;
      y += 64;
      ctx.fillText(fitText(ctx, c.title, W - 2 * P), P, y);

      // estatísticas (2x2)
      var stats = [
        { label: 'Duração', value: c.duration || '—' },
        { label: 'Séries', value: c.sets },
        c.distance ? { label: 'Corrida', value: c.distance } : { label: 'Exercícios', value: c.exercises },
        c.distance ? { label: 'Exercícios', value: c.exercises } : { label: 'Treino', value: 'Concluído' }
      ];
      y += 60;
      var cw = (W - 2 * P - 24) / 2, ch = 170;
      stats.forEach(function (s, i) {
        var x = P + (i % 2) * (cw + 24), yy = y + Math.floor(i / 2) * (ch + 24);
        roundRect(ctx, x, yy, cw, ch, 32);
        ctx.fillStyle = 'rgba(255,255,255,0.06)'; ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.08)'; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.font = '700 28px ' + FONT;
        ctx.fillText(s.label.toUpperCase(), x + 34, yy + 54);
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 68px ' + FONT;
        ctx.fillText(fitText(ctx, String(s.value), cw - 68), x + 34, yy + 132);
      });
      y += 2 * ch + 24 + 70;

      // destaques de carga
      var lifts = (c.lifts || []).slice(0, 4);
      if (lifts.length) {
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.font = '700 28px ' + FONT;
        ctx.fillText('DESTAQUES', P, y);
        y += 22;
        lifts.forEach(function (l) {
          y += 62;
          ctx.fillStyle = accent;
          ctx.beginPath(); ctx.arc(P + 9, y - 12, 9, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.font = '700 38px ' + FONT;
          var valueW;
          ctx.font = '800 38px ' + FONT;
          valueW = ctx.measureText(l.value).width;
          ctx.textAlign = 'right';
          ctx.fillText(l.value, W - P, y);
          ctx.textAlign = 'left';
          ctx.fillStyle = 'rgba(255,255,255,0.88)';
          ctx.font = '600 38px ' + FONT;
          ctx.fillText(fitText(ctx, l.name, W - 2 * P - valueW - 70), P + 36, y);
        });
      }

      // rodapé
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.font = '600 26px ' + FONT;
      ctx.fillText('Híbrido Hyrox + hipertrofia', P, H - P + 10);
      ctx.textAlign = 'right';
      ctx.fillStyle = accent;
      ctx.font = '900 26px ' + FONT;
      ctx.fillText('#ENDUR', W - P, H - P + 10);
      ctx.textAlign = 'left';

      return new Promise(function (resolve) { canvas.toBlob(resolve, 'image/png'); });
    });
  }

  function hexA(hex, a) {
    var n = parseInt(hex.slice(1), 16);
    return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  window.ENDUR_SHARE = { makeCard: makeCard };
})();
