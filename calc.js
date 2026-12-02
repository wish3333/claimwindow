/* ClaimWindow engine — pure functions, no DOM, no network.
 * Everything the pages display is computed here so it can be tested on its own.
 * Data comes from the two files in /data, injected as CW.fees2026 etc.
 */
(function (root) {
  'use strict';
  var CW = (root.CW = root.CW || {});

  var DAY = 86400000;
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  function round2(n) { return Math.round((n + Number.EPSILON) * 100) / 100; }

  function isNum(n) { return typeof n === 'number' && isFinite(n); }

  /* ---------- dates (all calendar dates, handled at UTC midnight) ---------- */

  function parseISO(s) {
    if (typeof s !== 'string') return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3];
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    var t = Date.UTC(y, mo - 1, d);
    var back = new Date(t);
    if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d) return null;
    return t;
  }

  function iso(ms) {
    var d = new Date(ms);
    return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
  }

  function addDays(s, n) {
    var t = parseISO(s);
    if (t === null) return null;
    return iso(t + n * DAY);
  }

  function addMonths(s, n) {
    var t = parseISO(s);
    if (t === null) return null;
    var d = new Date(t);
    var y = d.getUTCFullYear();
    var m = d.getUTCMonth() + n;
    y += Math.floor(m / 12);
    m = ((m % 12) + 12) % 12;
    var day = d.getUTCDate();
    var last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    return iso(Date.UTC(y, m, Math.min(day, last)));
  }

  function diffDays(fromISO, toISO) {
    var a = parseISO(fromISO), b = parseISO(toISO);
    if (a === null || b === null) return null;
    return Math.round((b - a) / DAY);
  }

  function fmtDate(s) {
    var t = parseISO(s);
    if (t === null) return '';
    var d = new Date(t);
    return MONTHS[d.getUTCMonth()] + ' ' + d.getUTCDate() + ', ' + d.getUTCFullYear();
  }

  function todayISO() {
    var d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  /* ---------- fee card ---------- */

  function priceBandId(price) {
    if (!isNum(price) || price < 0) return null;
    if (price < 10) return 'low';
    if (price <= 50) return 'mid';
    return 'high';
  }

  function dimWeightOz(l, w, h) {
    if (!isNum(l) || !isNum(w) || !isNum(h) || l <= 0 || w <= 0 || h <= 0) return 0;
    return (l * w * h / 139) * 16;
  }

  function rowFor(rows, weightOz) {
    for (var i = 0; i < rows.length; i++) {
      if (weightOz <= rows[i].maxOz) return rows[i];
    }
    return null;
  }

  /**
   * The printed fulfillment fee from Amazon's 2026 US card.
   * Returns { ok, fee, tier, band, row } or { ok:false, error }.
   */
  function lookupPrintedFee(opts) {
    var data = CW.fees2026;
    var tier = opts.tier;
    var weightOz = opts.weightOz;
    var band = priceBandId(opts.price);
    var peak = !!opts.peak;

    if (band === null) return { ok: false, error: 'price' };
    if (!isNum(weightOz) || weightOz <= 0) return { ok: false, error: 'weight' };
    var tierDef = data.tiers[tier];
    if (!tierDef) return { ok: false, error: 'tier' };
    if (weightOz > tierDef.maxOz) return { ok: false, error: 'tooHeavy' };

    var card = peak ? data.peak : data.nonpeak;
    var rows = card[tier];

    if (tier === 'largeStandard' && weightOz > data.overThreeLb.fromOz) {
      var base = card.overThreeLb[band];
      var steps = Math.ceil((weightOz - data.overThreeLb.fromOz) / data.overThreeLb.stepOz);
      return { ok: true, fee: round2(base + steps * data.overThreeLb.perStep), band: band, row: null, card: peak ? 'peak' : 'nonpeak' };
    }

    var row = rowFor(rows, weightOz);
    if (!row) return { ok: false, error: 'tooHeavy' };

    return { ok: true, fee: row[band], band: band, row: row, card: peak ? 'peak' : 'nonpeak' };
  }

  function surchargeFor(marketplace, shipDate) {
    var data = CW.fees2026;
    var m = data.surcharge[marketplace];
    if (!m) return { rate: 0, applies: false, since: null };
    if (shipDate && diffDays(m.since, shipDate) < 0) {
      return { rate: 0, applies: false, since: m.since, before: true };
    }
    return { rate: m.rate, applies: true, since: m.since };
  }

  /** Is the ship date inside the holiday peak window (inclusive)? */
  function isPeak(shipDate) {
    var w = CW.fees2026.peakWindow;
    return diffDays(w.start, shipDate) >= 0 && diffDays(shipDate, w.end) >= 0;
  }

  /**
   * The whole per-unit picture: printed fee, surcharge, true fee, referral,
   * payout and profit.
   */
  function computeFees(o) {
    o = o || {};
    var data = CW.fees2026;
    var out = { ok: true, warnings: [], errors: [] };

    var price = Number(o.price);
    var weightOz = Number(o.weightOz);
    var referralPct = isNum(Number(o.referralPct)) ? Number(o.referralPct) : data.referral.defaultPct;
    var unitCost = Number(o.unitCost) || 0;
    var otherPerUnit = Number(o.otherPerUnit) || 0;
    var unitsPerMonth = Math.max(0, Number(o.unitsPerMonth) || 0);
    var shipDate = o.shipDate || todayISO();
    var marketplace = o.marketplace || 'US';

    if (!(price > 0)) out.errors.push('Enter a sale price above $0.');
    if (!isNum(referralPct) || referralPct < 0 || referralPct > 45) out.errors.push('Referral fee must be between 0% and 45%.');
    if (parseISO(shipDate) === null) out.errors.push('Enter the ship date as YYYY-MM-DD.');

    out.shipDate = shipDate;
    out.marketplace = marketplace;
    out.price = price;
    out.band = priceBandId(price);
    out.peak = isPeak(shipDate);

    var sur = surchargeFor(marketplace, shipDate);
    out.surchargeRate = sur.rate;
    out.surchargeApplies = sur.applies;
    if (sur.before) out.warnings.push('The fuel surcharge started on ' + sur.since + ', so it is not applied to a ship date before it.');

    var peak = out.peak;
    out.peakWindow = data.peakWindow;

    var printed = null, nonPeakPrinted = null, manual = o.manualPrintedFee !== undefined && o.manualPrintedFee !== null && o.manualPrintedFee !== '';

    if (manual) {
      var mf = Number(o.manualPrintedFee);
      if (!(mf >= 0)) out.errors.push('Enter the printed fulfillment fee you were charged, or pick a size tier.');
      printed = round2(mf);
      nonPeakPrinted = peak ? null : printed;
      out.manualFee = true;
      out.tierLabel = 'Printed fee entered by you';
      out.billableOz = isNum(weightOz) ? weightOz : null;
    } else {
      var dimOz = 0;
      var tier = o.tier;
      var tierDef = data.tiers[tier];
      if (!tierDef) {
        out.errors.push('Pick a size tier, or enter the printed fee directly.');
      } else {
        if (tierDef.usesDimWeight && o.dims && o.dims.l && o.dims.w && o.dims.h) {
          dimOz = dimWeightOz(Number(o.dims.l), Number(o.dims.w), Number(o.dims.h));
        }
        var billable = Math.max(isNum(weightOz) ? weightOz : 0, dimOz);
        out.dimOz = dimOz ? round2(dimOz) : 0;
        out.billableOz = round2(billable);
        out.tierLabel = tierDef.label;
        out.dimApplied = dimOz > (weightOz || 0);

        var now = lookupPrintedFee({ tier: tier, weightOz: billable, price: price, peak: peak });
        if (!now.ok) {
          if (now.error === 'tooHeavy') {
            out.errors.push('That billable weight (' + round2(billable) + ' oz) is above the standard-size limit of ' + tierDef.maxOz + ' oz. Use the printed fee from your Seller Central fee preview instead.');
          } else if (now.error === 'weight') {
            out.errors.push('Enter the unit weight in ounces.');
          }
          printed = null;
        } else {
          printed = now.fee;
        }
        if (peak && printed !== null) {
          var np = lookupPrintedFee({ tier: tier, weightOz: billable, price: price, peak: false });
          nonPeakPrinted = np.ok ? np.fee : null;
        } else if (printed !== null) {
          nonPeakPrinted = printed;
        }
      }
    }

    out.printedFee = printed;
    out.nonPeakPrintedFee = nonPeakPrinted;

    if (printed !== null && printed !== undefined) {
      var surcharge = round2(printed * out.surchargeRate);
      var trueFee = round2(printed + surcharge);
      out.surcharge = surcharge;
      out.trueFee = trueFee;

      if (nonPeakPrinted !== null) {
        var nonPeakTrue = round2(nonPeakPrinted * (1 + out.surchargeRate));
        out.nonPeakTrueFee = nonPeakTrue;
        out.peakUplift = peak ? round2(trueFee - nonPeakTrue) : 0;
        out.rateCardUplift = peak ? round2(printed - nonPeakPrinted) : 0;
      }

      var ref = price * (referralPct / 100);
      out.referralMin = false;
      if (ref < data.referral.minFee) {
        ref = data.referral.minFee;
        out.referralMin = true;
      }
      out.referral = round2(ref);
      out.referralPct = referralPct;

      out.totalFees = round2(out.referral + trueFee + otherPerUnit);
      out.payout = round2(price - out.totalFees);
      out.feePctOfPrice = round2((out.totalFees / price) * 100);

      out.unitCost = unitCost || 0;
      out.hasCost = unitCost > 0;
      if (out.hasCost) {
        out.profit = round2(out.payout - unitCost);
        out.margin = round2((out.profit / price) * 100);
        out.roi = round2((out.profit / unitCost) * 100);
      }

      out.annualUnits = Math.round(unitsPerMonth * 12);
      out.annualSurcharge = round2(surcharge * unitsPerMonth * 12);
      out.annualPeakCost = round2((out.peakUplift || 0) * unitsPerMonth * 12);
      out.unitsPerMonth = unitsPerMonth;
    }

    // Date sanity: outside the card we hold.
    if (parseISO(shipDate) !== null) {
      if (diffDays(shipDate, data.cardEffective) > 0) {
        out.warnings.push('This date is before the 2026 card took effect (' + fmtDate(data.cardEffective) + '). The 2025 rates were different.');
      }
      if (diffDays('2027-01-14', shipDate) > 0) {
        out.warnings.push('The 2027 rate card takes effect on 2027-01-15. These are 2026 rates, so treat the result as a forecast and confirm the new card in Seller Central.');
      }
    }
    if (marketplace !== 'US') {
      out.warnings.push('The rate table here is the US card (' + data.currency + '). For ' + (marketplace === 'EU' ? 'Europe' : 'Canada') + ' the fee is different, so enter the printed fee from your own Seller Central; only the surcharge rate is applied from here.');
    }

    if (out.errors.length) out.ok = false;
    return out;
  }

  /* ---------- claim deadlines ---------- */

  function getCase(caseId) {
    var cases = CW.claimWindows.cases;
    for (var i = 0; i < cases.length; i++) if (cases[i].id === caseId) return cases[i];
    return null;
  }

  function deadline(o) {
    o = o || {};
    var c = getCase(o.caseId);
    if (!c) return { ok: false, error: 'Pick a claim type.' };
    var start = o.startISO;
    if (parseISO(start) === null) return { ok: false, error: 'Enter the start date as YYYY-MM-DD.' };
    var today = o.todayISO || todayISO();

    var openDay = c.openDay || 0;
    var closeDay = c.closeDay;
    var closeLabel = c.closeNote;
    var variant = null;

    if (c.variants) {
      var vid = o.variantId || c.variants[0].id;
      for (var i = 0; i < c.variants.length; i++) {
        if (c.variants[i].id === vid) { variant = c.variants[i]; break; }
      }
      if (!variant) variant = c.variants[0];
      if (variant.closeDay) closeDay = variant.closeDay;
      if (variant.closeMonths) { closeDay = null; }
      closeLabel = variant.closeLabel || closeLabel;
    }

    var open = addDays(start, openDay);
    var close = closeDay === null || closeDay === undefined
      ? addMonths(start, variant.closeMonths)
      : addDays(start, closeDay);

    var out = {
      ok: true,
      caseId: c.id,
      label: c.label,
      short: c.short,
      start: start,
      startLabel: c.startLabel,
      startHint: c.startHint,
      open: open,
      close: close,
      closeMandatory: true,
      openDay: openDay,
      openNote: c.openNote,
      closeLabel: closeLabel,
      where: c.where,
      evidence: c.evidence,
      caveat: c.caveat,
      steps: c.steps,
      sources: c.sources,
      confidence: c.confidence,
      confidenceLabel: c.confidenceLabel,
      variant: variant ? variant.id : null,
      variantLabel: variant ? variant.label : null,
      windowDays: diffDays(open, close),
      today: today
    };

    var toOpen = diffDays(today, open);
    var toClose = diffDays(today, close);
    out.daysToOpen = toOpen;
    out.daysToClose = toClose;
    if (toClose < 0) {
      out.state = 'closed';
      out.daysSinceClose = -toClose;
      out.headline = 'Window closed ' + (-toClose) + (-toClose === 1 ? ' day ago' : ' days ago');
    } else if (toOpen > 0) {
      out.state = 'not-open';
      out.headline = 'Opens in ' + toOpen + (toOpen === 1 ? ' day' : ' days');
    } else {
      out.state = 'open';
      out.headline = toClose === 0 ? 'Last day today' : toClose + (toClose === 1 ? ' day left' : ' days left');
    }

    if (c.altWindows) {
      out.alt = c.altWindows.map(function (a) {
        var altClose = a.months ? addMonths(start, a.months) : addDays(start, a.days);
        var d = diffDays(today, altClose);
        return { label: a.label, note: a.note, close: altClose, daysToClose: d, state: d < 0 ? 'closed' : 'open' };
      });
    }
    return out;
  }

  /* ---------- reimbursement value ---------- */

  function reimbursement(o) {
    o = o || {};
    var units = Math.floor(Number(o.units));
    var cost = Number(o.cost);
    var price = Number(o.price) || 0;
    var referralPct = isNum(Number(o.referralPct)) ? Number(o.referralPct) : 15;
    var fulfillment = Number(o.fulfillmentFee) || 0;
    var basis = o.basis === 'post' ? 'post' : 'pre';
    var cap = CW.claimWindows.policyFacts.costBasis.cap;

    var out = { ok: true, errors: [], warnings: [] };
    if (!(units > 0)) out.errors.push('Enter how many units were lost or damaged.');
    if (!(cost >= 0) || isNaN(cost)) out.errors.push('Enter the sourcing cost per unit.');

    var unitValue, perUnitLabel;
    if (basis === 'pre') {
      unitValue = Math.min(Math.max(cost, 0), cap);
      perUnitLabel = 'Sourcing cost per unit (capped at $5,000)';
      if (cost > cap) out.warnings.push('A single unit is only covered up to $5,000. The rest needs third-party insurance.');
      if (cost === 0) out.warnings.push('With no sourcing cost on file, Amazon uses its own estimate, which is usually lower than what you paid.');
    } else {
      var ref = price * (referralPct / 100);
      unitValue = Math.max(0, price - ref);
      perUnitLabel = 'Refund value minus the referral fee';
      if (price === 0) out.warnings.push('Enter the sale price to value a customer-return claim.');
    }

    // Round the per-unit proceeds first, so the total always equals
    // per-unit x units when a seller checks the arithmetic by hand.
    var expectedPerUnit = round2(Math.max(0, price - price * (referralPct / 100) - fulfillment));
    out.units = units;
    out.basis = basis;
    out.cap = cap;
    out.reimbursement = round2(unitValue * units);
    out.perUnit = round2(unitValue);
    out.perUnitLabel = perUnitLabel;
    out.saleBasisPerUnit = round2(expectedPerUnit);
    out.saleBasisTotal = round2(expectedPerUnit * units);
    out.gapPerUnit = round2(expectedPerUnit - unitValue);
    out.gapTotal = round2(out.saleBasisTotal - out.reimbursement);
    out.gapPct = out.saleBasisTotal > 0 ? round2((out.gapTotal / out.saleBasisTotal) * 100) : 0;
    out.proceedsBeforeFees = round2(price * units);
    out.costTotal = round2(Math.max(cost, 0) * units);
    out.retailToCostRatio = cost > 0 && price > 0 ? round2(price / cost) : null;

    if (out.errors.length) out.ok = false;
    return out;
  }

  /* ---------- DIY vs service ---------- */

  function serviceComparison(o) {
    o = o || {};
    var recovered = Number(o.recovered);
    var hours = Math.max(0, Number(o.hours) || 0);
    var hourlyRate = Math.max(0, Number(o.hourlyRate) || 0);
    var out = { ok: true, errors: [], rows: [] };
    if (!(recovered > 0)) { out.ok = false; out.errors.push('Enter the amount you expect to recover.'); return out; }

    var timeCost = round2(hours * hourlyRate);
    out.timeCost = timeCost;
    out.recovered = recovered;

    var services = CW.recoveryServices.services;
    for (var i = 0; i < services.length; i++) {
      var s = services[i];
      var fee = round2(recovered * s.rate);
      if (s.cap && fee > s.cap) fee = s.cap;
      if (s.freeAllowance) {
        var allowance = Math.min(s.freeAllowance, recovered);
        fee = round2(Math.max(0, (recovered - allowance) * s.rate));
      }
      var net = round2(recovered - fee - (s.id === 'diy' ? timeCost : 0));
      out.rows.push({
        id: s.id,
        name: s.name,
        rate: s.rate,
        rateLabel: s.rate === 0 ? 'No commission' : Math.round(s.rate * 100) + '%',
        fee: fee,
        capApplied: !!(s.cap && recovered * s.rate > s.cap),
        net: net,
        model: s.model,
        detail: s.detail,
        planNote: s.planNote || null,
        altRate: s.altRate || null,
        effectiveRate: recovered > 0 ? round2((fee / recovered) * 100) : 0
      });
    }
    out.diyNet = out.rows[0].net;
    for (var j = 0; j < out.rows.length; j++) {
      out.rows[j].vsDiy = round2(out.rows[j].net - out.diyNet);
    }
    // Hours of your own time that a 15% fee would pay for at your rate.
    out.hoursBreakEven = hourlyRate > 0 ? round2((recovered * 0.15) / hourlyRate) : null;
    return out;
  }

  /* ---------- calendar files ---------- */

  function icsEscape(s) {
    return String(s == null ? '' : s)
      .replace(/\\/g, '\\\\')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,')
      .replace(/\r?\n/g, '\\n');
  }

  /* RFC 5545 folds at 75 octets, not 75 characters: a line with an em dash or
   * an arrow uses three bytes for one character. Count bytes. */
  function utf8Len(s) {
    var n = 0;
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      n += c < 128 ? 1 : (c < 2048 ? 2 : (c >= 0xD800 && c <= 0xDBFF ? 2 : 3));
    }
    return n;
  }

  function icsFold(line) {
    if (utf8Len(line) <= 74) return line;
    var parts = [];
    var cur = '';
    var bytes = 0;
    for (var i = 0; i < line.length; i++) {
      var ch = line.charAt(i);
      var c = line.charCodeAt(i);
      var b = c < 128 ? 1 : (c < 2048 ? 2 : (c >= 0xD800 && c <= 0xDBFF ? 2 : 3));
      if (bytes + b > 74) {
        parts.push(cur);
        cur = ' ';
        bytes = 1;
      }
      cur += ch;
      bytes += b;
    }
    parts.push(cur);
    return parts.join('\r\n');
  }

  function icsDate(isoStr) { return isoStr.replace(/-/g, ''); }

  function eventLines(e) {
    var uid = e.uid || ('cw-' + e.dateISO + '-' + Math.random().toString(36).slice(2, 8));
    var lines = [];
    lines.push('BEGIN:VEVENT');
    lines.push('UID:' + icsEscape(uid));
    lines.push('DTSTAMP:' + e.stamp);
    lines.push('DTSTART;VALUE=DATE:' + icsDate(e.dateISO));
    lines.push('DTEND;VALUE=DATE:' + icsDate(addDays(e.dateISO, 1)));
    lines.push('SUMMARY:' + icsEscape(e.title));
    if (e.description) lines.push('DESCRIPTION:' + icsEscape(e.description));
    if (e.url) lines.push('URL:' + icsEscape(e.url));
    lines.push('TRANSP:TRANSPARENT');
    if (e.alarmDays) {
      lines.push('BEGIN:VALARM');
      lines.push('ACTION:DISPLAY');
      lines.push('DESCRIPTION:' + icsEscape(e.alarmText || e.title));
      lines.push('TRIGGER:-P' + e.alarmDays + 'D');
      lines.push('END:VALARM');
    }
    lines.push('END:VEVENT');
    return lines;
  }

  /**
   * buildICS([{ title, dateISO, description, alarmDays, alarmText, uid }], stampISO)
   */
  function buildICS(events, stampISO) {
    var stamp = (stampISO || new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z');
    var lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//ClaimWindow//FBA claim deadlines//EN',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'X-WR-CALNAME:ClaimWindow'
    ];
    for (var i = 0; i < events.length; i++) {
      var e = events[i];
      e.stamp = stamp;
      lines = lines.concat(eventLines(e));
    }
    lines.push('END:VCALENDAR');
    return lines.map(icsFold).join('\r\n') + '\r\n';
  }

  /* ---------- CSV ---------- */

  function csvCell(v) {
    var s = v == null ? '' : String(v);
    if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function toCSV(headers, rows) {
    var out = [headers.map(csvCell).join(',')];
    for (var i = 0; i < rows.length; i++) {
      out.push(headers.map(function (h) { return csvCell(rows[i][h]); }).join(','));
    }
    return out.join('\r\n') + '\r\n';
  }

  function parseCSV(text) {
    var rows = [], row = [], cell = '', inQuotes = false;
    var i = 0, s = String(text || '');
    while (i < s.length) {
      var ch = s[i];
      if (inQuotes) {
        if (ch === '"' && s[i + 1] === '"') { cell += '"'; i += 2; continue; }
        if (ch === '"') { inQuotes = false; i++; continue; }
        cell += ch; i++; continue;
      }
      if (ch === '"') { inQuotes = true; i++; continue; }
      if (ch === ',') { row.push(cell); cell = ''; i++; continue; }
      if (ch === '\r') { i++; continue; }
      if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; i++; continue; }
      cell += ch; i++;
    }
    if (cell.length > 0 || row.length > 0) { row.push(cell); rows.push(row); }
    rows = rows.filter(function (r) { return r.some(function (c) { return c.trim() !== ''; }); });
    if (!rows.length) return { headers: [], rows: [], objects: [] };
    var headers = rows[0].map(function (h) { return h.trim().toLowerCase().replace(/^"|"$/g, ''); });
    var objects = rows.slice(1).map(function (r) {
      var o = {};
      headers.forEach(function (h, idx) { o[h] = (r[idx] || '').trim(); });
      return o;
    });
    return { headers: headers, rows: rows.slice(1), objects: objects };
  }

  CW.calc = {
    DAY: DAY,
    round2: round2,
    parseISO: parseISO,
    iso: iso,
    addDays: addDays,
    addMonths: addMonths,
    diffDays: diffDays,
    fmtDate: fmtDate,
    todayISO: todayISO,
    priceBandId: priceBandId,
    dimWeightOz: dimWeightOz,
    lookupPrintedFee: lookupPrintedFee,
    isPeak: isPeak,
    surchargeFor: surchargeFor,
    computeFees: computeFees,
    getCase: getCase,
    deadline: deadline,
    reimbursement: reimbursement,
    serviceComparison: serviceComparison,
    buildICS: buildICS,
    utf8Len: utf8Len,
    toCSV: toCSV,
    parseCSV: parseCSV
  };
})(typeof window !== 'undefined' ? window : globalThis);
