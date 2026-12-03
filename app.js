/* ClaimWindow — page wiring. All maths lives in calc.js; this file only reads
 * inputs, paints results and handles files (calendar, CSV, local storage).
 */

/* ------------------------------------------------------------------ *
 * Affiliate links — one place to change them.
 * Replace each url with your approved affiliate link when the program
 * accepts you, then set `isAffiliate: true` so the disclosure says a
 * commission may be paid. Nothing else on the site needs editing.
 *
 * Every card is a commercial recommendation, so it is marked
 * rel="sponsored noopener noreferrer" whether or not a program has approved
 * the account yet; the HTML carries the same href so a crawler sees the link.
 * ------------------------------------------------------------------ */
var AFFILIATE_LINKS = {
  jungleScout: {
    url: 'https://www.junglescout.com/?utm_source=claimwindow&utm_medium=referral',
    label: 'Jungle Scout',
    isAffiliate: false
  },
  helium10: {
    url: 'https://www.helium10.com/pricing/?utm_source=claimwindow&utm_medium=referral',
    label: 'Helium 10',
    isAffiliate: false
  },
  disclosure: 'Some links on this site are affiliate links. Where a partner program pays a commission we may earn one, at no extra cost to you. It never changes what the calculator says: managed reimbursement services take 15% to 25% of what Amazon pays, and filing the claim yourself keeps all of it.'
};

(function () {
  'use strict';
  var C = window.CW.calc;
  var DATA = window.CW;

  /* ---------- small helpers ---------- */

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function setText(sel, text) { var n = $(sel); if (n) n.textContent = text; }
  function show(sel, on) { var n = $(sel); if (n) n.hidden = !on; }

  function group(abs, dec) {
    var fixed = abs.toFixed(dec);
    var parts = fixed.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return parts.join('.');
  }
  function money(n, dec) {
    if (n === null || n === undefined || isNaN(n)) return '\u2014';
    dec = dec === undefined ? 2 : dec;
    return (n < 0 ? '\u2212$' : '$') + group(Math.abs(n), dec);
  }
  function pct(n, dec) {
    if (n === null || n === undefined || isNaN(n)) return '\u2014';
    dec = dec === undefined ? 1 : dec;
    return n.toFixed(dec) + '%';
  }
  function bigMoney(sel, n) {
    var node = $(sel); if (!node) return;
    node.innerHTML = '<span class="cur">' + (n < 0 ? '\u2212$' : '$') + '</span>' + group(Math.abs(n), 2);
  }
  function todayValue() {
    var d = new Date();
    var m = d.getMonth() + 1, day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  }
  function num(sel) { var n = $(sel); return n ? Number(n.value) : NaN; }
  function val(sel) { var n = $(sel); return n ? n.value : ''; }

  function download(name, text, type) {
    var blob = new Blob([text], { type: type || 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 500);
  }

  /* ---------- affiliate wiring ---------- */

  function wireAffiliates() {
    $$('[data-affiliate]').forEach(function (a) {
      var key = a.getAttribute('data-affiliate');
      var link = AFFILIATE_LINKS[key];
      if (!link) return;
      a.href = link.url;
      a.rel = 'sponsored noopener noreferrer';
      a.target = '_blank';
    });
    $$('[data-disclosure]').forEach(function (n) { n.textContent = AFFILIATE_LINKS.disclosure; });
  }

  /* ---------- fee calculator (index) ---------- */

  function initFees() {
    var form = $('#fee-form');
    if (!form) return;

    var f = {
      tier: '#f-tier', weight: '#f-weight', unit: '#f-weightunit', price: '#f-price',
      date: '#f-date', market: '#f-marketplace', manual: '#f-manual',
      referral: '#f-referral', cost: '#f-cost', other: '#f-other', units: '#f-units',
      dimL: '#f-dims-l', dimW: '#f-dims-w', dimH: '#f-dims-h'
    };

    var dateInput = $(f.date);
    if (dateInput && !dateInput.value) dateInput.value = todayValue();

    function syncTierUI() {
      var tier = val(f.tier);
      show('#manual-field', tier === 'manual');
      show('#dims-field', tier === 'largeStandard');
      show('#weight-field', tier !== 'manual');
    }

    function syncMarketUI() {
      var market = val(f.market);
      var hint = $('#market-hint');
      if (market !== 'US') {
        if (val(f.tier) !== 'manual') $(f.tier).value = 'manual';
        if (hint) hint.hidden = false;
      } else if (hint) {
        hint.hidden = true;
      }
      syncTierUI();
    }

    function read() {
      var unit = val(f.unit) || 'oz';
      var w = num(f.weight);
      var weightOz = unit === 'lb' ? w * 16 : w;
      var tier = val(f.tier);
      return {
        tier: tier,
        weightOz: weightOz,
        price: num(f.price),
        shipDate: val(f.date),
        marketplace: val(f.market) || 'US',
        manualPrintedFee: tier === 'manual' ? (val(f.manual) === '' ? null : num(f.manual)) : null,
        referralPct: val(f.referral) === '' ? 15 : num(f.referral),
        unitCost: val(f.cost) === '' ? 0 : num(f.cost),
        otherPerUnit: val(f.other) === '' ? 0 : num(f.other),
        unitsPerMonth: val(f.units) === '' ? 0 : num(f.units),
        dims: {
          l: num(f.dimL) || 0, w: num(f.dimW) || 0, h: num(f.dimH) || 0
        }
      };
    }

    function paint() {
      var r = C.computeFees(read());
      var badge = $('#fee-badge');

      if (!r.ok) {
        setText('#fee-errors', r.errors.join(' '));
        show('#fee-errors', true);
        setText('#fee-true', '—');
        setText('#fee-inline-true', '—');
        setText('#fee-inline-payout', '—');
        setText('#fee-sub', 'Check the inputs to see a result.');
        return;
      }
      show('#fee-errors', false);

      var context = [];
      if (r.tierLabel) context.push(r.tierLabel.replace(/\s*\(.*$/, ''));
      if (r.billableOz) {
        var oz = r.billableOz;
        context.push(oz >= 16 ? (C.round2(oz / 16) + ' lb billable') : (C.round2(oz) + ' oz'));
      }
      var band = DATA.fees2026.priceBands.filter(function (b) { return b.id === r.band; })[0];
      if (band) context.push(band.label);
      setText('#fee-context', context.join(' \u00b7 '));

      if (badge) {
        badge.className = 'badge ' + (r.peak ? 'warn' : 'ok');
        badge.textContent = r.peak ? 'Holiday peak card + surcharge' : 'Standard card + surcharge';
      }

      bigMoney('#fee-true', r.trueFee);
      setText('#fee-sub', 'The printed card says ' + money(r.printedFee) + ' for this unit.');

      setText('#fee-card', money(r.printedFee));
      setText('#fee-sur', '+' + money(r.surcharge));
      setText('#fee-inline-true', money(r.trueFee));
      setText('#fee-inline-payout', money(r.payout));
      setText('#fee-referral', money(r.referral));
      setText('#fee-refpct', '(' + (r.referralMin ? 'minimum' : pct(r.referralPct, 1).replace('.0', '')) + ')');
      setText('#fee-total', money(r.totalFees));
      setText('#fee-payout', money(r.payout));

      var profitRow = $('#fee-profit-row');
      if (profitRow) {
        profitRow.hidden = !r.hasCost;
        if (r.hasCost) {
          setText('#fee-profit', money(r.profit) + '  (' + pct(r.margin) + ' margin)');
        }
      }

      var peakRow = $('#fee-peak-row');
      qset(peakRow, r.peakUplift ? '+ ' + money(r.peakUplift) : '—');
      if (peakRow) peakRow.hidden = !(r.peak && r.peakUplift);

      var impact = $('#fee-impact');
      if (impact) {
        impact.className = 'impact';
        if (r.unitsPerMonth > 0) {
          impact.innerHTML = 'At <strong>' + group(r.unitsPerMonth, 0) + ' units a month</strong>, the fuel surcharge alone is <strong>' +
            money(r.annualSurcharge, 0) + ' a year</strong> that never appears on the rate card' +
            (r.peak ? ', and the peak card adds another <strong>' + money(r.annualPeakCost, 0) + '</strong> through January 14.' : '.');
        } else {
          impact.innerHTML = 'Add your monthly volume in the options below to see what the surcharge costs you over a year.';
          impact.className = 'impact amber';
        }
      }

      var warns = $('#fee-warnings');
      if (warns) {
        warns.innerHTML = '';
        (r.warnings || []).forEach(function (w) {
          var p = document.createElement('p');
          p.className = 'note-inline';
          p.textContent = w;
          warns.appendChild(p);
        });
        if (r.dimApplied) {
          var p2 = document.createElement('p');
          p2.className = 'note-inline';
          p2.textContent = 'Billed on dimensional weight (' + C.round2(r.dimOz) + ' oz), not the ' + C.round2(Number(val(f.weight)) * (val(f.unit) === 'lb' ? 16 : 1)) + ' oz you weighed.';
          warns.appendChild(p2);
        }
        if (r.referralMin) {
          var p3 = document.createElement('p');
          p3.className = 'note-inline';
          p3.textContent = 'Amazon applies a minimum referral fee of $0.30, so the percentage alone would have been lower.';
          warns.appendChild(p3);
        }
      }
    }

    function qset(node, text) { if (node) node.querySelector('.v').textContent = text; }

    function readSample() {
      $(f.tier).value = 'largeStandard';
      $(f.market).value = 'US';
      $(f.unit).value = 'oz';
      $(f.weight).value = '12';
      $(f.price).value = '24.99';
      $(f.date).value = todayValue();
      $(f.referral).value = '15';
      $(f.cost).value = '7.50';
      $(f.other).value = '0';
      $(f.units).value = '500';
      $(f.dimL).value = ''; $(f.dimW).value = ''; $(f.dimH).value = '';
      var adv = $('#adv');
      if (adv) adv.open = true;
      syncMarketUI();
      paint();
    }

    $$('input, select', form).forEach(function (el) {
      el.addEventListener('input', paint);
      el.addEventListener('change', function () {
        if (el === $(f.tier) || el === $(f.market)) { syncMarketUI(); }
        paint();
      });
    });

    var sample = $('#btn-sample');
    if (sample) sample.addEventListener('click', readSample);

    var reset = $('#btn-reset');
    if (reset) reset.addEventListener('click', function () {
      form.reset();
      $(f.date).value = todayValue();
      $(f.market).value = 'US';
      $(f.units).value = '500';
      syncMarketUI();
      paint();
    });

    form.addEventListener('submit', function (e) { e.preventDefault(); paint(); });

    // Quantity chips (500 / 1,000 / 5,000 units a month)
    $$('[data-units]').forEach(function (chip) {
      chip.addEventListener('click', function () {
        $(f.units).value = chip.getAttribute('data-units');
        paint();
      });
    });

    syncMarketUI();
    paint();
  }

  /* ---------- claim deadline ---------- */

  function initDeadline() {
    var form = $('#dl-form');
    if (!form) return;
    var caseSel = $('#dl-case');
    var dateInput = $('#dl-date');
    var variantSel = $('#dl-variant');
    var icsBtn = $('#dl-ics');
    var last = null;

    if (dateInput && !dateInput.value) dateInput.value = todayValue();

    function syncVariant() {
      var c = null;
      DATA.claimWindows.cases.forEach(function (x) { if (x.id === caseSel.value) c = x; });
      var has = !!(c && c.variants);
      show('#dl-variant-field', has);
      if (has && variantSel) {
        variantSel.innerHTML = c.variants.map(function (v) {
          return '<option value="' + v.id + '">' + v.label + '</option>';
        }).join('');
      }
    }

    function paint() {
      var r = C.deadline({
        caseId: caseSel.value,
        startISO: dateInput.value,
        variantId: variantSel ? variantSel.value : null,
        todayISO: todayValue()
      });
      if (!r.ok) {
        show('#dl-errors', true);
        setText('#dl-errors', r.error);
        return;
      }
      show('#dl-errors', false);
      last = r;

      setText('#dl-context', r.label + (r.variantLabel ? ' \u00b7 ' + r.variantLabel : ''));
      setText('#dl-starthint', r.startHint);
      var badge = $('#dl-badge');
      var tone, label;
      if (r.state === 'closed') { tone = 'urgent'; label = 'Window closed'; }
      else if (r.state === 'not-open') { tone = 'info'; label = 'Not yet open'; }
      else if (r.daysToClose <= 3) { tone = 'urgent'; label = 'Urgent'; }
      else if (r.daysToClose <= 7) { tone = 'warn'; label = 'Closing soon'; }
      else if (r.daysToClose <= 14) { tone = 'warn'; label = 'Keep it moving'; }
      else { tone = 'ok'; label = 'Plenty of time'; }
      if (badge) { badge.className = 'badge ' + tone; badge.textContent = label; }

      var dnum = $('#dl-dnum');
      if (dnum) {
        dnum.className = 'num ' + tone;
        if (r.state === 'closed') dnum.textContent = '0';
        else if (r.state === 'not-open') dnum.textContent = String(r.daysToOpen);
        else dnum.textContent = String(r.daysToClose);
      }
      setText('#dl-dunit', r.state === 'closed' ? 'days left' : (r.state === 'not-open' ? 'days until you can file' : (r.daysToClose === 1 ? 'day left' : 'days left')));
      setText('#dl-headline', r.headline + (r.state === 'closed' ? ' \u2014 ' + C.fmtDate(r.close) : ''));

      setText('#dl-open', C.fmtDate(r.open));
      setText('#dl-close', C.fmtDate(r.close));
      setText('#dl-opennote', r.openNote);
      setText('#dl-closenote', r.closeLabel);

      // timeline
      var bar = $('#dl-bar');
      if (bar) {
        var total = Math.max(1, C.diffDays(r.open, r.close));
        var done = r.state === 'not-open' ? 0 : Math.min(100, Math.max(0, (C.diffDays(r.open, r.today) / total) * 100));
        bar.style.width = (r.state === 'closed' ? 100 : done) + '%';
        bar.className = 'fill ' + tone;
      }
      setText('#dl-progress', r.state === 'not-open'
        ? 'Opens in ' + r.daysToOpen + ' days'
        : (r.state === 'closed' ? 'Closed' : Math.round((C.diffDays(r.open, r.today) / Math.max(1, C.diffDays(r.open, r.close))) * 100) + '% of the window used'));

      // caveat, steps, where
      var caveat = $('#dl-caveat');
      if (caveat) {
        caveat.hidden = !r.caveat;
        setText('#dl-caveat-text', r.caveat || '');
      }
      var steps = $('#dl-steps');
      if (steps) {
        steps.innerHTML = r.steps.map(function (s) { return '<li>' + s + '</li>'; }).join('');
      }
      setText('#dl-where', r.where);
      setText('#dl-evidence', r.evidence);

      var alt = $('#dl-alt');
      if (alt) {
        if (!r.alt || !r.alt.length) {
          alt.hidden = true;
        } else {
          alt.hidden = false;
          alt.innerHTML = '<h3>Other deadlines published for this claim</h3><ul class="kv">' +
            r.alt.map(function (a) {
              return '<li><span class="k">' + a.label + ' &middot; ' + C.fmtDate(a.close) + '</span><span class="v">' +
                (a.state === 'open' ? 'still open' : 'closed') + '</span></li>';
            }).join('') + '</ul>' +
            '<p class="note-inline">' + r.alt.map(function (a) { return a.note; }).join('; ') + '.</p>';
        }
      }

      var sources = $('#dl-sources');
      if (sources) {
        sources.innerHTML = r.sources.map(function (s) {
          return '<li><a href="' + s.url + '" rel="noopener" target="_blank">' + s.label + '</a> <span class="muted">(' + s.date + ')</span></li>';
        }).join('');
      }
      var conf = $('#dl-confidence');
      if (conf) conf.textContent = r.confidenceLabel;

      if (icsBtn) icsBtn.disabled = r.state === 'closed';
    }

    function sample() {
      caseSel.value = 'inbound';
      var d = new Date();
      d.setDate(d.getDate() - 20);
      var m = d.getMonth() + 1, day = d.getDate();
      dateInput.value = d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
      syncVariant();
      paint();
    }

    caseSel.addEventListener('change', function () { syncVariant(); paint(); });
    dateInput.addEventListener('input', paint);
    if (variantSel) variantSel.addEventListener('change', paint);
    form.addEventListener('submit', function (e) { e.preventDefault(); paint(); });

    var s = $('#dl-sample');
    if (s) s.addEventListener('click', sample);

    $$('[data-pick-case]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        caseSel.value = btn.getAttribute('data-pick-case');
        syncVariant();
        paint();
        var target = $('#dl-form');
        if (target && target.scrollIntoView) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });

    if (icsBtn) icsBtn.addEventListener('click', function () {
      if (!last) return;
      var title = 'FBA claim deadline: ' + last.label;
      var desc = 'File by ' + C.fmtDate(last.close) + '. Window opened ' + C.fmtDate(last.open) +
        '. ' + last.where + '. Evidence: ' + last.evidence +
        (last.caveat ? ' Note: ' + last.caveat : '') +
        ' Source: ClaimWindow, verified ' + DATA.claimWindows.lastVerified +
        '. Confirm in Seller Central before relying on this date.';
      var ics = C.buildICS([{
        title: title,
        dateISO: last.close,
        description: desc,
        alarmDays: last.daysToClose > 3 ? 3 : 0,
        alarmText: 'File the FBA claim: ' + last.label,
        url: 'https://wish3333.github.io/claimwindow/claim-deadline.html'
      }], null);
      download('fba-claim-deadline-' + last.caseId + '-' + last.close + '.ics', ics, 'text/calendar;charset=utf-8');
    });

    syncVariant();
    paint();
  }

  /* ---------- reimbursement estimator ---------- */

  function initReimbursement() {
    var form = $('#rb-form');
    if (!form) return;

    function paint() {
      var r = C.reimbursement({
        units: num('#rb-units'),
        cost: num('#rb-cost'),
        price: num('#rb-price'),
        referralPct: val('#rb-referral') === '' ? 15 : num('#rb-referral'),
        fulfillmentFee: val('#rb-ff') === '' ? 0 : num('#rb-ff'),
        basis: val('#rb-basis')
      });

      if (!r.ok) {
        show('#rb-errors', true);
        setText('#rb-errors', r.errors.join(' '));
        return;
      }
      show('#rb-errors', false);

      bigMoney('#rb-big', r.reimbursement);
      var badge = $('#rb-badge');
      var gap = r.gapTotal;
      if (badge) {
        badge.className = 'badge ' + (gap > 0 ? 'warn' : 'ok');
        badge.textContent = gap > 0 ? 'Below the sale value' : 'At sale value';
      }
      setText('#rb-sub', r.units + (r.units === 1 ? ' unit' : ' units') + ' at ' + money(r.perUnit) + ' each.');

      setText('#rb-perunit', money(r.perUnit));
      setText('#rb-perunitlabel', r.perUnitLabel);
      setText('#rb-sale', money(r.saleBasisTotal));
      setText('#rb-gap', money(gap));

      var impact = $('#rb-impact');
      if (impact) {
        if (gap > 0) {
          impact.className = 'impact amber';
          impact.innerHTML = 'The same units selling at ' + money(Number(val('#rb-price')) || 0) + ' would be worth <strong>' + money(r.saleBasisTotal) +
            '</strong> in proceeds after fees. Under the sourcing-cost rule Amazon pays <strong>' + money(r.reimbursement) +
            '</strong>, a gap of <strong>' + money(gap) + '</strong> (' + pct(r.gapPct, 0) + ').';
        } else {
          impact.className = 'impact';
          impact.innerHTML = 'Amazon pays at or above the sale value here, which happens when the refund value is lower than your cost.';
        }
      }

      var warns = $('#rb-warnings');
      if (warns) {
        warns.innerHTML = '';
        (r.warnings || []).forEach(function (w) {
          var p = document.createElement('p');
          p.className = 'note-inline';
          p.textContent = w;
          warns.appendChild(p);
        });
      }
    }

    $$('input, select', form).forEach(function (el) {
      el.addEventListener('input', paint);
      el.addEventListener('change', paint);
    });
    form.addEventListener('submit', function (e) { e.preventDefault(); paint(); });

    var s = $('#rb-sample');
    if (s) s.addEventListener('click', function () {
      $('#rb-units').value = '20';
      $('#rb-cost').value = '12';
      $('#rb-price').value = '49.99';
      $('#rb-referral').value = '15';
      $('#rb-ff').value = '4.76';
      $('#rb-basis').value = 'pre';
      paint();
    });

    paint();
  }

  /* ---------- DIY vs service ---------- */

  function initServices() {
    var form = $('#sv-form');
    if (!form) return;

    function paint() {
      var r = C.serviceComparison({
        recovered: num('#sv-recovered'),
        hours: val('#sv-hours') === '' ? 0 : num('#sv-hours'),
        hourlyRate: val('#sv-rate') === '' ? 0 : num('#sv-rate')
      });
      if (!r.ok) {
        show('#sv-errors', true);
        setText('#sv-errors', r.errors.join(' '));
        return;
      }
      show('#sv-errors', false);

      var diy = r.rows[0];
      bigMoney('#sv-big', diy.net);
      setText('#sv-sub', 'Filing ' + money(r.recovered) + ' yourself keeps ' + money(r.recovered) + ' minus ' +
        money(r.timeCost) + ' of your time.');

      var best = r.rows.slice().sort(function (a, b) { return b.net - a.net; })[0];
      var badge = $('#sv-badge');
      if (badge) {
        badge.className = 'badge ' + (best.id === 'diy' ? 'ok' : 'info');
        badge.textContent = best.id === 'diy' ? 'Your own time wins here' : best.name + ' wins here';
      }

      var tbody = $('#sv-body');
      if (tbody) {
        tbody.innerHTML = r.rows.map(function (row) {
          return '<tr' + (row.id === 'diy' ? ' class="t-strong"' : '') + '>' +
            '<td>' + row.name + (row.capApplied ? ' <span class="muted">(cap)</span>' : '') + '</td>' +
            '<td class="num">' + (row.rate === 0 ? '0%' : row.rateLabel) + '</td>' +
            '<td class="num">' + (row.fee === 0 ? '\u2014' : money(row.fee)) + '</td>' +
            '<td class="num t-strong">' + money(row.net) + '</td>' +
            '</tr>';
        }).join('');
      }

      var note = $('#sv-note');
      if (note) {
        note.innerHTML = r.hoursBreakEven
          ? 'At ' + money(Number(val('#sv-rate')) || 0) + ' an hour, a 15% fee equals <strong>' + r.hoursBreakEven +
            ' hours</strong> of your time on this recovery. If filing and chasing the cases would take longer than that, the service is cheaper.'
          : 'Put a value on your time above to compare the fees against the hours you would spend.';
      }
    }

    $$('input, select', form).forEach(function (el) {
      el.addEventListener('input', paint);
      el.addEventListener('change', paint);
    });
    form.addEventListener('submit', function (e) { e.preventDefault(); paint(); });

    var s = $('#sv-sample');
    if (s) s.addEventListener('click', function () {
      $('#sv-recovered').value = '8400';
      $('#sv-hours').value = '9';
      $('#sv-rate').value = '45';
      paint();
    });

    paint();
  }

  /* ---------- tracker ---------- */

  var TRACK_KEY = 'cw_tracker_v1';

  function initTracker() {
    var list = $('#tr-list');
    if (!list) return;

    var store = {
      read: function () {
        try {
          var raw = localStorage.getItem(TRACK_KEY);
          var arr = raw ? JSON.parse(raw) : [];
          return Array.isArray(arr) ? arr : [];
        } catch (e) { return []; }
      },
      write: function (arr) {
        try { localStorage.setItem(TRACK_KEY, JSON.stringify(arr)); } catch (e) { /* private mode */ }
      }
    };

    var caseSel = $('#tr-case');
    if (caseSel) {
      caseSel.innerHTML = DATA.claimWindows.cases.map(function (c) {
        return '<option value="' + c.id + '">' + c.label + '</option>';
      }).join('');
    }
    var dateInput = $('#tr-date');
    if (dateInput && !dateInput.value) dateInput.value = todayValue();

    function rows() {
      return store.read().map(function (item) {
        var d = C.deadline({ caseId: item.caseId, startISO: item.date, todayISO: todayValue() });
        return { item: item, d: d };
      });
    }

    function toneFor(d) {
      if (!d.ok) return 'neutral';
      if (d.state === 'closed') return 'urgent';
      if (d.state === 'open' && d.daysToClose <= 3) return 'urgent';
      if (d.state === 'open' && d.daysToClose <= 7) return 'warn';
      if (d.state === 'not-open') return 'info';
      return 'ok';
    }

    function labelFor(d) {
      if (!d.ok) return 'Date missing';
      if (d.state === 'closed') return 'Closed ' + d.daysSinceClose + 'd ago';
      if (d.state === 'not-open') return 'Opens in ' + d.daysToOpen + 'd';
      if (d.daysToClose === 0) return 'Last day';
      return d.daysToClose + ' days left';
    }

    function paint() {
      var all = rows();
      var active = all.filter(function (r) { return r.d.ok && r.d.state === 'open'; });
      var soon = active.filter(function (r) { return r.d.daysToClose <= 7; });
      var closed = all.filter(function (r) { return r.d.ok && r.d.state === 'closed'; });

      setText('#tr-s7', String(soon.length));
      setText('#tr-closed', String(closed.length));
      setText('#tr-total', String(all.length));

      var s7 = $('#tr-s7');
      if (s7) s7.className = 'v' + (soon.length ? ' urgent' : '');

      all.sort(function (a, b) {
        var av = a.d.ok ? (a.d.state === 'closed' ? 100000 : a.d.daysToClose) : 99999;
        var bv = b.d.ok ? (b.d.state === 'closed' ? 100000 : b.d.daysToClose) : 99999;
        return av - bv;
      });

      if (!all.length) {
        list.innerHTML = '<div class="empty" id="tr-empty-inner"><h3>No shipments tracked yet</h3>' +
          '<p>Add a shipment above, or load three sample ones to see how it looks.</p>' +
          '<button type="button" class="btn secondary small" id="tr-empty-sample">Load sample shipments</button></div>';
        var b = $('#tr-empty-sample');
        if (b) b.addEventListener('click', loadSample);
        return;
      }

      list.innerHTML = all.map(function (r) {
        var tone = toneFor(r.d);
        var meta = r.d.ok
          ? C.fmtDate(r.d.start) + ' \u00b7 deadline ' + C.fmtDate(r.d.close) + (r.item.units ? ' \u00b7 ' + r.item.units + ' units' : '')
          : 'Check the date';
        return '<div class="tracker-row">' +
          '<span class="name">' + escapeHtml(r.item.name || 'Untitled shipment') + '</span>' +
          '<span class="right"><span class="d">' + (r.d.ok && r.d.state === 'open' ? (r.d.daysToClose === 0 ? 'D-0' : 'D-' + r.d.daysToClose) : (r.d.ok && r.d.state === 'not-open' ? 'D+' + r.d.daysToOpen : '\u2014')) + '</span>' +
          '<span class="badge ' + tone + '">' + labelFor(r.d) + '</span></span>' +
          '<span class="meta">' + escapeHtml(r.d.ok ? r.d.label : 'Unknown claim type') + ' \u00b7 ' + meta +
          ' <button type="button" class="x" data-remove="' + escapeHtml(r.item.id) + '">Remove</button></span>' +
          '</div>';
      }).join('');

      $$('[data-remove]', list).forEach(function (btn) {
        btn.addEventListener('click', function () {
          var id = btn.getAttribute('data-remove');
          store.write(store.read().filter(function (i) { return i.id !== id; }));
          paint();
        });
      });
    }

    function escapeHtml(s) {
      return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
      });
    }

    function addItem(name, caseId, date, units) {
      var arr = store.read();
      arr.push({
        id: 'i' + Date.now() + Math.random().toString(36).slice(2, 6),
        name: name, caseId: caseId, date: date, units: units || ''
      });
      store.write(arr);
    }

    function loadSample() {
      addItem('FBA15K2L9 \u00b7 Q4 restock', 'inbound', C.addDays(todayValue(), -26), 600);
      addItem('FBA15K7X1 \u00b7 replenishment', 'inbound', C.addDays(todayValue(), -12), 300);
      addItem('Removal \u00b7 slow movers', 'removal-lost', C.addDays(todayValue(), -65), 48);
      addItem('Fee review \u00b7 September', 'fee-error', C.addDays(todayValue(), -85), '');
      addItem('FBA15J8M2 \u00b7 August shipment', 'inbound', C.addDays(todayValue(), -35), 240);
      paint();
    }

    var form = $('#tr-form');
    if (form) form.addEventListener('submit', function (e) {
      e.preventDefault();
      var name = val('#tr-name').trim();
      if (!name || !val('#tr-date')) {
        setText('#tr-note', 'Give the shipment a name and a date.');
        return;
      }
      setText('#tr-note', '');
      addItem(name, val('#tr-case'), val('#tr-date'), val('#tr-units'));
      $('#tr-name').value = '';
      $('#tr-units').value = '';
      paint();
    });

    var sample = $('#tr-sample');
    if (sample) sample.addEventListener('click', loadSample);

    var clear = $('#tr-clear');
    if (clear) clear.addEventListener('click', function () {
      if (window.confirm('Remove every tracked shipment from this browser?')) {
        store.write([]);
        paint();
      }
    });

    var csvBtn = $('#tr-csv');
    if (csvBtn) csvBtn.addEventListener('click', function () {
      var all = rows();
      var out = all.map(function (r) {
        return {
          name: r.item.name,
          claim: r.d.ok ? r.d.label : '',
          start: r.item.date,
          opens: r.d.ok ? r.d.open : '',
          deadline: r.d.ok ? r.d.close : '',
          days_left: (r.d.ok && r.d.state === 'open') ? r.d.daysToClose : '',
          status: r.d.ok ? r.d.state : '',
          units: r.item.units || ''
        };
      });
      download('claimwindow-tracker-' + todayValue() + '.csv',
        C.toCSV(['name', 'claim', 'start', 'opens', 'deadline', 'days_left', 'status', 'units'], out),
        'text/csv;charset=utf-8');
    });

    var icsBtn = $('#tr-ics');
    if (icsBtn) icsBtn.addEventListener('click', function () {
      var events = rows().filter(function (r) { return r.d.ok && r.d.state !== 'closed'; }).map(function (r) {
        return {
          uid: r.item.id + '@claimwindow',
          title: 'FBA claim deadline: ' + r.d.label,
          dateISO: r.d.close,
          description: (r.item.name || 'Shipment') + '. Window opened ' + C.fmtDate(r.d.open) + '. ' + r.d.where +
            ' Confirm in Seller Central before relying on this date.',
          alarmDays: 3,
          alarmText: 'FBA claim: ' + (r.item.name || r.d.label)
        };
      });
      if (!events.length) {
        setText('#tr-note', 'Nothing open to export yet.');
        return;
      }
      download('claimwindow-deadlines-' + todayValue() + '.ics', C.buildICS(events, null), 'text/calendar;charset=utf-8');
    });

    var importBtn = $('#tr-import-btn');
    if (importBtn) importBtn.addEventListener('click', function () {
      var text = val('#tr-import-text');
      var parsed = C.parseCSV(text);
      if (!parsed.objects.length) {
        setText('#tr-import-note', 'No rows found. Paste the CSV with a header row.');
        return;
      }
      var added = 0, skipped = 0;
      parsed.objects.forEach(function (o) {
        var name = o.name || o.shipment || o['shipment name'];
        var date = o.start || o.date || o.received || o['start date'];
        var claim = (o.claim || o.case || o.type || '').toLowerCase();
        var caseId = 'inbound';
        DATA.claimWindows.cases.forEach(function (c) {
          if (claim && (c.label.toLowerCase() === claim || c.id === claim)) caseId = c.id;
        });
        if (!name || C.parseISO(date) === null) { skipped++; return; }
        addItem(name, caseId, date, o.units || '');
        added++;
      });
      setText('#tr-import-note', added + ' added' + (skipped ? ', ' + skipped + ' skipped (name or date missing)' : '') + '.');
      paint();
    });

    paint();
  }

  /* ---------- misc ---------- */

  function initMisc() {
    // Stamp the verification date wherever a page asks for it.
    $$('[data-verified]').forEach(function (n) {
      n.textContent = DATA.fees2026.lastVerified;
    });
    $$('[data-year]').forEach(function (n) { n.textContent = String(new Date().getFullYear()); });
  }

  document.addEventListener('DOMContentLoaded', function () {
    wireAffiliates();
    initMisc();
    var page = document.body.getAttribute('data-page');
    var KNOWN_PAGES = ['fees', 'deadline', 'reimbursement', 'services', 'tracker', 'guide', 'privacy'];
    if (KNOWN_PAGES.indexOf(page) === -1) return;
    if (page === 'fees') initFees();
    if (page === 'deadline') initDeadline();
    if (page === 'reimbursement') initReimbursement();
    if (page === 'services') initServices();
    if (page === 'tracker') initTracker();
  });
})();
