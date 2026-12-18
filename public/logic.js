/* Deterministic assessment engine. All money maths lives here, never in the AI layer. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./data.js'));
  else root.CyberLogic = factory(root.CyberData);
})(typeof self !== 'undefined' ? self : this, function (Data) {
  const { DOMAINS, SIZING, WAVES, VENDORS, VENDOR_KEYWORDS, VENDOR_LABELS } = Data;

  const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
  const byId = (id) => DOMAINS.find((d) => d.id === id);
  const vendorById = (id) => VENDORS.find((v) => v.id === id) || null;

  function defaultState() {
    const domains = {}; const priceBook = {}; const vendorFactor = {};
    DOMAINS.forEach((d) => { domains[d.id] = { status: 'none', product: '', spend: 0, contractEnd: '', extra: '' }; priceBook[d.id] = d.price; });
    VENDORS.forEach((v) => { vendorFactor[v.id] = 1; });
    const sizing = {}; SIZING.forEach((s) => { sizing[s.key] = 0; });
    return {
      meta: { customer: '', mode: 'msp', currency: '£', preparedBy: '', date: new Date().toISOString().slice(0, 10) },
      sizing, domains,
      targets: { primary: 'paloalto', secondary: '' },
      assumptions: { renewalUplift: 5, adminFTEPerTool: 0.1, fteCost: 65000, dayRate: 900, partialRetain: 40, pmOverhead: 15,
        markup: 20, discount: 0, years: 3, teamSize: 2, adminAsCash: false },
      priceBook, vendorFactor,
      ai: { narrative: null, parsed: null }
    };
  }

  // Merge a loaded/saved state over defaults so new fields never break old saves.
  function normalise(saved) {
    const base = defaultState();
    if (!saved || typeof saved !== 'object') return base;
    const out = JSON.parse(JSON.stringify(base));
    ['meta', 'sizing', 'targets', 'assumptions', 'priceBook', 'vendorFactor'].forEach((k) => Object.assign(out[k], saved[k] || {}));
    DOMAINS.forEach((d) => Object.assign(out.domains[d.id], (saved.domains || {})[d.id] || {}));
    out.ai = Object.assign({ narrative: null, parsed: null }, saved.ai || {});
    return out;
  }

  // ---- vendor recognition ----
  function vendorKeyOf(product, domainId) {
    const t = String(product || '').trim().toLowerCase();
    if (!t) return 'unspecified:' + domainId;
    for (const [id, kws] of Object.entries(VENDOR_KEYWORDS)) {
      if (kws.some((k) => t.includes(k))) return id;
    }
    return 'other:' + t.split(/[\s/,-]+/)[0];
  }
  function vendorLabel(key) {
    if (!key) return '';
    const v = vendorById(key); if (v) return v.name;
    if (VENDOR_LABELS[key]) return VENDOR_LABELS[key];
    if (key.startsWith('unspecified:')) return 'Unspecified tool (' + (byId(key.split(':')[1]) || {}).name + ')';
    const raw = key.startsWith('other:') ? key.slice(6) : key;
    return raw.charAt(0).toUpperCase() + raw.slice(1);
  }

  function migDays(d, qty) { return Math.min(150, d.base + d.per * qty); }
  const isInPlace = (ds) => ds.status === 'inhouse' || ds.status === 'managed';

  // ---- main computation for one primary (+ optional secondary) vendor ----
  function compute(state, primaryId, secondaryId) {
    const A = state.assumptions;
    const primary = vendorById(primaryId); const secondary = secondaryId ? vendorById(secondaryId) : null;
    const disc = 1 - num(A.discount) / 100;
    const mk = state.meta.mode === 'msp' ? 1 + num(A.markup) / 100 : 1;
    const rows = [];
    DOMAINS.forEach((d) => {
      const ds = state.domains[d.id];
      if (ds.status === 'oos') return;
      const inPlace = isInPlace(ds);
      const spend = inPlace ? num(ds.spend) : 0;
      const qty = d.unit === 'flat' ? 1 : num(state.sizing[d.unit]);
      let map = primary.domains[d.id] || { level: 'none', product: '' }; let via = primary;
      if (map.level === 'none' && secondary) {
        const m2 = secondary.domains[d.id];
        if (m2 && m2.level !== 'none') { map = m2; via = secondary; }
      }
      const level = map.level;
      const cover = level === 'native' ? 1 : level === 'partial' ? (100 - num(A.partialRetain)) / 100 : 0;
      const unitPrice = num(state.priceBook[d.id]) * num(state.vendorFactor[via.id] === undefined ? 1 : state.vendorFactor[via.id]) * mk;
      const licenceFull = qty * unitPrice * disc;
      const curKey = inPlace ? vendorKeyOf(ds.product, d.id) : null;
      const aligned = inPlace && level !== 'none' && curKey === via.id;
      const row = { d, ds, inPlace, spend, qty, level, via, product: map.product, note: map.note, cover, unitPrice, licenceFull,
        curKey, aligned, action: '', targetCost: 0, retained: 0, uplift: 0, days: 0 };
      if (inPlace) {
        if (level === 'none') { row.action = 'retain'; row.retained = spend; }
        else if (aligned) { row.action = 'aligned'; row.retained = spend; }
        else if (level === 'native') { row.action = 'replace'; row.targetCost = licenceFull; row.days = migDays(d, qty); }
        else { row.action = 'replace-partial'; row.targetCost = licenceFull * cover; row.retained = spend * (1 - cover); row.days = migDays(d, qty); }
      } else if (level === 'none') { row.action = 'gap'; }
      else { row.action = 'add'; row.uplift = licenceFull * cover; row.days = migDays(d, qty) * 0.7; }
      rows.push(row);
    });

    const sum = (arr, f) => arr.reduce((a, r) => a + f(r), 0);
    const inPlaceRows = rows.filter((r) => r.inPlace);
    const currentSpend = sum(inPlaceRows, (r) => r.spend);
    const runLFL = sum(inPlaceRows, (r) => r.targetCost + r.retained);
    const upliftRun = sum(rows, (r) => r.uplift);

    const allCurrent = new Set(inPlaceRows.map((r) => r.curKey));
    const kept = new Set(inPlaceRows.filter((r) => r.action === 'retain' || r.action === 'aligned' || r.action === 'replace-partial').map((r) => r.curKey));
    const targetsUsed = new Set();
    rows.forEach((r) => { if (['replace', 'replace-partial', 'add', 'aligned'].includes(r.action)) targetsUsed.add(r.via.id); });
    const retired = [...allCurrent].filter((k) => !kept.has(k) && !targetsUsed.has(k));
    const afterSet = new Set([...kept, ...targetsUsed]);
    const vendorsBefore = allCurrent.size; const vendorsAfter = afterSet.size;

    const adminUnit = num(A.adminFTEPerTool) * num(A.fteCost);
    const adminBefore = vendorsBefore * adminUnit; const adminAfter = vendorsAfter * adminUnit;
    const adminCash = A.adminAsCash ? 1 : 0; // soft saving, only counted as cash if the user opts in
    const fteFreed = Math.max(0, vendorsBefore - vendorsAfter) * num(A.adminFTEPerTool);

    const dayRate = num(A.dayRate); const pm = 1 + num(A.pmOverhead) / 100;
    const daysReplace = sum(rows.filter((r) => r.action.startsWith('replace')), (r) => r.days);
    const daysAdd = sum(rows.filter((r) => r.action === 'add'), (r) => r.days);
    const migration = daysReplace * dayRate * pm; const deployUplift = daysAdd * dayRate * pm;

    const g = num(A.renewalUplift) / 100; const N = Math.max(1, Math.round(num(A.years) || 3));
    const series = { statusQuo: [], target: [], targetWithUplift: [] };
    for (let y = 0; y < N; y++) {
      const f = Math.pow(1 + g, y);
      series.statusQuo.push((currentSpend + adminBefore * adminCash) * f);
      series.target.push((runLFL + adminAfter * adminCash) * f);
      series.targetWithUplift.push((runLFL + upliftRun + adminAfter * adminCash) * f);
    }
    const tot = (a) => a.reduce((x, y) => x + y, 0);
    const statusQuoTotal = tot(series.statusQuo);
    const targetTotal = tot(series.target) + migration;
    const targetTotalUplift = tot(series.targetWithUplift) + migration + deployUplift;
    const netBenefit = statusQuoTotal - targetTotal;
    const roi = migration > 0 ? (netBenefit / migration) * 100 : null;
    const yr1Saving = series.statusQuo[0] - series.target[0];
    const paybackMonths = migration > 0 && yr1Saving > 0 ? migration / (yr1Saving / 12) : null;

    const scope = rows.length;
    const cov = sum(rows, (r) => (r.level === 'native' ? 1 : r.level === 'partial' ? 0.5 : 0));
    const coverageScore = scope ? (cov / scope) * 100 : 0;
    const inPlaceNow = rows.filter((r) => r.inPlace).length;
    const coverageBefore = scope ? (inPlaceNow / scope) * 100 : 0;
    const coverageAfter = scope ? (rows.filter((r) => r.inPlace || r.action === 'add').length / scope) * 100 : 0;

    const licenceTarget = sum(rows, (r) => r.targetCost + r.uplift);

    return {
      primary, secondary, rows, scope,
      counts: { native: rows.filter((r) => r.level === 'native').length, partial: rows.filter((r) => r.level === 'partial').length,
        none: rows.filter((r) => r.level === 'none').length },
      currentSpend, runLFL, upliftRun, vendorsBefore, vendorsAfter, retired, allCurrent: [...allCurrent],
      adminBefore, adminAfter, fteFreed, adminAsCash: !!A.adminAsCash,
      daysReplace, daysAdd, migration, deployUplift, series, statusQuoTotal, targetTotal, targetTotalUplift,
      netBenefit, netBenefitUplift: statusQuoTotal - targetTotalUplift, roi, paybackMonths, yr1Saving, years: N,
      coverageScore, coverageBefore, coverageAfter, licenceTarget,
      msp: { customerPrice: licenceTarget, cost: licenceTarget / mk, margin: licenceTarget - licenceTarget / mk }
    };
  }

  function compareAll(state) {
    return VENDORS.map((v) => ({ vendor: v, c: compute(state, v.id, '') })).sort((a, b) => b.c.coverageScore - a.c.coverageScore);
  }

  // ---- findings ----
  function monthsUntil(dateStr, fromStr) {
    if (!dateStr) return null;
    const a = new Date(fromStr || Date.now()); const b = new Date(dateStr);
    if (isNaN(a) || isNaN(b)) return null;
    return (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth()) + (b.getDate() - a.getDate()) / 30;
  }

  function findings(state, c) {
    const out = []; const add = (sev, title, detail) => out.push({ sev, title, detail });
    const st = (id) => state.domains[id].status; const inP = (id) => isInPlace(state.domains[id]);
    const inScope = (id) => st(id) !== 'oos';

    // Data quality
    for (const r of c.rows) {
      if (r.inPlace && r.spend === 0) add('info', 'Spend missing: ' + r.d.name, 'No annual spend entered, so savings for this domain are understated.');
      if (r.level !== 'none' && r.d.unit !== 'flat' && r.qty === 0)
        add('info', 'Sizing missing: ' + r.d.name, 'Quantity for "' + r.d.unitLabel + '" is zero, so the target licence cost shows as zero.');
    }
    // Control gaps and dependencies
    if (inScope('edr') && !inP('edr')) add('high', 'No endpoint detection and response', 'Endpoints are in scope but not covered by EDR/XDR. This is the highest-value gap to close first.');
    if (inP('siem') && !inP('soc') && !inP('mdr')) add('high', 'SIEM with nobody watching it', 'A SIEM is in place with no SOC or mDR service. Alerts are unlikely to be triaged outside business hours.');
    if (inP('edr') && !inP('mdr') && !inP('soc')) add('medium', 'EDR without 24x7 response', 'Endpoint alerts depend on internal staff. Consider mDR or a SOC service.');
    if (inP('soar') && !inP('siem') && !inP('edr')) add('medium', 'SOAR with little to automate', 'SOAR is in place without a SIEM or EDR feeding it detections.');
    if (inScope('sse') && !inP('sse')) add('medium', 'No SSE for remote and cloud access', 'No secure web gateway, ZTNA or CASB in place. Remote and SaaS access is likely hair-pinned through legacy VPN or uncontrolled.');
    if (inScope('iam') && !inP('iam')) add('high', 'No identity security layer', 'No IAM/MFA/PAM tooling recorded. Identity is the most common attack path.');
    if (inScope('email') && !inP('email')) add('medium', 'No dedicated email security', 'Phishing is the most common initial access route and no email security is recorded.');
    if (inScope('ai_sec') && !inP('ai_sec') && inP('agentic_soc')) add('medium', 'AI agents in use, AI security absent', 'Agentic tooling is deployed without runtime protection or agent identity controls.');
    if (inP('ngfw') && inP('sdwan') && state.domains.ngfw.product && state.domains.sdwan.product &&
        vendorKeyOf(state.domains.ngfw.product, 'ngfw') !== vendorKeyOf(state.domains.sdwan.product, 'sdwan'))
      add('info', 'Firewall and SD-WAN from different vendors', 'Separate policy planes for branch security and WAN. A single-platform design could merge them.');

    // Overlaps from imports or manual notes
    c.rows.forEach((r) => {
      const extra = String(r.ds.extra || '').split(/[;\n]+/).map((s) => s.trim()).filter(Boolean);
      if (extra.length) add('medium', 'Overlapping tools: ' + r.d.name, 'More than one tool recorded: ' + [r.ds.product].concat(extra).filter(Boolean).join(', ') + '. Rationalisation candidate.');
    });

    // Renewal windows
    c.rows.forEach((r) => {
      const m = monthsUntil(r.ds.contractEnd, state.meta.date);
      if (m !== null && r.inPlace && m <= 12) {
        const when = m < 0 ? 'already ended or rolling' : m <= 6 ? 'within 6 months' : 'within 12 months';
        add(m <= 6 ? 'high' : 'info', 'Renewal ' + when + ': ' + r.d.name, (r.ds.product || 'Current tool') + ' contract ends ' + r.ds.contractEnd + '. ' + (m <= 6 ? 'Use as the trigger for this domain\'s migration, or negotiate a short extension.' : 'Plan the decision before the notice window.'));
      }
    });

    // Consolidation headline
    if (c.vendorsBefore > 0) add('info', 'Vendor sprawl', 'Current estate: ' + c.vendorsBefore + ' security vendors/tools across in-place domains. Target scenario: ' + c.vendorsAfter + '.');
    const gaps = c.rows.filter((r) => r.action === 'gap');
    if (gaps.length) add('medium', 'Gaps the selected vendor(s) cannot fill', gaps.map((r) => r.d.name).join(', ') + '. These need a best-of-breed or partner tool.');
    const partial = c.rows.filter((r) => r.action === 'replace-partial');
    if (partial.length) add('info', 'Partial replacements', partial.map((r) => r.d.name).join(', ') + '. Part of the existing tool is retained (' + state.assumptions.partialRetain + '% of current spend assumed).');
    const order = { high: 0, medium: 1, info: 2 };
    return out.sort((a, b) => order[a.sev] - order[b.sev]);
  }

  // ---- roadmap ----
  function roadmap(state, c) {
    const A = state.assumptions; const team = Math.max(1, num(A.teamSize));
    const waves = {};
    c.rows.filter((r) => r.days > 0).forEach((r) => {
      let w = r.d.wave; let renewal = false;
      const m = monthsUntil(r.ds.contractEnd, state.meta.date);
      if (r.inPlace && m !== null && m <= 6) { w = 1; renewal = true; }
      (waves[w] = waves[w] || { n: w, name: WAVES[w], rows: [], days: 0 });
      waves[w].rows.push({ r, renewal }); waves[w].days += r.days;
    });
    let cursor = 2; // weeks 1-2: mobilise and discovery
    const list = Object.values(waves).sort((a, b) => a.n - b.n).map((w) => {
      w.weeks = Math.max(2, Math.ceil(w.days / (5 * team)));
      w.start = cursor + 1; w.end = cursor + w.weeks; cursor = w.end; return w;
    });
    return { mobiliseWeeks: 2, waves: list, totalWeeks: cursor, unaddressed: c.rows.filter((r) => r.action === 'gap' || r.action === 'retain') };
  }

  // ---- BoM / quote ----
  function bomRows(state, c) {
    const lines = [];
    c.rows.forEach((r) => {
      if (!(r.action === 'replace' || r.action === 'replace-partial' || r.action === 'add')) return;
      const annual = r.targetCost + r.uplift;
      lines.push({ domain: r.d.name, vendor: r.via.name, product: r.product, basis: r.d.unitLabel, qty: r.qty,
        unitPrice: r.unitPrice, coverPct: Math.round(r.cover * 100), annual, kind: r.action === 'add' ? 'New capability' : 'Replacement' });
    });
    const services = [
      { label: 'Migration and onboarding (replacements)', days: c.daysReplace, cost: c.migration },
      { label: 'Deployment of new capabilities', days: c.daysAdd, cost: c.deployUplift }
    ];
    const licenceTotal = lines.reduce((a, l) => a + l.annual, 0);
    return { lines, services, licenceTotal, servicesTotal: c.migration + c.deployUplift };
  }

  // ---- privacy: redact before anything leaves the browser ----
  function redact(text) {
    return String(text)
      .replace(/\b(?:\d{1,3}\.){3}\d{1,3}(?:\/\d{1,2})?\b/g, '[IP]')
      .replace(/\b(?:[0-9a-f]{1,4}:){2,7}[0-9a-f]{1,4}\b/gi, '[IPV6]')
      .replace(/\b[\w.+-]+@[\w-]+(?:\.[\w-]+)+\b/g, '[EMAIL]')
      .replace(/\b(?:[0-9a-f]{2}[:-]){5}[0-9a-f]{2}\b/gi, '[MAC]')
      .replace(/((?:password|passwd|secret|token|api[_-]?key|psk|pre-shared-key|community|private[_-]?key)\s*[:=]\s*)\S+/gi, '$1[REDACTED]')
      .replace(/\b[A-Za-z0-9+/=_-]{40,}\b/g, '[REDACTED]');
  }

  // ---- compact payload for the AI narrative (no raw customer data) ----
  function narrativePayload(state, c, rm, finds) {
    const fmt = (n) => Math.round(n);
    return {
      customer: state.meta.customer || 'the customer', mode: state.meta.mode, currency: state.meta.currency,
      primaryVendor: c.primary.name, secondaryVendor: c.secondary ? c.secondary.name : null,
      sizing: state.sizing,
      domains: c.rows.map((r) => ({ id: r.d.id, name: r.d.name, status: r.ds.status, currentProduct: r.ds.product || null, currentSpend: fmt(r.spend),
        targetProduct: r.product || null, targetVendor: r.level === 'none' ? null : r.via.name, capability: r.level, action: r.action, note: r.note || null })),
      totals: { currentAnnualSpend: fmt(c.currentSpend), likeForLikeTargetRun: fmt(c.runLFL), coverageUpliftRun: fmt(c.upliftRun),
        vendorsBefore: c.vendorsBefore, vendorsAfter: c.vendorsAfter, migrationCost: fmt(c.migration),
        netCashBenefitOverYears: fmt(c.netBenefit), years: c.years, roiPercent: c.roi === null ? null : Math.round(c.roi),
        paybackMonths: c.paybackMonths === null ? null : Math.round(c.paybackMonths),
        coverageBeforePct: Math.round(c.coverageBefore), coverageAfterPct: Math.round(c.coverageAfter) },
      findings: finds.slice(0, 12).map((f) => ({ severity: f.sev, title: f.title, detail: f.detail })),
      waves: rm.waves.map((w) => ({ wave: w.n, name: w.name, weeks: w.weeks, domains: w.rows.map((x) => x.r.d.name) }))
    };
  }

  return { defaultState, normalise, compute, compareAll, findings, roadmap, bomRows, redact, narrativePayload,
    vendorKeyOf, vendorLabel, vendorById, byId, num, monthsUntil, isInPlace };
});
