/* ClaimWindow engine tests.
 * Runs without a browser: `python3 tests/run_tests.py` (uses the quickjs
 * package) or open tests/engine-tests.html.
 * Every expected value below was worked out by hand from Amazon's published
 * rate card; the comment on each test says which figure it pins down.
 */
(function (root) {
  'use strict';
  var results = [];

  function eq(name, actual, expected, tol) {
    var ok;
    if (typeof expected === 'number' && typeof actual === 'number' && tol) {
      ok = Math.abs(actual - expected) <= tol;
    } else {
      ok = actual === expected;
    }
    results.push({ name: name, pass: !!ok, actual: actual, expected: expected });
    return ok;
  }

  function ok(name, cond, detail) {
    results.push({ name: name, pass: !!cond, actual: detail === undefined ? !!cond : detail, expected: true });
    return !!cond;
  }

  function run() {
    results = [];
    var C = root.CW.calc;

    /* ---- tiny helpers ---- */
    eq('format date', C.fmtDate('2026-12-02'), 'Dec 2, 2026');
    eq('parse rejects Feb 30', C.parseISO('2026-02-30'), null);
    eq('parse rejects junk', C.parseISO('12/02/2026'), null);
    eq('add days across month', C.addDays('2026-11-25', 10), '2026-12-05');
    eq('add days across year', C.addDays('2026-12-31', 1), '2027-01-01');
    eq('add months clamps to month end', C.addMonths('2026-08-31', 1), '2026-09-30');
    eq('add months across year', C.addMonths('2026-06-15', 18), '2027-12-15');
    eq('diff days', C.diffDays('2026-11-02', '2026-12-02'), 30);
    eq('diff days negative', C.diffDays('2026-12-02', '2026-11-02'), -30);

    /* ---- price bands: both $10 and $50 are in the middle band ---- */
    eq('band under 10', C.priceBandId(9.99), 'low');
    eq('band at 10', C.priceBandId(10), 'mid');
    eq('band at 50', C.priceBandId(50), 'mid');
    eq('band above 50', C.priceBandId(50.01), 'high');

    /* ---- the two worked examples every rate-card article repeats ---- */
    var f1 = C.computeFees({
      tier: 'largeStandard', weightOz: 16, price: 24.99,
      shipDate: '2026-06-01', referralPct: 15, unitCost: 5, unitsPerMonth: 1000
    });
    eq('1 lb large standard, printed fee', f1.printedFee, 4.60, 0.001);
    eq('1 lb large standard, surcharge', f1.surcharge, 0.16, 0.001);
    eq('1 lb large standard, true fee', f1.trueFee, 4.76, 0.001);
    eq('1 lb large standard, referral 15%', f1.referral, 3.75, 0.001);
    eq('1 lb large standard, payout', f1.payout, 16.48, 0.001);
    eq('annual surcharge at 1,000 units/mo', f1.annualSurcharge, 1920, 0.01);
    eq('not peak in June', f1.peak, false);

    var f2 = C.computeFees({
      tier: 'largeStandard', weightOz: 16, price: 24.99, shipDate: '2026-12-03'
    });
    eq('same unit in peak, printed fee', f2.printedFee, 4.89, 0.001);
    eq('same unit in peak, true fee', f2.trueFee, 5.06, 0.001);
    eq('peak uplift vs non-peak true fee', f2.peakUplift, 0.30, 0.001);

    /* ---- peak window boundaries: the fee applies to the ship date ---- */
    eq('Oct 14 is not peak', C.computeFees({ tier: 'largeStandard', weightOz: 16, price: 24.99, shipDate: '2026-10-14' }).peak, false);
    eq('Oct 15 is peak', C.computeFees({ tier: 'largeStandard', weightOz: 16, price: 24.99, shipDate: '2026-10-15' }).peak, true);
    eq('Jan 14 is peak', C.computeFees({ tier: 'largeStandard', weightOz: 16, price: 24.99, shipDate: '2027-01-14' }).peak, true);
    var jan15 = C.computeFees({ tier: 'largeStandard', weightOz: 16, price: 24.99, shipDate: '2027-01-15' });
    eq('Jan 15 leaves peak', jan15.peak, false);
    ok('Jan 15 warns about the 2027 card', jan15.warnings.join(' ').indexOf('2027 rate card') >= 0);

    /* ---- surcharge start date ---- */
    eq('no surcharge before Apr 17', C.computeFees({ tier: 'largeStandard', weightOz: 16, price: 24.99, shipDate: '2026-04-16' }).surcharge, 0);
    eq('surcharge on Apr 17', C.computeFees({ tier: 'largeStandard', weightOz: 16, price: 24.99, shipDate: '2026-04-17' }).surcharge, 0.16, 0.001);

    /* ---- weight band boundaries ---- */
    eq('small standard 2 oz', C.computeFees({ tier: 'smallStandard', weightOz: 2, price: 15, shipDate: '2026-06-01' }).printedFee, 3.32, 0.001);
    eq('small standard 2.1 oz moves up a band', C.computeFees({ tier: 'smallStandard', weightOz: 2.1, price: 15, shipDate: '2026-06-01' }).printedFee, 3.42, 0.001);
    eq('small standard 16 oz is the last row', C.computeFees({ tier: 'smallStandard', weightOz: 16, price: 15, shipDate: '2026-06-01' }).printedFee, 3.96, 0.001);
    var heavySmall = C.computeFees({ tier: 'smallStandard', weightOz: 17, price: 15, shipDate: '2026-06-01' });
    eq('small standard over 1 lb is an error', heavySmall.ok, false);

    eq('large standard 3 lb', C.computeFees({ tier: 'largeStandard', weightOz: 48, price: 15, shipDate: '2026-06-01' }).printedFee, 6.67, 0.001);
    eq('3 lb + 0.1 oz moves to the 3+ lb base', C.computeFees({ tier: 'largeStandard', weightOz: 48.1, price: 15, shipDate: '2026-06-01' }).printedFee, 7.05, 0.001);
    eq('52 oz is the base plus one step', C.computeFees({ tier: 'largeStandard', weightOz: 52, price: 15, shipDate: '2026-06-01' }).printedFee, 7.05, 0.001);
    eq('52.1 oz is two steps', C.computeFees({ tier: 'largeStandard', weightOz: 52.1, price: 15, shipDate: '2026-06-01' }).printedFee, 7.13, 0.001);
    var fourLb = C.computeFees({ tier: 'largeStandard', weightOz: 64.48, price: 24.99, shipDate: '2026-06-01' });
    eq('Amazon\u2019s own 4.03 lb row: printed $7.37', fourLb.printedFee, 7.37, 0.001);
    eq('Amazon\u2019s own 4.03 lb row: $7.63 with the surcharge', fourLb.trueFee, 7.63, 0.001);

    /* ---- dimensional weight ---- */
    var dim = C.dimWeightOz(12, 10, 6);
    eq('dim weight of 12x10x6 in', dim, 82.88, 0.01);
    var dimFees = C.computeFees({
      tier: 'largeStandard', weightOz: 10, price: 30, shipDate: '2026-06-01',
      dims: { l: 12, w: 10, h: 6 }
    });
    eq('billable weight uses the box', C.round2(dimFees.billableOz), 82.88, 0.01);
    eq('dim weight fee: 6.97 base + 9 steps', dimFees.printedFee, 7.69, 0.001);    ok('dim weight is flagged', dimFees.dimApplied);
    ok('small standard ignores dimensions', C.computeFees({
      tier: 'smallStandard', weightOz: 2, price: 30, shipDate: '2026-06-01', dims: { l: 12, w: 10, h: 6 }
    }).billableOz === 2);

    /* ---- referral floor, price errors ---- */
    var cheap = C.computeFees({ tier: 'smallStandard', weightOz: 2, price: 1, shipDate: '2026-06-01' });
    eq('referral is never under $0.30', cheap.referral, 0.30, 0.001);
    ok('referral floor is flagged', cheap.referralMin);
    eq('price 0 is rejected', C.computeFees({ tier: 'smallStandard', weightOz: 2, price: 0, shipDate: '2026-06-01' }).ok, false);
    eq('weight 0 is rejected', C.computeFees({ tier: 'smallStandard', weightOz: 0, price: 10, shipDate: '2026-06-01' }).ok, false);
    eq('bad date is rejected', C.computeFees({ tier: 'smallStandard', weightOz: 2, price: 10, shipDate: '2026-13-01' }).ok, false);

    /* ---- manual fee, other marketplaces ---- */
    var eu = C.computeFees({ marketplace: 'EU', manualPrintedFee: 10, price: 40, shipDate: '2026-12-03' });
    eq('EU surcharge is 1.5%', eu.surchargeRate, 0.015);
    eq('EU true fee on a 10.00 printed fee', eu.trueFee, 10.15, 0.001);
    ok('EU result warns that the table is US', eu.warnings.join(' ').indexOf('US card') >= 0);

    /* ---- claim windows ---- */
    var d1 = C.deadline({ caseId: 'inbound', startISO: '2026-11-02', todayISO: '2026-12-03' });
    eq('inbound opens on day 14', d1.open, '2026-11-16');
    eq('inbound closes on day 30', d1.close, '2026-12-02');
    eq('inbound example is closed the day after', d1.state, 'closed');
    eq('closed one day ago', d1.daysSinceClose, 1);
    eq('inbound window is 16 days', d1.windowDays, 16);
    eq('60-day fallback still open', d1.alt[0].state, 'open');
    eq('9-month fallback date', d1.alt[1].close, '2027-08-02');

    var d2 = C.deadline({ caseId: 'inbound', startISO: '2026-11-25', todayISO: '2026-12-03' });
    eq('inbound not open yet', d2.state, 'not-open');
    eq('opens in 6 days', d2.daysToOpen, 6);
    eq('closes Dec 25', d2.close, '2026-12-25');

    var d3 = C.deadline({ caseId: 'inbound', startISO: '2026-11-15', todayISO: '2026-12-03' });
    eq('inbound open with 12 days left', d3.daysToClose, 12);
    eq('inbound state is open', d3.state, 'open');

    eq('last day says so', C.deadline({ caseId: 'fc', startISO: '2026-10-04', todayISO: '2026-12-03' }).headline, 'Last day today');
    eq('return window opens day 60', C.deadline({ caseId: 'returns', startISO: '2026-11-01', todayISO: '2026-11-15' }).open, '2026-12-31');
    eq('return window closes day 120', C.deadline({ caseId: 'returns', startISO: '2026-11-01', todayISO: '2026-11-15' }).close, '2027-03-01');
    eq('return window is not open on day 15', C.deadline({ caseId: 'returns', startISO: '2026-11-01', todayISO: '2026-11-15' }).state, 'not-open');
    eq('removal lost opens day 15', C.deadline({ caseId: 'removal-lost', startISO: '2026-10-01', todayISO: '2026-10-01' }).open, '2026-10-16');
    eq('removal lost closes day 75', C.deadline({ caseId: 'removal-lost', startISO: '2026-10-01', todayISO: '2026-10-01' }).close, '2026-12-15');
    eq('itemized fee error closes day 90', C.deadline({ caseId: 'fee-error', startISO: '2026-06-15', todayISO: '2026-06-15' }).close, '2026-09-13');
    eq('non-itemized fee error closes in 18 months',
      C.deadline({ caseId: 'fee-error', variantId: 'nonitemized', startISO: '2026-06-15', todayISO: '2026-06-15' }).close, '2027-12-15');
    eq('valuation dispute closes day 60', C.deadline({ caseId: 'valuation', startISO: '2026-10-20', todayISO: '2026-10-20' }).close, '2026-12-19');
    eq('bad start date is rejected', C.deadline({ caseId: 'fc', startISO: 'nope', todayISO: '2026-12-03' }).ok, false);
    eq('unknown case is rejected', C.deadline({ caseId: 'zzz', startISO: '2026-10-01', todayISO: '2026-12-03' }).ok, false);

    /* ---- every case carries what the page needs ---- */
    var allOk = true, missing = [];
    root.CW.claimWindows.cases.forEach(function (c) {
      if (!c.label || !c.startLabel || !c.sources.length || !c.steps.length || !c.where || c.closeDay === undefined) {
        allOk = false; missing.push(c.id);
      }
    });
    ok('all 7 cases are complete', allOk, missing.join(','));
    eq('there are 7 cases', root.CW.claimWindows.cases.length, 7);

    /* ---- reimbursement valuation ---- */
    var r1 = C.reimbursement({ units: 10, cost: 12, price: 50, referralPct: 15, fulfillmentFee: 4.76 });
    eq('cost basis per unit', r1.perUnit, 12);
    eq('cost basis total', r1.reimbursement, 120);
    eq('sale basis per unit after fees', r1.saleBasisPerUnit, 37.74, 0.001);
    eq('the gap sellers expect and get', r1.gapTotal, 257.40, 0.001);

    var r2 = C.reimbursement({ units: 2, cost: 6000, price: 9000, referralPct: 15 });
    eq('per-unit cap applied', r2.perUnit, 5000);
    eq('capped total', r2.reimbursement, 10000);
    ok('cap warns about insurance', r2.warnings.join(' ').indexOf('$5,000') >= 0);

    var r3 = C.reimbursement({ units: 5, cost: 0, price: 20 });
    ok('zero cost warns about the estimate', r3.warnings.join(' ').indexOf('estimate') >= 0);
    eq('zero units rejected', C.reimbursement({ units: 0, cost: 5, price: 20 }).ok, false);

    var r4 = C.reimbursement({ units: 1, cost: 8, price: 40, referralPct: 15, fulfillmentFee: 5, basis: 'post' });
    eq('post-order claim uses the refund value', r4.perUnit, 34, 0.001);

    /* ---- DIY vs service ---- */
    var s1 = C.serviceComparison({ recovered: 10000, hours: 8, hourlyRate: 50 });
    eq('DIY net after your time', s1.diyNet, 9600);
    eq('five options including DIY', s1.rows.length, 5);
    eq('Refunzo 15%', s1.rows[1].fee, 1500);
    eq('GETIDA 25% after the $400 allowance', s1.rows[2].fee, 2400);
    eq('Helium 10 15%', s1.rows[3].fee, 1500);
    eq('TrueOps 10%', s1.rows[4].fee, 1000);
    eq('DIY row has no commission', s1.rows[0].fee, 0);

    var s2 = C.serviceComparison({ recovered: 50000, hours: 0, hourlyRate: 0 });
    eq('Refunzo cap holds at $5,000', s2.rows[1].fee, 5000);
    ok('cap is flagged', s2.rows[1].capApplied);
    eq('effective rate after the cap', s2.rows[1].effectiveRate, 10);
    eq('GETIDA keeps scaling', s2.rows[2].fee, 12400);
    eq('zero recovery rejected', C.serviceComparison({ recovered: 0 }).ok, false);

    /* ---- calendar file ---- */
    var ics = C.buildICS([{
      title: 'FBA claim deadline: missing from inbound',
      dateISO: '2026-12-02',
      description: 'Contents tab, 30 days from receipt; last day to file.',
      alarmDays: 3,
      uid: 'test-1'
    }], '2026-12-03T00:00:00Z');
    ok('ics has a calendar', ics.indexOf('BEGIN:VCALENDAR') === 0);
    ok('ics has the deadline as an all-day date', ics.indexOf('DTSTART;VALUE=DATE:20261202') >= 0);
    ok('ics ends the day after', ics.indexOf('DTEND;VALUE=DATE:20261203') >= 0);
    ok('ics has a three-day alarm', ics.indexOf('TRIGGER:-P3D') >= 0);
    ok('ics ends with a newline', /\r\n$/.test(ics));
    var longest = 0;
    ics.split('\r\n').forEach(function (l) { if (C.utf8Len(l) > longest) longest = C.utf8Len(l); });
    ok('ics lines are folded under 76 octets', longest <= 75, longest);

    var icsEsc = C.buildICS([{ title: 'A, B; C', dateISO: '2026-12-02' }], '2026-12-03T00:00:00Z');
    ok('commas and semicolons are escaped', icsEsc.indexOf('SUMMARY:A\\, B\\; C') >= 0);

    var wide = C.buildICS([{
      title: 'Shipment \u2014 ' + new Array(40).join('long '),
      dateISO: '2026-12-02',
      description: 'Seller Central \u2192 Inventory \u2192 Shipments \u2192 Contents tab, '
    }], '2026-12-03T00:00:00Z');
    var wideMax = 0;
    wide.split('\r\n').forEach(function (l) { if (C.utf8Len(l) > wideMax) wideMax = C.utf8Len(l); });
    ok('multi-byte calendar lines still fold under 76 octets', wideMax <= 75, wideMax);

    /* ---- CSV ---- */
    var csv = C.toCSV(['name', 'note'], [{ name: 'Box, one', note: 'say "hi"' }]);
    ok('csv quotes commas and quotes', csv.indexOf('"Box, one","say ""hi"""') >= 0);
    var parsed = C.parseCSV(csv);
    eq('csv round trip keeps the name', parsed.objects[0].name, 'Box, one');
    eq('csv round trip keeps the note', parsed.objects[0].note, 'say "hi"');
    eq('csv ignores blank lines', C.parseCSV('\n\n').objects.length, 0);

    /* ---- data file integrity ---- */
    var data = root.CW.fees2026;
    var sameBands = data.nonpeak.smallStandard.length === data.peak.smallStandard.length &&
      data.nonpeak.largeStandard.length === data.peak.largeStandard.length;
    ok('both cards have the same rows', sameBands, data.nonpeak.largeStandard.length + '/' + data.peak.largeStandard.length);
    var rising = true;
    for (var i = 0; i < data.peak.largeStandard.length; i++) {
      if (data.peak.largeStandard[i].mid < data.nonpeak.largeStandard[i].mid) rising = false;
    }
    ok('peak is never cheaper than non-peak', rising);
    ok('every fee has all three price bands', data.nonpeak.largeStandard.every(function (r) {
      return typeof r.low === 'number' && typeof r.mid === 'number' && typeof r.high === 'number';
    }));

    var passed = results.filter(function (r) { return r.pass; }).length;
    return {
      total: results.length,
      passed: passed,
      failed: results.length - passed,
      results: results
    };
  }

  root.CW_TESTS = { run: run };
})(typeof window !== 'undefined' ? window : globalThis);
