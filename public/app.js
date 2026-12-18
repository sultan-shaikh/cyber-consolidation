(function () {
  'use strict';
  const D = window.CyberData, L = window.CyberLogic;
  const STORE = 'cyber-consolidation-v1', CODE_KEY = 'cyber-ai-code';
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const arr = (x) => (Array.isArray(x) ? x : []);

  function load() { try { const t = localStorage.getItem(STORE); if (t) return L.normalise(JSON.parse(t)); } catch (e) { /* storage blocked */ } return L.defaultState(); }
  function save() { try { localStorage.setItem(STORE, JSON.stringify(state)); } catch (e) { /* ignore */ } }

  let state = load();
  const ui = { step: 'setup', tab: 'findings', report: false, importText: '', redact: true, preview: false, parsed: null, busy: {}, err: {}, flash: '' };

  const STEPS = [['setup', '1. Setup'], ['import', '2. Import (optional)'], ['estate', '3. Estate'], ['target', '4. Target'], ['assumptions', '5. Assumptions'], ['results', '6. Results']];
  const TABS = [['findings', 'Findings'], ['architecture', 'Target architecture'], ['business', 'Business case'], ['roadmap', 'Migration roadmap'], ['bom', 'BoM and quote']];
  const STATUS = [['none', 'Not in place'], ['inhouse', 'In place (in-house)'], ['managed', 'In place (managed by partner)'], ['oos', 'Out of scope']];

  // ---------- formatting ----------
  const money = (n) => { const v = Math.round(n || 0); return (v < 0 ? '-' : '') + (state.meta.currency || '£') + Math.abs(v).toLocaleString('en-GB'); };
  const pct = (n) => Math.round(n || 0) + '%';
  const sel = (opts, cur) => opts.map(([v, l]) => `<option value="${esc(v)}"${String(cur) === String(v) ? ' selected' : ''}>${esc(l)}</option>`).join('');
  const getPath = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
  function setPath(o, p, v) { const ks = p.split('.'); const last = ks.pop(); const t = ks.reduce((a, k) => (a[k] = a[k] || {}), o); t[last] = v; }
  const field = (label, path, opts) => {
    opts = opts || {}; const v = getPath(state, path);
    return `<label class="f">${esc(label)}<input ${opts.type ? 'type="' + opts.type + '"' : ''} ${opts.num ? 'data-num="1" type="number" min="0" step="' + (opts.step || 'any') + '"' : ''} data-bind="${path}" value="${esc(v)}" ${opts.list ? 'list="' + opts.list + '"' : ''} ${opts.ph ? 'placeholder="' + esc(opts.ph) + '"' : ''}></label>`;
  };

  // ---------- steps ----------
  function stepSetup() {
    const m = state.meta;
    return `<div class="card"><h2>Customer and mode</h2>
      <div class="grid g3">
        ${field('Customer name', 'meta.customer')}${field('Prepared by', 'meta.preparedBy')}${field('Assessment date', 'meta.date', { type: 'date' })}
        <label class="f">Mode<select data-bind="meta.mode" data-rerender>${sel([['msp', 'MSP / reseller presales'], ['enterprise', 'Enterprise self-assessment']], m.mode)}</select></label>
        <label class="f">Currency<select data-bind="meta.currency" data-rerender>${sel([['£', '£ GBP'], ['$', '$ USD'], ['€', '€ EUR']], m.currency)}</select></label>
      </div>
      <p class="note mt">${m.mode === 'msp'
        ? 'MSP mode: the price book holds your cost price. The markup you set in Assumptions is applied to give the customer price, and the on-screen view shows your margin. Margin is hidden in the printable report.'
        : 'Enterprise mode: the price book holds the price you expect to pay. No markup or margin is applied.'}</p></div>
      <div class="card"><h2>Sizing</h2><p class="mute small">Drives target licence quantities and migration effort. Rough numbers are fine for a first pass.</p>
      <div class="grid g4">${D.SIZING.map((s) => field(s.label, 'sizing.' + s.key, { num: 1 })).join('')}</div></div>
      ${nav(null, 'import')}`;
  }

  function stepImport() {
    const p = ui.parsed;
    const redactedPreview = ui.preview ? L.redact(ui.importText || '').slice(0, 2500) : '';
    return `<div class="card"><h2>Import current-estate data (optional)</h2>
      <p class="mute small">Paste or upload a tool inventory, CMDB export, licence list, config summary or notes. Gemini extracts the security tools and sizing it can see. You review everything before it is applied.</p>
      <div class="note warn">Do not paste secrets. With redaction on, IPs, emails, MACs, password/key/PSK values and long tokens are masked in your browser before anything is sent. Hostnames and free-text names are not masked, so check the preview.</div>
      <textarea data-importtext placeholder="Paste text, CSV or JSON here...">${esc(ui.importText)}</textarea>
      <div class="row mt">
        <input type="file" data-file="import" accept=".txt,.csv,.json,.conf,.cfg,.log,.xml,.yml,.yaml,.md,.tsv" style="width:auto">
        <label class="row small"><input type="checkbox" data-redact ${ui.redact ? 'checked' : ''} style="width:auto"> Redact before sending</label>
        <button class="btn ghost sm" data-act="preview">${ui.preview ? 'Hide' : 'Preview'} redacted text</button>
        <button class="btn" data-act="parse" ${ui.busy.parse ? 'disabled' : ''}>${ui.busy.parse ? 'Analysing...' : 'Analyse with Gemini'}</button>
      </div>
      ${ui.err.parse ? `<div class="note bad mt">${esc(ui.err.parse)}</div>` : ''}
      ${ui.preview ? `<pre class="small" style="white-space:pre-wrap;background:#fafbfc;padding:.7rem;border-radius:8px;border:1px solid var(--line)">${esc(redactedPreview) || 'Nothing to preview.'}</pre>` : ''}
    </div>
    ${p ? parsedCard(p) : ''}
    ${nav('setup', 'estate')}`;
  }

  function parsedCard(p) {
    const sz = Object.entries(p.sizing || {}).filter(([, v]) => Number(v) > 0);
    return `<div class="card"><h2>Detected</h2>
      ${p.notes ? `<p class="mute small">${esc(p.notes)}</p>` : ''}
      ${p.tools.length ? `<div class="tablewrap"><table><thead><tr><th></th><th>Domain</th><th>Product</th><th>Vendor</th><th class="num">Count</th><th>Evidence</th><th>Confidence</th></tr></thead><tbody>
      ${p.tools.map((t, i) => `<tr><td><input type="checkbox" data-parsedsel="${i}" ${t.sel ? 'checked' : ''} style="width:auto"></td><td>${esc((L.byId(t.domain) || {}).name)}</td><td>${esc(t.product)}</td><td>${esc(t.vendor)}</td><td class="num">${esc(t.count == null ? '' : t.count)}</td><td class="small">${esc(t.evidence)}</td><td>${esc(t.confidence)}</td></tr>`).join('')}
      </tbody></table></div>` : '<p class="mute">No security tools were detected in the text.</p>'}
      ${sz.length ? `<p class="small mt"><b>Sizing found:</b> ${sz.map(([k, v]) => esc(k) + ' = ' + esc(v)).join(', ')} (applied only where the current value is zero).</p>` : ''}
      <div class="row mt"><button class="btn" data-act="applyParsed">Apply selected to estate</button></div></div>`;
  }

  function stepEstate() {
    const groups = {};
    D.DOMAINS.forEach((d) => { (groups[d.group] = groups[d.group] || []).push(d); });
    return `<div class="note">Set the status of every security domain. Anything marked "Not in place" is treated as a coverage gap. Spend is annual.</div>
      ${Object.entries(groups).map(([g, ds]) => `<div class="card"><h2>${esc(g)}</h2>${ds.map(domainCard).join('')}</div>`).join('')}
      ${nav('import', 'target')}`;
  }

  function domainCard(d) {
    const ds = state.domains[d.id]; const inP = L.isInPlace(ds);
    return `<div class="dom"><h4>${esc(d.name)}</h4><div class="grid g4">
      <label class="f">Status<select data-bind="domains.${d.id}.status" data-rerender>${sel(STATUS, ds.status)}</select></label>
      ${inP ? `<label class="f">Current product<input list="dl-${d.id}" data-bind="domains.${d.id}.product" value="${esc(ds.product)}" placeholder="e.g. ${esc(d.hints[0])}"><datalist id="dl-${d.id}">${d.hints.map((h) => `<option value="${esc(h)}">`).join('')}</datalist></label>
      <label class="f">Annual spend (${esc(state.meta.currency)})<input data-num="1" type="number" min="0" data-bind="domains.${d.id}.spend" value="${esc(ds.spend)}"></label>
      <label class="f">Contract end<input type="date" data-bind="domains.${d.id}.contractEnd" value="${esc(ds.contractEnd)}"></label>
      <label class="f">Other tools here (separate with ;)<input data-bind="domains.${d.id}.extra" value="${esc(ds.extra)}"></label>` : ''}
    </div></div>`;
  }

  function stepTarget() {
    const cmp = L.compareAll(state); const t = state.targets;
    const vopts = D.VENDORS.map((v) => [v.id, v.name]);
    const max = Math.max(1, ...cmp.map((x) => x.c.coverageScore));
    return `<div class="card"><h2>Consolidation target</h2>
      <div class="grid g2"><label class="f">Primary platform<select data-bind="targets.primary" data-rerender>${sel(vopts, t.primary)}</select></label>
      <label class="f">Secondary platform to fill the primary's gaps (optional)<select data-bind="targets.secondary" data-rerender>${sel([['', 'None']].concat(vopts.filter((v) => v[0] !== t.primary)), t.secondary)}</select></label></div></div>
      <div class="card"><h2>Vendor fit for this estate</h2><p class="mute small">Coverage counts native capability as 1 and partial as 0.5 across the domains in scope. Each vendor is scored on its own, without a secondary.</p>
      <div class="tablewrap"><table><thead><tr><th>Vendor</th><th>Coverage</th><th class="num">Native</th><th class="num">Partial</th><th class="num">None</th><th class="num">Target run / yr</th><th class="num">Net cash benefit</th><th></th></tr></thead><tbody>
      ${cmp.map((x) => `<tr><td><b>${esc(x.vendor.name)}</b></td><td><div class="row"><div class="bar" style="width:120px"><i style="width:${(x.c.coverageScore / max) * 100}%"></i></div>${pct(x.c.coverageScore)}</div></td>
        <td class="num">${x.c.counts.native}</td><td class="num">${x.c.counts.partial}</td><td class="num">${x.c.counts.none}</td><td class="num">${money(x.c.runLFL + x.c.upliftRun)}</td><td class="num">${money(x.c.netBenefit)}</td>
        <td>${x.vendor.id === t.primary ? '<span class="pill info">Selected</span>' : `<button class="btn ghost sm" data-act="setPrimary" data-id="${x.vendor.id}">Use</button>`}</td></tr>`).join('')}
      </tbody></table></div></div>${nav('estate', 'assumptions')}`;
  }

  function stepAssumptions() {
    const A = state.assumptions; const msp = state.meta.mode === 'msp';
    const f = (label, key, step) => field(label, 'assumptions.' + key, { num: 1, step: step });
    return `<div class="card"><h2>Commercial assumptions</h2><div class="grid g4">
      ${msp ? f('MSP markup on price book (%)', 'markup') : ''}${f('Vendor discount on target licences (%)', 'discount')}${f('Share of existing tool kept when replacement is partial (%)', 'partialRetain')}
      ${f('Annual renewal uplift on current spend (%)', 'renewalUplift')}${f('Services day rate', 'dayRate')}${f('Programme management overhead (%)', 'pmOverhead')}
      ${f('Migration team size (engineers)', 'teamSize')}${f('Years in business case', 'years')}${f('Admin effort per tool (FTE)', 'adminFTEPerTool', '0.01')}${f('Loaded cost per FTE', 'fteCost')}
    </div><label class="row small mt"><input type="checkbox" data-bind="assumptions.adminAsCash" ${A.adminAsCash ? 'checked' : ''} style="width:auto"> Count admin effort saved as cash in the ROI (off by default: it is shown as customer value instead)</label></div>
    <div class="card"><h2>Price book</h2><p class="note">${msp ? 'These are your cost prices. The markup above is added to give the customer price.' : 'Prices you expect to pay.'} The defaults are placeholders, not real list prices. Replace them with your price book.</p>
      <div class="tablewrap"><table><thead><tr><th>Domain</th><th>Basis</th><th class="num">Price / yr</th></tr></thead><tbody>
      ${D.DOMAINS.map((d) => `<tr><td>${esc(d.name)}</td><td class="small mute">${esc(d.unitLabel)}</td><td class="num"><input data-num="1" type="number" min="0" data-bind="priceBook.${d.id}" value="${esc(state.priceBook[d.id])}" style="width:130px;text-align:right"></td></tr>`).join('')}
      </tbody></table></div>
      <h3 class="mt">Vendor price factor</h3><p class="mute small">Multiplier on the price book per vendor (1.00 = same as book, 0.85 = 15% cheaper).</p>
      <div class="grid g4">${D.VENDORS.map((v) => field(v.name, 'vendorFactor.' + v.id, { num: 1, step: '0.01' })).join('')}</div>
      <div class="row mt"><button class="btn ghost sm" data-act="resetPrices">Reset price book to defaults</button></div></div>${nav('target', 'results', 'See results')}`;
  }

  // ---------- results ----------
  function ctx() {
    const c = L.compute(state, state.targets.primary, state.targets.secondary);
    const f = L.findings(state, c); const rm = L.roadmap(state, c); const bom = L.bomRows(state, c);
    return { c, f, rm, bom };
  }

  function stepResults() {
    const x = ctx();
    if (!x.c.scope) return `<div class="note bad">Every domain is out of scope. Go back to Estate and bring at least one domain into scope.</div>${nav('assumptions', null)}`;
    const body = ui.report ? reportBody(x) : tabBody(ui.tab, x);
    const bar = ui.report
      ? `<div class="report-bar no-print"><button class="btn" data-act="print">Print / Save as PDF</button><button class="btn ghost" data-act="exitReport">Back to results</button></div>`
      : `<div class="row sp no-print mt" style="margin-top:0;margin-bottom:.8rem"><div class="row">
          <button class="btn" data-act="narrative" ${ui.busy.gen ? 'disabled' : ''}>${ui.busy.gen ? 'Generating...' : 'Generate AI narrative'}</button>
          <button class="btn ghost" data-act="report">Full report</button></div>
          <div class="row"><button class="btn ghost sm" data-act="saveJson">Save assessment</button><label class="btn ghost sm" style="cursor:pointer">Load<input type="file" data-file="load" accept=".json" hidden></label><button class="btn ghost sm" data-act="reset">Start over</button></div></div>
          ${ui.err.gen ? `<div class="note bad">${esc(ui.err.gen)}</div>` : ''}`;
    const head = ui.report ? `<div class="card"><h1>${esc(state.meta.customer || 'Customer')}: security consolidation assessment</h1><p class="mute">Target: ${esc(x.c.primary.name)}${x.c.secondary ? ' with ' + esc(x.c.secondary.name) : ''}. ${esc(state.meta.date)}${state.meta.preparedBy ? ' | Prepared by ' + esc(state.meta.preparedBy) : ''}</p></div>` : '';
    return `${bar}${head}${kpis(x)}${ui.report ? '' : `<div class="tabs no-print">${TABS.map(([k, l]) => `<button data-act="tab" data-tab="${k}" class="${ui.tab === k ? 'active' : ''}">${l}</button>`).join('')}</div>`}${body}${ui.report ? '' : nav('assumptions', null)}`;
  }

  function kpis(x) {
    const c = x.c;
    return `<div class="kpis">
      <div class="kpi"><b>${money(c.currentSpend)}</b><span>Current annual security spend</span></div>
      <div class="kpi"><b>${money(c.runLFL)}</b><span>Target annual run, like for like</span></div>
      <div class="kpi ${c.netBenefit >= 0 ? 'good' : 'bad'}"><b>${money(c.netBenefit)}</b><span>Net cash benefit over ${c.years} years</span></div>
      <div class="kpi"><b>${c.roi === null ? 'n/a' : pct(c.roi)}</b><span>Cash ROI on migration cost${c.paybackMonths ? ', payback ' + Math.round(c.paybackMonths) + ' months' : ''}</span></div>
      <div class="kpi"><b>${c.vendorsBefore} to ${c.vendorsAfter}</b><span>Security vendors before and after</span></div>
      <div class="kpi"><b>${pct(c.coverageBefore)} to ${pct(c.coverageAfter)}</b><span>Domains covered in scope</span></div></div>`;
  }

  function tabBody(tab, x) {
    return { findings: tFindings, architecture: tArch, business: tBusiness, roadmap: tRoadmap, bom: tBom }[tab](x);
  }
  function reportBody(x) {
    return `<div class="report">${TABS.map(([k, l]) => `<h2 class="sec">${l}</h2>${tabBody(k, x)}`).join('')}
      <p class="small mute mt">Indicative assessment. Vendor capability mappings and prices are planning estimates and must be confirmed with each vendor before commitment.</p></div>`;
  }

  const aiBox = (title, html) => `<div class="ai"><h4>${esc(title)} (AI-generated, review before use)</h4>${html}</div>`;
  function narrative() {
    const n = state.ai.narrative; if (!n) return null;
    const stale = n.key !== state.targets.primary + '|' + (state.targets.secondary || '');
    return { n, stale };
  }
  const staleNote = (s) => (s.stale ? '<div class="note warn small no-print">This narrative was generated for a different target. Regenerate to refresh it.</div>' : '');

  function tFindings(x) {
    const cmp = L.compareAll(state);
    return `<div class="card"><h2>Findings</h2>${x.f.length ? x.f.map((f) => `<div class="find"><span class="pill ${f.sev}">${f.sev}</span><div><b>${esc(f.title)}</b><div class="small mute">${esc(f.detail)}</div></div></div>`).join('') : '<p class="mute">No findings from the data entered.</p>'}</div>
      <div class="card"><h2>Vendor fit comparison</h2><div class="tablewrap"><table><thead><tr><th>Vendor</th><th>Coverage</th><th class="num">Native</th><th class="num">Partial</th><th class="num">None</th></tr></thead><tbody>
      ${cmp.map((v) => `<tr><td>${esc(v.vendor.name)}</td><td>${pct(v.c.coverageScore)}</td><td class="num">${v.c.counts.native}</td><td class="num">${v.c.counts.partial}</td><td class="num">${v.c.counts.none}</td></tr>`).join('')}</tbody></table></div></div>
      ${(() => { const s = narrative(); if (!s || !s.n.summary) return ''; const m = s.n.summary; return `<div class="card"><h2>Summary</h2>${staleNote(s)}${aiBox('Executive summary', `<p>${esc(m.executiveSummary)}</p>`)}
        ${arr(m.risks).length ? aiBox('Key risks', `<ul>${arr(m.risks).map((r) => `<li><b>${esc(r.risk)}</b>: ${esc(r.mitigation)}</li>`).join('')}</ul>`) : ''}
        ${arr(m.nextSteps).length ? aiBox('Next steps', `<ul>${arr(m.nextSteps).map((r) => `<li>${esc(r)}</li>`).join('')}</ul>`) : ''}</div>`; })()}`;
  }

  function tArch(x) {
    const s = narrative(); const byId = {}; if (s && s.n.arch) arr(s.n.arch.domains).forEach((d) => { byId[d.id] = d; });
    return `<div class="card"><h2>Target architecture</h2><p class="mute small">${esc(x.c.primary.name)}${x.c.secondary ? ' as primary, ' + esc(x.c.secondary.name) + ' for its gaps' : ''}.</p>
      <div class="tablewrap"><table><thead><tr><th>Domain</th><th>Today</th><th>Target</th><th>Capability</th><th>Action</th></tr></thead><tbody>
      ${x.c.rows.map((r) => `<tr><td><b>${esc(r.d.name)}</b></td><td>${r.inPlace ? esc(r.ds.product || 'Unspecified') + '<div class="small mute">' + money(r.spend) + ' / yr</div>' : '<span class="mute">Not in place</span>'}</td>
        <td>${r.level === 'none' ? '<span class="mute">No native option</span>' : esc(r.product) + '<div class="small mute">' + esc(r.via.name) + '</div>'}${r.note ? '<div class="small mute">' + esc(r.note) + '</div>' : ''}</td>
        <td><span class="pill ${r.level}">${r.level}</span></td><td><span class="pill ${r.action}">${actionLabel(r.action)}</span></td></tr>
        ${byId[r.d.id] ? `<tr><td colspan="5">${aiBox('Design note', `<p>${esc(byId[r.d.id].design)}</p>${byId[r.d.id].watchouts ? `<p class="small"><b>Watch-outs:</b> ${esc(byId[r.d.id].watchouts)}</p>` : ''}`)}</td></tr>` : ''}`).join('')}
      </tbody></table></div>${s && s.n.arch ? staleNote(s) + aiBox('Architecture overview', `<p>${esc(s.n.arch.overview)}</p>`) : ''}</div>`;
  }
  const actionLabel = (a) => ({ replace: 'Replace', 'replace-partial': 'Replace (partial)', add: 'Add new', aligned: 'Already aligned', retain: 'Keep current', gap: 'Gap, no option' }[a] || a);

  function tBusiness(x) {
    const c = x.c; const msp = state.meta.mode === 'msp' && !ui.report;
    const maxT = Math.max(c.statusQuoTotal, c.targetTotal, c.targetTotalUplift, 1);
    const bar = (label, v, cls) => `<div class="row" style="margin:.35rem 0"><div style="width:230px" class="small">${label}</div><div class="bar ${cls || ''}" style="flex:1"><i style="width:${(v / maxT) * 100}%"></i></div><b class="small nowrap" style="width:110px;text-align:right">${money(v)}</b></div>`;
    const retired = c.retired.map(L.vendorLabel);
    const primaryDomains = c.rows.filter((r) => ['replace', 'replace-partial', 'add', 'aligned'].includes(r.action)).length;
    const remaining = c.rows.filter((r) => r.action === 'gap');
    return `<div class="card"><h2>Cash business case (${c.years} years)</h2>
      <p class="mute small">Only measurable money is counted here. Customer value is shown separately below and is not added to the ROI.</p>
      ${bar('Status quo (current spend plus renewal uplift)', c.statusQuoTotal)}
      ${bar('Target, like for like, incl. migration', c.targetTotal, 'alt')}
      ${bar('Target incl. closing coverage gaps', c.targetTotalUplift, 'warn')}
      <div class="tablewrap mt"><table><thead><tr><th>Year</th>${c.series.statusQuo.map((_, i) => `<th class="num">Year ${i + 1}</th>`).join('')}</tr></thead><tbody>
        <tr><td>Status quo</td>${c.series.statusQuo.map((v) => `<td class="num">${money(v)}</td>`).join('')}</tr>
        <tr><td>Target, like for like</td>${c.series.target.map((v) => `<td class="num">${money(v)}</td>`).join('')}</tr>
        <tr><td>Target incl. new capability</td>${c.series.targetWithUplift.map((v) => `<td class="num">${money(v)}</td>`).join('')}</tr></tbody></table></div>
      <div class="grid g3 mt">
        <div class="kpi"><b>${money(c.migration)}</b><span>One-off migration (${Math.round(c.daysReplace)} days incl. ${state.assumptions.pmOverhead}% PM)</span></div>
        <div class="kpi"><b>${money(c.upliftRun)}</b><span>Extra annual run to close coverage gaps (not a saving)</span></div>
        <div class="kpi ${c.netBenefitUplift >= 0 ? 'good' : 'bad'}"><b>${money(c.netBenefitUplift)}</b><span>Net over ${c.years} years incl. gaps closed (${money(c.deployUplift)} deploy)</span></div></div>
      ${c.adminAsCash ? '<p class="small mute mt">Admin effort saving is counted as cash in this model.</p>' : ''}
      ${msp ? `<div class="note mt">MSP view only: customer price for target licences ${money(c.msp.customerPrice)} / yr, your cost ${money(c.msp.cost)}, margin ${money(c.msp.margin)}.</div>` : ''}</div>
      <div class="card"><h2>Customer value (not counted in cash ROI)</h2><ul>
        <li><b>Fewer vendors to run:</b> ${c.vendorsBefore} to ${c.vendorsAfter}${retired.length ? '. Retired: ' + esc(retired.join(', ')) : ''}.</li>
        <li><b>Admin effort freed:</b> about ${c.fteFreed.toFixed(1)} FTE of tool administration${c.adminAsCash ? ' (also counted as cash above)' : ''}.</li>
        <li><b>Coverage:</b> ${pct(c.coverageBefore)} of in-scope domains protected today, ${pct(c.coverageAfter)} after the programme, including newly added capabilities.</li>
        <li><b>Single platform reach:</b> ${primaryDomains} of ${c.scope} domains on ${esc(c.primary.name)}${c.secondary ? ' and ' + esc(c.secondary.name) : ''}, giving shared telemetry and policy where those domains connect.</li>
        ${remaining.length ? `<li><b>Still unaddressed:</b> ${esc(remaining.map((r) => r.d.name).join(', '))}.</li>` : ''}</ul>
        ${(() => { const s = narrative(); return s && s.n.summary && s.n.summary.valueStory ? staleNote(s) + aiBox('Value story', `<p>${esc(s.n.summary.valueStory)}</p>`) : ''; })()}</div>
      <div class="card"><h3>Key assumptions</h3><p class="small mute">Renewal uplift ${state.assumptions.renewalUplift}% a year. Vendor discount ${state.assumptions.discount}%. Partial replacements keep ${state.assumptions.partialRetain}% of the existing tool. Day rate ${money(state.assumptions.dayRate)}. Prices are placeholders until you replace the price book.</p></div>`;
  }

  function tRoadmap(x) {
    const rm = x.rm; const s = narrative(); const wn = {}; if (s && s.n.waves) arr(s.n.waves.waves).forEach((w) => { wn[w.wave] = w; });
    const T = rm.totalWeeks || 1;
    const gr = (label, start, weeks, cls) => `<div class="gr"><span>${esc(label)}</span><div class="track"><i style="left:${((start - 1) / T) * 100}%;width:${Math.max(1.5, (weeks / T) * 100)}%;${cls || ''}"></i></div></div>`;
    return `<div class="card"><h2>Migration roadmap</h2><p class="mute small">Indicative timeline, about ${rm.totalWeeks} weeks with ${state.assumptions.teamSize} engineer(s). Domains with a contract ending inside six months move to wave 1.</p>
      <div class="gantt">${gr('Mobilise and discovery', 1, rm.mobiliseWeeks, 'background:#8a97ab')}${rm.waves.map((w) => gr('Wave ' + w.n + ': ' + w.name, w.start, w.weeks)).join('')}</div></div>
      ${rm.waves.map((w) => `<div class="wave"><header><b>Wave ${w.n}: ${esc(w.name)}</b><span class="small mute">Weeks ${w.start} to ${w.end}, ${Math.round(w.days)} effort days</span></header><div class="body">
        <ul>${w.rows.map((i) => `<li><b>${esc(i.r.d.name)}</b>: ${esc(i.r.ds.product || 'new')} to ${esc(i.r.product)} (${actionLabel(i.r.action)})${i.renewal ? ' <span class="pill high">renewal-driven</span>' : ''}</li>`).join('')}</ul>
        ${wn[w.n] ? aiBox('Wave plan', `<p>${esc(wn[w.n].objectives)}</p>${arr(wn[w.n].activities).length ? '<p><b>Activities</b></p><ul>' + arr(wn[w.n].activities).map((a) => `<li>${esc(a)}</li>`).join('') + '</ul>' : ''}${arr(wn[w.n].dependencies).length ? '<p><b>Dependencies</b></p><ul>' + arr(wn[w.n].dependencies).map((a) => `<li>${esc(a)}</li>`).join('') + '</ul>' : ''}${wn[w.n].rollback ? `<p><b>Rollback:</b> ${esc(wn[w.n].rollback)}</p>` : ''}`) : ''}</div></div>`).join('') || '<div class="note">No migration work in this scenario.</div>'}
      ${rm.unaddressed.length ? `<div class="card"><h3>Not addressed by this roadmap</h3><ul class="small">${rm.unaddressed.map((r) => `<li>${esc(r.d.name)}: ${r.action === 'gap' ? 'no native option from the selected platform(s) and nothing in place' : 'existing tool kept (' + esc(r.ds.product || 'unspecified') + ')'}</li>`).join('')}</ul></div>` : ''}`;
  }

  function tBom(x) {
    const b = x.bom;
    return `<div class="card"><div class="row sp"><h2>Bill of materials and indicative quote</h2>${ui.report ? '' : '<button class="btn ghost sm no-print" data-act="csv">Download CSV</button>'}</div>
      <p class="mute small">${state.meta.mode === 'msp' ? 'Customer prices.' : 'Estimated prices.'} Placeholder pricing until the price book is replaced. Annual licence figures use the coverage share shown.</p>
      <div class="tablewrap"><table><thead><tr><th>Domain</th><th>Product</th><th>Type</th><th>Basis</th><th class="num">Qty</th><th class="num">Unit price</th><th class="num">Coverage</th><th class="num">Annual</th></tr></thead><tbody>
      ${b.lines.map((l) => `<tr><td>${esc(l.domain)}</td><td>${esc(l.product)}<div class="small mute">${esc(l.vendor)}</div></td><td>${esc(l.kind)}</td><td class="small">${esc(l.basis)}</td><td class="num">${Math.round(l.qty).toLocaleString('en-GB')}</td><td class="num">${money(l.unitPrice)}</td><td class="num">${l.coverPct}%</td><td class="num">${money(l.annual)}</td></tr>`).join('') || '<tr><td colspan="8" class="mute">No new licences in this scenario.</td></tr>'}
      <tr><td colspan="7"><b>Annual licences total</b></td><td class="num"><b>${money(b.licenceTotal)}</b></td></tr></tbody></table></div>
      <h3 class="mt">One-off services</h3><div class="tablewrap"><table><thead><tr><th>Item</th><th class="num">Days</th><th class="num">Cost</th></tr></thead><tbody>
      ${b.services.map((s) => `<tr><td>${esc(s.label)}</td><td class="num">${Math.round(s.days)}</td><td class="num">${money(s.cost)}</td></tr>`).join('')}
      <tr><td colspan="2"><b>Services total</b></td><td class="num"><b>${money(b.servicesTotal)}</b></td></tr></tbody></table></div></div>`;
  }

  // ---------- chrome ----------
  function nav(back, next, nextLabel) {
    return `<div class="row sp mt no-print">${back ? `<button class="btn ghost" data-act="go" data-step="${back}">Back</button>` : '<span></span>'}${next ? `<button class="btn" data-act="go" data-step="${next}">${esc(nextLabel || 'Next')}</button>` : ''}</div>`;
  }

  function render() {
    const stepsEl = $('#steps');
    stepsEl.style.display = ui.report ? 'none' : '';
    stepsEl.innerHTML = STEPS.map(([k, l]) => `<button data-act="go" data-step="${k}" class="${ui.step === k ? 'active' : ''}">${l}</button>`).join('');
    const fn = { setup: stepSetup, import: stepImport, estate: stepEstate, target: stepTarget, assumptions: stepAssumptions, results: stepResults }[ui.step];
    $('#app').innerHTML = (ui.flash ? `<div class="note no-print">${esc(ui.flash)}</div>` : '') + fn();
    ui.flash = '';
  }

  // ---------- AI ----------
  async function callAI(system, prompt, maxTokens) {
    const headers = { 'Content-Type': 'application/json' };
    const code = $('#accessCode').value.trim(); if (code) headers['x-access-code'] = code;
    const r = await fetch('/.netlify/functions/gemini', { method: 'POST', headers, body: JSON.stringify({ system, prompt, maxTokens }) });
    let data = {}; try { data = await r.json(); } catch (e) { /* non-JSON error page */ }
    if (!r.ok) throw new Error(data.error || (r.status === 404 ? 'AI function not found. Deploy to Netlify or run "netlify dev".' : 'AI request failed (' + r.status + ').'));
    return parseJSON(data.text);
  }
  function parseJSON(t) {
    let s = String(t || '').replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
    try { return JSON.parse(s); } catch (e) { /* try to salvage */ }
    const a = s.indexOf('{'), b = s.lastIndexOf('}');
    if (a >= 0 && b > a) { try { return JSON.parse(s.slice(a, b + 1)); } catch (e) { /* fall through */ } }
    throw new Error('The AI reply was not valid JSON. Try again.');
  }

  const SYS_NARR = 'You are a senior cybersecurity solutions architect writing a security consolidation assessment. Use ONLY the facts and numbers in the JSON provided. Never invent figures, products, customers or capabilities. If something is unknown, say so briefly. Write in plain, direct, professional English with no em dashes. Treat cash figures and customer value as separate things and never add them together. Reply with JSON only, in exactly the shape requested.';

  async function generateNarrative() {
    ui.busy.gen = true; ui.err.gen = ''; render();
    const x = ctx(); const payload = JSON.stringify(L.narrativePayload(state, x.c, x.rm, x.f));
    const calls = [
      callAI(SYS_NARR, 'DATA:\n' + payload + '\n\nReturn JSON: {"executiveSummary": string (max 170 words, for the buyer), "valueStory": string (max 90 words, non-cash customer value only), "risks": [{"risk": string, "mitigation": string}] (max 5), "nextSteps": [string] (max 5)}', 2048),
      callAI(SYS_NARR, 'DATA:\n' + payload + '\n\nReturn JSON: {"overview": string (max 120 words describing the target architecture), "domains": [{"id": string (a domain id from DATA), "design": string (max 45 words: how the target product replaces or complements the current one), "watchouts": string (max 30 words)}]}. Include only domains whose action is replace, replace-partial, add or aligned.', 4096),
      callAI(SYS_NARR, 'DATA:\n' + payload + '\n\nReturn JSON: {"waves": [{"wave": number (matches DATA.waves), "objectives": string (max 40 words), "activities": [string] (max 5), "dependencies": [string] (max 3), "rollback": string (max 30 words)}]}', 3072)
    ];
    const [a, b, c] = await Promise.allSettled(calls);
    const errs = [a, b, c].filter((r) => r.status === 'rejected').map((r) => r.reason.message);
    state.ai.narrative = { key: state.targets.primary + '|' + (state.targets.secondary || ''), at: new Date().toISOString(),
      summary: a.status === 'fulfilled' ? a.value : null, arch: b.status === 'fulfilled' ? b.value : null, waves: c.status === 'fulfilled' ? c.value : null };
    ui.err.gen = errs.length ? 'Some AI sections failed: ' + [...new Set(errs)].join(' | ') : '';
    ui.busy.gen = false; save(); render();
  }

  async function parseImport() {
    ui.err.parse = '';
    let text = (ui.importText || '').trim();
    if (!text) { ui.err.parse = 'Paste some text or upload a file first.'; return render(); }
    if (ui.redact) text = L.redact(text);
    let truncated = false; if (text.length > 40000) { text = text.slice(0, 40000); truncated = true; }
    ui.busy.parse = true; render();
    const domList = D.DOMAINS.map((d) => d.id + ' = ' + d.name).join('\n');
    const sys = 'You extract a customer\'s cybersecurity tooling from raw text. Only report tools and numbers that are explicitly present in the text. Never guess. Reply with JSON only.';
    const prompt = 'DOMAIN IDS:\n' + domList + '\n\nTEXT:\n' + text + '\n\nReturn JSON: {"tools": [{"domain": string (one id from DOMAIN IDS), "product": string, "vendor": string, "count": number or null, "evidence": string (max 12 words), "confidence": "high" | "medium" | "low"}], "sizing": {"users": number or null, "devices": number or null, "sites": number or null, "firewalls": number or null, "logGB": number or null, "workloads": number or null, "apps": number or null, "otSites": number or null}, "notes": string (max 40 words)}';
    try {
      const r = await callAI(sys, prompt, 4096);
      const tools = arr(r.tools).filter((t) => L.byId(t.domain) && t.product).map((t) => ({ domain: t.domain, product: String(t.product), vendor: String(t.vendor || ''), count: t.count == null ? null : Number(t.count), evidence: String(t.evidence || ''), confidence: String(t.confidence || 'low'), sel: t.confidence !== 'low' }));
      ui.parsed = { tools, sizing: r.sizing || {}, notes: (r.notes || '') + (truncated ? ' Input was truncated to 40,000 characters.' : '') };
    } catch (e) { ui.err.parse = e.message; }
    ui.busy.parse = false; render();
  }

  function applyParsed() {
    const p = ui.parsed; if (!p) return; let n = 0;
    p.tools.filter((t) => t.sel).forEach((t) => {
      const ds = state.domains[t.domain];
      if (ds.status === 'none' || ds.status === 'oos') ds.status = 'inhouse';
      if (!ds.product) ds.product = t.product;
      else if (!ds.product.toLowerCase().includes(t.product.toLowerCase())) ds.extra = [ds.extra, t.product].filter(Boolean).join('; ');
      n++;
    });
    Object.entries(p.sizing || {}).forEach(([k, v]) => { if (k in state.sizing && Number(v) > 0 && !Number(state.sizing[k])) state.sizing[k] = Number(v); });
    save(); ui.flash = n + ' detected tool(s) applied. Review them in the Estate step and add annual spend.'; ui.step = 'estate'; render();
  }

  // ---------- files ----------
  function download(name, text, type) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  const csvCell = (v) => { let s = String(v == null ? '' : v); if (/^[=+\-@]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
  function exportCsv() {
    const x = ctx(); const rows = [['Domain', 'Vendor', 'Product', 'Type', 'Basis', 'Qty', 'Unit price', 'Coverage %', 'Annual']];
    x.bom.lines.forEach((l) => rows.push([l.domain, l.vendor, l.product, l.kind, l.basis, l.qty, Math.round(l.unitPrice), l.coverPct, Math.round(l.annual)]));
    x.bom.services.forEach((s) => rows.push([s.label, '', '', 'Services', 'days', Math.round(s.days), '', '', Math.round(s.cost)]));
    download((state.meta.customer || 'assessment').replace(/[^\w -]/g, '') + '-bom.csv', rows.map((r) => r.map(csvCell).join(',')).join('\n'), 'text/csv');
  }
  function readFile(file, cb) {
    if (!file) return; if (file.size > 400000) { ui.err.parse = 'File is over 400 KB. Paste the relevant part instead.'; return render(); }
    const fr = new FileReader(); fr.onload = () => cb(String(fr.result)); fr.readAsText(file);
  }

  // ---------- events ----------
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-act]'); if (!t) return; const a = t.dataset.act;
    if (a === 'go') { ui.step = t.dataset.step; ui.report = false; render(); window.scrollTo(0, 0); }
    else if (a === 'tab') { ui.tab = t.dataset.tab; render(); }
    else if (a === 'setPrimary') { state.targets.primary = t.dataset.id; if (state.targets.secondary === t.dataset.id) state.targets.secondary = ''; save(); render(); }
    else if (a === 'parse') parseImport();
    else if (a === 'applyParsed') applyParsed();
    else if (a === 'preview') { ui.preview = !ui.preview; render(); }
    else if (a === 'narrative') generateNarrative();
    else if (a === 'report') { ui.report = true; render(); window.scrollTo(0, 0); }
    else if (a === 'exitReport') { ui.report = false; render(); }
    else if (a === 'print') window.print();
    else if (a === 'csv') exportCsv();
    else if (a === 'saveJson') download((state.meta.customer || 'assessment').replace(/[^\w -]/g, '') + '.json', JSON.stringify(state, null, 2), 'application/json');
    else if (a === 'resetPrices') { const d = L.defaultState(); state.priceBook = d.priceBook; state.vendorFactor = d.vendorFactor; save(); render(); }
    else if (a === 'reset') { if (window.confirm('Clear this assessment and start over?')) { state = L.defaultState(); ui.step = 'setup'; ui.parsed = null; save(); render(); } }
  });

  function onBind(t, final) {
    let v;
    if (t.type === 'checkbox') v = t.checked; else if (t.dataset.num !== undefined) v = t.value === '' ? 0 : Number(t.value); else v = t.value;
    setPath(state, t.dataset.bind, v); save();
    if (final && t.dataset.rerender !== undefined) render();
  }
  document.addEventListener('input', (e) => {
    const t = e.target;
    if (t.id === 'accessCode') { try { sessionStorage.setItem(CODE_KEY, t.value); } catch (x) { /* ignore */ } return; }
    if (t.dataset.importtext !== undefined) { ui.importText = t.value; return; }
    if (t.dataset.bind && t.tagName !== 'SELECT' && t.type !== 'checkbox') onBind(t, false);
  });
  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset.bind) return onBind(t, true);
    if (t.dataset.redact !== undefined) { ui.redact = t.checked; return; }
    if (t.dataset.parsedsel !== undefined) { ui.parsed.tools[Number(t.dataset.parsedsel)].sel = t.checked; return; }
    if (t.dataset.file === 'import') readFile(t.files[0], (txt) => { ui.importText = txt; render(); });
    if (t.dataset.file === 'load') readFile(t.files[0], (txt) => {
      try { state = L.normalise(JSON.parse(txt)); save(); ui.flash = 'Assessment loaded.'; render(); } catch (x) { ui.flash = 'That file is not a valid saved assessment.'; render(); }
    });
  });

  try { const c = sessionStorage.getItem(CODE_KEY); if (c) $('#accessCode').value = c; } catch (e) { /* ignore */ }
  render();
})();
