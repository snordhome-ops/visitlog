/* Dealers module: dealer records, follow-up queue, sample dispatch register, sample catalog. */
(function () {
  'use strict';
  var NH = window.NH, S = NH.state, e = NH.esc;
  var $ = function (id) { return document.getElementById(id); };
  var STAGES = ['Lead', 'Contacted', 'Samples to be sent', 'Samples delivered', 'Active dealer', 'Inactive'];
  var LADDER = ['Lead', 'Contacted', 'Samples to be sent', 'Samples delivered', 'Active dealer'];
  var STAGE_G = { 'Lead': 'visit', 'Contacted': 'followup', 'Samples to be sent': 'sample', 'Samples delivered': 'quote', 'Active dealer': 'sale', 'Inactive': 'closed' };
  var TYPES = ['Architect / designer', 'Kitchen maker', 'Furniture / joinery', 'Carpenter / KDW', 'Hardware shop', 'Developer', 'Showroom / display', 'Other'];
  var KINDS = ['Call', 'WhatsApp', 'Visit', 'Sample', 'Order', 'Note'];
  var OUTC = [['Interested', 3, 'good'], ['Needs samples', 2, 'info'], ['Quote requested', 2, 'info'], ['Will order', 3, 'good'], ['Ordered', 14, 'good'], ['No response', 2, 'warn'], ['Not interested', null, 'bad']];
  var DKINDS = ['Full set', 'Partial', 'Update (new samples)'];
  var DSTAT = ['To be sent', 'Sent', 'Delivered', 'Returned'];
  var METHODS = ['By hand', 'Courier', 'Delivered at warehouse', 'Collected by dealer'];
  var ST = { tab: 'list', f: { q: '', type: '', stage: '', owner: '', flag: '' }, sort: 'name', dtab: 'fu', qf: '', limit: 50, mode: '', id: null, editDisp: null, prefill: null, order: [], queue: [], uploading: false };

  function stagePill(s) { return '<span class="pill g-' + (STAGE_G[s] || 'visit') + '">' + e(s || 'Lead') + '</span>'; }
  function phoneOf(x) { var m = /(\+?\d[\d\s\-()]{8,}\d)/.exec(String(x || '')); return m ? m[1].replace(/[^\d+]/g, '') : ''; }
  function callBtns(phone) {
    var n = phoneOf(phone), w = n.replace(/^\+/, ''); if (!n) return '';
    if (w.charAt(0) === '0') w = '92' + w.slice(1);
    return '<a class="btn sm" href="tel:' + e(n) + '">Call</a> ' + (w.length >= 11 ? '<a class="btn sm" href="https://wa.me/' + e(w) + '" target="_blank" rel="noopener">WhatsApp</a> ' : '');
  }
  function chip(t, c) { return '<span class="chip' + (c ? ' ' + c : '') + '">' + e(t) + '</span>'; }
  function outChip(o) { if (!o) return ''; var f = OUTC.filter(function (x) { return x[0] === o; })[0]; return chip(o, f ? f[2] : ''); }
  function fuChip(date) { var t = T(); if (!date) return chip('No date'); if (date < t) return chip(NH.diffDays(date, t) + 'd overdue', 'bad'); if (date === t) return chip('Today', 'warn'); return chip(dd(date), date <= NH.addDays(t, 7) ? 'info' : ''); }
  function ago(date) { if (!date) return ''; var n = NH.diffDays(date, T()); return n <= 0 ? 'today' : n === 1 ? 'yesterday' : n + ' days ago'; }
  function codes(s) { return String(s || '').split(/[\s,;]+/).map(function (x) { return x.trim(); }).filter(Boolean); }
  function dd(s) { return s ? NH.dShort(s) : '–'; }
  function T() { return NH.today(); }
  function ownerList() { var m = {}; S.dealers.forEach(function (d) { String(d.owners || '').split(',').forEach(function (o) { o = o.trim(); if (o) m[o] = 1; }); }); return Object.keys(m).sort(); }
  function mine(d, o) { return String(d.owners || '').split(',').map(function (x) { return x.trim(); }).indexOf(o) >= 0; }

  /* ---- derived data per dealer ---- */
  /* ---- linking visits and quotes to dealers (by name) ---- */
  function norm(x) { return String(x || '').toLowerCase().replace(/[^a-z0-9]+/g, ''); }
  function keysOf(name) {
    var ks = {}, n = String(name || '');
    n.replace(/\([^)]*\)/g, ' ').split('/').forEach(function (part) { var k = norm(part.replace(/\b(arc|sb|mr|ar)\b\.?/gi, '')); if (k.length >= 5) ks[k] = 1; });
    var f = norm(n); if (f.length >= 5) ks[f] = 1;
    return Object.keys(ks);
  }
  var LM = {};
  function links() {
    if (LM.v === S.visits && LM.q === S.quotes && LM.d === S.dealers) return LM.out;
    var idx = S.dealers.map(function (d) { return { id: d.id, ks: keysOf(d.name) }; }), out = {};
    S.dealers.forEach(function (d) { out[d.id] = { visits: [], quotes: [] }; });
    function match(strs) {
      var best = null, bl = 0;
      strs.forEach(function (x) { var n = norm(x); if (n.length < 5) return; idx.forEach(function (d) { d.ks.forEach(function (k) { if ((n === k || n.indexOf(k) >= 0 || k.indexOf(n) >= 0) && k.length > bl) { best = d.id; bl = k.length; } }); }); });
      return best;
    }
    var byVisit = {};
    S.visits.forEach(function (v) { var id = match([v.dealer, v.reference, v.architect, v.client]); if (id) { out[id].visits.push(v); byVisit[v.id] = id; } });
    S.quotes.forEach(function (q) { var id = (q.vid && byVisit[q.vid]) || match([q.client]); if (id) out[id].quotes.push(q); });
    LM = { v: S.visits, q: S.quotes, d: S.dealers, out: out };
    return out;
  }
  function short(n) { n = Math.round(n || 0); return n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'M' : n >= 1e3 ? Math.round(n / 1e3) + 'K' : String(n); }

  /* ---- derived data per dealer ---- */
  function derive() {
    var t = T(), act = {}, dis = {}, cat = (S.catalog || []), L = links();
    (S.activity || []).forEach(function (a) { (act[a.dealer_id] = act[a.dealer_id] || []).push(a); });
    (S.dispatches || []).forEach(function (p) { (dis[p.dealer_id] = dis[p.dealer_id] || []).push(p); });
    var active = cat.filter(function (c) { return c.status !== 'Discontinued'; });
    var out = {};
    S.dealers.forEach(function (d) {
      var A = (act[d.id] || []).slice().sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : (b.created || 0) - (a.created || 0); });
      var P = (dis[d.id] || []).slice().sort(function (a, b) { return (b.date || '9999') > (a.date || '9999') ? 1 : -1; });
      var held = {}, full = false, delQty = 0, setQty = 0, pend = {}, pending = [], any = false;
      P.forEach(function (p) {
        if (p.status === 'Sent' || p.status === 'Delivered') {
          any = true; codes(p.codes).forEach(function (c) { held[c] = 1; });
          if (p.status === 'Delivered') { delQty += p.qty || 0; if (p.kind !== 'Partial') setQty += p.qty || 0; }
          if (p.kind === 'Full set') { full = true; cat.forEach(function (c) { if (!c.added || (p.date && c.added <= p.date)) held[c.id] = 1; }); }
        }
        if (p.status === 'To be sent') { pending.push(p); codes(p.codes).forEach(function (c) { pend[c] = 1; }); }
      });
      var missing = full ? active.filter(function (c) { return !held[c.id] && !pend[c.id]; }).map(function (c) { return c.id; }) : [];
      var last = ''; for (var i = 0; i < A.length; i++) if (A[i].date <= t) { last = A[i].date; break; }
      var lk = L[d.id] || { visits: [], quotes: [] }, qv = 0, won = 0, lo = '';
      lk.quotes.forEach(function (q) { if (q.status !== 'Lost') qv += q.total || 0; if (q.status === 'Won') { won += q.total || 0; if (q.date > lo) lo = q.date; } });
      lk.visits.forEach(function (v) { if (NHS.isSale(v.status) && v.date > lo) lo = v.date; });
      out[d.id] = { d: d, A: A, P: P, held: held, full: full, count: Math.max(Object.keys(held).length, full ? setQty : delQty), missing: missing, pending: pending, last: last, any: any,
        overdue: !!d.next_follow && d.next_follow < t, today: d.next_follow === t, partial: any && !full, lk: lk, qv: qv, won: won, lastOrder: lo };
    });
    return out;
  }
  var DV = {};
  function queue() {
    var items = [];
    S.dealers.forEach(function (d) {
      if (d.stage === 'Inactive') return; var v = DV[d.id];
      var a0 = v.A[0] || {}, note = a0.note ? a0.note.replace(/^Imported from sheet:? ?/, '') : d.notes;
      items.push({ kind: 'dealer', id: d.id, date: d.next_follow || '', title: d.name, sub: [d.type, d.city, d.owners].filter(Boolean).join(' · '), owner: d.owners, last: v.last, note: note, out: a0.outcome || '', step: a0.next_step || '', phone: d.phone, stage: d.stage });
    });
    (S.quotes || []).forEach(function (q) {
      if (q.status !== 'Open') return;
      items.push({ kind: 'quote', id: q.no, date: q.follow || '', title: 'Quote #' + q.no + ' · ' + (q.client || '—'), sub: 'PKR ' + NH.fmt(q.total) + (q.sales ? ' · ' + q.sales : ''), owner: q.sales, last: q.date, note: 'Quotation sent ' + dd(q.date) + ', not won or lost yet', out: '', step: '', phone: q.contact });
    });
    return items;
  }
  function ownsItem(it, o) { return it.kind === 'dealer' ? mine(DV[it.id].d, o) : NH.spKey(it.owner) === o.toLowerCase(); }
  function stockInfo() {
    var L = S.stock || [], ops = L.filter(function (x) { return x.kind === 'Opening'; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; }), op = ops[ops.length - 1];
    if (!op) return null;
    var rec = 0, wo = 0, out = 0, res = 0, lv = L.filter(function (x) { return x.kind === 'Reorder level'; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; }).pop();
    L.forEach(function (x) { if (x.date < op.date) return; if (x.kind === 'Received') rec += x.qty; if (x.kind === 'Written off') wo += x.qty; });
    S.dispatches.forEach(function (p) { if (p.kind !== 'Full set') return; if (p.status === 'To be sent') res++; else if ((p.status === 'Sent' || p.status === 'Delivered') && p.date && p.date >= op.date) out++; });
    var on = op.qty + rec - wo - out;
    return { on: on, res: res, avail: on - res, level: lv ? lv.qty : 0, out: out, rec: rec, wo: wo, op: op };
  }
  function stats() {
    DV = derive(); var t = T(), o = { dealers: S.dealers.length, overdue: 0, qOverdue: 0, tosend: 0, upd: 0, active: 0, due: [] };
    S.dealers.forEach(function (d) {
      var v = DV[d.id]; if (d.stage === 'Inactive') return;
      if (v.pending.length) o.tosend++;
      if (v.missing.length) o.upd++;
      if (d.stage === 'Active dealer') o.active++;
    });
    queue().forEach(function (it) {
      if (it.date && it.date <= t) { o.due.push(it); if (it.date < t) { o.overdue++; if (it.kind === 'quote') o.qOverdue++; } }
    });
    o.due.sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    return o;
  }
  /* ---- saving helpers ---- */
  function fail(er) { NH.toast(er && er.status === 403 ? 'Your account is view-only.' : 'Could not save. Check your connection and try again.'); }
  function save(method, path, body, msg) { return NH.api(method, path, body).then(function (r) { if (msg) NH.toast(msg); return NH.reload().then(function () { return r; }); }, function (er) { fail(er); throw er; }); }
  function putDealer(d, patch, msg) { return save('PUT', '/api/dealers?id=' + encodeURIComponent(d.id), Object.assign({}, d, patch), msg); }
  function raise(d, stage) { var a = LADDER.indexOf(d.stage || 'Lead'), b = LADDER.indexOf(stage); return b > a ? stage : d.stage; }

  /* ---- main view ---- */
  function render() {
    var el = $('v-dealers'); if (!el) return;
    var ed = NH.canEdit();
    if (S.dealersErr) { el.innerHTML = '<div class="ph"><div><h1>Dealers</h1></div></div><div class="card empty"><b>The dealer tables are not set up yet.</b><br>Open Supabase → SQL Editor, paste the latest <code>supabase.sql</code> from the project and click Run. Then reload this page.</div>'; return; }
    var st = stats();
    var h = '<div class="ph"><div><h1>Dealers</h1><p>Follow-ups, samples sent and what each dealer still needs.</p></div><div class="acts">' + (ed ? '<button class="btn primary" data-dx="newdealer">+ Add dealer</button>' : '') + '</div></div>';
    if (!S.dealers.length) {
      el.innerHTML = h + '<div class="card empty"><b>No dealers saved yet.</b><br>' + (ed ? 'Load the ' + 50 + ' dealers from your July sheet (with their follow-up dates and samples), or add your first dealer.<div class="row" style="justify-content:center;margin-top:14px"><button class="btn primary" data-dx="seed">Load existing dealers</button><button class="btn" data-dx="newdealer">Add a dealer</button></div>' : 'Ask an editor to add dealers.') + '</div>'; return;
    }
    h += '<div class="tabs" role="tablist">' + [['list', 'Dealers'], ['fu', 'Follow-ups' + (st.overdue ? ' (' + st.overdue + ')' : '')], ['samples', 'Samples' + (st.tosend ? ' (' + st.tosend + ')' : '')], ['catalog', 'Catalog']].map(function (t) { return '<button role="tab" data-dx="tab" data-id="' + t[0] + '" class="' + (ST.tab === t[0] ? 'on' : '') + '">' + t[1] + '</button>'; }).join('') + '</div>';
    h += ST.tab === 'fu' ? tabFollow() : ST.tab === 'samples' ? tabSamples() : ST.tab === 'catalog' ? tabCatalog() : tabList(st);
    el.innerHTML = h;
  }

  function tabList(st) {
    var f = ST.f, q = f.q.toLowerCase(), t = T(), ed = NH.canEdit();
    var FL = { overdue: 'Follow-up overdue', pending: 'Samples to be sent', update: 'Needs sample update', nosample: 'No samples yet', noorder: 'Has samples, no order yet', nofollow: 'No follow-up date', noowner: 'No owner', nocity: 'No city', othertype: 'Type “Other”' };
    function has(d, v, k) {
      return k === 'overdue' ? v.overdue : k === 'pending' ? v.pending.length : k === 'update' ? v.missing.length : k === 'nosample' ? !v.any : k === 'noorder' ? (v.any && !v.lastOrder) :
        k === 'nofollow' ? (!d.next_follow && d.stage !== 'Inactive') : k === 'noowner' ? !d.owners : k === 'nocity' ? !d.city : k === 'othertype' ? d.type === 'Other' : true;
    }
    var list = S.dealers.filter(function (d) {
      var v = DV[d.id];
      if (f.type && d.type !== f.type) return false;
      if (f.stage && d.stage !== f.stage) return false;
      if (f.owner && !mine(d, f.owner)) return false;
      if (f.flag && !has(d, v, f.flag)) return false;
      return !q || [d.name, d.contact, d.phone, d.city, d.address, d.notes, d.owners].join(' ').toLowerCase().indexOf(q) >= 0;
    });
    var cmp = { name: function (a, b) { return a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1; },
      next: function (a, b) { return (a.next_follow || '9999') < (b.next_follow || '9999') ? -1 : 1; },
      value: function (a, b) { return DV[b.id].qv - DV[a.id].qv; },
      order: function (a, b) { return (DV[b.id].lastOrder || '') < (DV[a.id].lastOrder || '') ? -1 : 1; } };
    list.sort(cmp[ST.sort] || cmp.name); ST.order = list.map(function (d) { return d.id; });
    var h = '<div class="kpis k6" style="margin-bottom:14px"><div class="kpi"><div class="l">Dealers</div><div class="n">' + st.dealers + '</div></div><div class="kpi"><div class="l">Active dealers</div><div class="n" style="color:var(--good)">' + st.active + '</div></div><div class="kpi"><div class="l">Follow-ups overdue</div><div class="n"' + (st.overdue ? ' style="color:var(--bad)"' : '') + '>' + st.overdue + '</div><div class="d">' + (st.qOverdue ? 'incl. ' + st.qOverdue + ' quotation' + (st.qOverdue > 1 ? 's' : '') : 'dealers and quotes') + '</div></div><div class="kpi"><div class="l">Samples to be sent</div><div class="n">' + st.tosend + '</div><div class="d">dealers waiting</div></div><div class="kpi key"><div class="l">Sample updates needed</div><div class="n">' + st.upd + '</div><div class="d">missing new codes</div></div></div>';
    // clean-up helper: shows only while there is something to tidy
    var cu = Object.keys(FL).filter(function (k) { return ['noowner', 'nocity', 'othertype', 'nofollow'].indexOf(k) >= 0; }).map(function (k) { var n = S.dealers.filter(function (d) { return has(d, DV[d.id], k); }).length; return [k, n]; }).filter(function (x) { return x[1]; });
    var noOrig = !S.catalog.some(function (c) { return !c.added; });
    if ((cu.length || noOrig) && ed) h += '<div class="card" style="margin-bottom:14px"><h2>Tidy up your dealer data</h2><div class="row">' + cu.map(function (x) { return '<button class="btn sm' + (f.flag === x[0] ? ' primary' : '') + '" data-dx="flag" data-id="' + x[0] + '">' + e(FL[x[0]]) + ' · ' + x[1] + '</button>'; }).join('') + (cu.some(function (x) { return x[0] === 'nofollow'; }) ? '<button class="btn sm primary" data-dx="sched">Schedule undated follow-ups…</button>' : '') + '</div>' + (cu.length ? '<p class="note" style="margin:8px 0 0">Click a group to filter, then use <b>Edit</b> and <b>Save &amp; next</b> to fix them one after another.</p>' : '') + (noOrig ? '<p class="note" style="margin:8px 0 0;color:var(--warn)">The catalog has no original sample codes yet. Add them under Catalog (tick “Original set”) so “needs update” is exact.</p>' : '') + '</div>';
    function opt(a, v) { return a.map(function (x) { return '<option' + (x === v ? ' selected' : '') + '>' + e(x) + '</option>'; }).join(''); }
    h += '<div class="row" style="margin-bottom:12px"><input class="inp" id="dq" type="search" placeholder="Search dealers…" value="' + e(f.q) + '" style="min-width:200px;flex:1"><select class="sel" id="dtype"><option value="">All types</option>' + opt(TYPES, f.type) + '</select><select class="sel" id="dstage"><option value="">All stages</option>' + opt(STAGES, f.stage) + '</select><select class="sel" id="down"><option value="">All owners</option>' + opt(ownerList(), f.owner) + '</select><select class="sel" id="dflag"><option value="">Everything</option>' + Object.keys(FL).map(function (k) { return '<option value="' + k + '"' + (f.flag === k ? ' selected' : '') + '>' + FL[k] + '</option>'; }).join('') + '</select><select class="sel" id="dsort" aria-label="Sort">' + [['name', 'Sort: name'], ['next', 'Sort: next follow-up'], ['value', 'Sort: quote value'], ['order', 'Sort: last order (quiet first)']].map(function (x) { return '<option value="' + x[0] + '"' + (ST.sort === x[0] ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select></div>';
    if (!list.length) return h + '<div class="card empty">No dealers match these filters.</div>';
    h += '<div class="rows"><div class="dh-row"><div>Dealer</div><div>Stage</div><div>Follow-up</div><div>Samples</div><div>Business</div><div></div></div>';
    list.slice(0, ST.limit).forEach(function (d) {
      var v = DV[d.id], cls = v.overdue ? ' late' : v.today ? ' today' : '';
      var sm = v.pending.length ? chip('To send', 'info') + ' ' : '';
      sm += v.any ? '<b>' + v.count + '</b> <span class="muted">' + (v.full ? 'samples' : 'partial') + '</span>' : '<span class="muted">No samples</span>';
      if (v.missing.length) sm += ' ' + chip(v.missing.length + ' to update', 'warn');
      var biz = v.lk.quotes.length ? '<b>PKR ' + short(v.qv) + '</b> <span class="muted">· ' + v.lk.quotes.length + ' quote' + (v.lk.quotes.length === 1 ? '' : 's') + '</span>' : '<span class="muted">No quotes</span>';
      biz += '<div class="muted">' + (v.lastOrder ? 'Last order ' + e(dd(v.lastOrder)) : v.any ? 'No order yet' : '') + '</div>';
      h += '<div class="dr' + cls + '" data-dx="open" data-id="' + e(d.id) + '"><div class="dr-main"><b>' + e(d.name) + '</b><div class="muted">' + e([d.type, d.city, d.owners].filter(Boolean).join(' · ')) + '</div></div><div class="dr-stage">' + stagePill(d.stage) + '</div><div class="dr-fu">' + fuChip(d.next_follow) + '<div class="muted">' + (v.last ? 'Last: ' + e(ago(v.last)) : 'Never contacted') + '</div></div><div class="dr-sm">' + sm + '</div><div class="dr-biz">' + biz + '</div><div class="dr-act">' + callBtns(d.phone) + (ed ? '<button class="btn sm primary" data-dx="log" data-id="' + e(d.id) + '">Log</button> <button class="btn sm" data-dx="editdealer" data-id="' + e(d.id) + '">Edit</button>' : '') + '</div></div>';
    });
    h += '</div>';
    if (list.length > ST.limit) h += '<div class="row" style="margin-top:10px"><button class="btn" data-dx="more">Show 50 more</button><span class="note">Showing ' + ST.limit + ' of ' + list.length + ' dealers.</span></div>';
    else h += '<p class="note" style="margin-top:8px">' + list.length + ' of ' + S.dealers.length + ' dealers. Click a dealer to log a follow-up, see samples, visits and quotations.</p>';
    return h;
  }
  function tabFollow() {
    var t = T(), wk = NH.addDays(t, 7), g = { o: [], t: [], w: [], l: [], n: [] }, f = ST.f, ed = NH.canEdit();
    queue().forEach(function (it) {
      if (f.owner && !ownsItem(it, f.owner)) return;
      var n = it.date; (!n ? g.n : n < t ? g.o : n === t ? g.t : n <= wk ? g.w : g.l).push(it);
    });
    function by(a, b) { return a.date < b.date ? -1 : 1; }
    g.o.sort(by); g.t.sort(by); g.w.sort(by); g.l.sort(by);
    g.n.sort(function (a, b) { return (a.last || '') < (b.last || '') ? -1 : 1; });
    var P = [['o', 'Overdue', 'bad'], ['t', 'Today', 'warn'], ['w', 'Next 7 days', 'info'], ['l', 'Later', ''], ['n', 'No date set', '']];
    var h = '<div class="row" style="margin-bottom:12px"><select class="sel" id="down"><option value="">All owners</option>' + ownerList().map(function (x) { return '<option' + (x === f.owner ? ' selected' : '') + '>' + e(x) + '</option>'; }).join('') + '</select><div class="chips" style="margin:0"><button class="cp' + (!ST.qf ? ' on' : '') + '" data-dx="qf" data-id="">All</button>' + P.map(function (x) { return '<button class="cp' + (ST.qf === x[0] ? ' on' : '') + '" data-dx="qf" data-id="' + x[0] + '">' + x[1] + ' · ' + g[x[0]].length + '</button>'; }).join('') + '</div>' + (ed && g.n.length ? '<button class="btn sm" data-dx="sched">Schedule undated…</button>' : '') + '</div>';
    function card(it) {
      var od = it.date && it.date < t, cls = od ? ' late' : it.date === t ? ' today' : '', b = callBtns(it.phone);
      if (it.kind === 'dealer') b += (ed ? '<button class="btn sm primary" data-dx="log" data-id="' + e(it.id) + '">Log</button> <button class="btn sm" data-dx="nf" data-id="' + e(it.id) + '" data-n="7" title="Move the next follow-up to a week from today">+1 week</button> ' : '');
      else b += (ed ? '<button class="btn sm" data-dx="qnf" data-id="' + e(it.id) + '" data-n="7">+1 week</button> <button class="btn sm" data-dx="qset" data-id="' + e(it.id) + '" data-s="Won">Won</button> <button class="btn sm" data-dx="qset" data-id="' + e(it.id) + '" data-s="Lost">Lost</button> ' : '') + '<button class="btn sm primary" data-dx="qopen" data-id="' + e(it.id) + '">Open quote</button>';
      var main = (it.kind === 'quote' ? '<span class="pill g-quote" style="margin-right:6px">Quote</span>' : '') + '<b>' + e(it.title) + '</b><div class="muted">' + e(it.sub) + '</div>';
      return '<div class="fr' + cls + '"><div class="fr-main"' + (it.kind === 'dealer' ? ' data-dx="open" data-id="' + e(it.id) + '" style="cursor:pointer"' : '') + '>' + main + '</div><div class="fr-due">' + fuChip(it.date) + '<div class="muted">' + (it.last ? (it.kind === 'quote' ? 'Quoted ' : 'Last: ') + e(ago(it.last)) : 'Never contacted') + '</div></div><div class="fr-note">' + (it.out ? outChip(it.out) + ' ' : '') + e(String(it.note || '').slice(0, 130)) + (it.step ? '<div class="step">Next: ' + e(it.step) + '</div>' : '') + '</div><div class="fr-act">' + b + '</div></div>';
    }
    var any = false;
    P.forEach(function (x) {
      if (ST.qf && ST.qf !== x[0] || !g[x[0]].length) return; any = true;
      h += '<h3 class="gh' + (x[2] ? ' ' + x[2] : '') + '">' + x[1] + ' <span class="muted">(' + g[x[0]].length + ')</span></h3><div class="rows">' + g[x[0]].map(card).join('') + '</div>';
    });
    if (!any) h += '<div class="card empty">Nothing here. ' + (ST.qf ? 'Pick “All” to see every group.' : 'No follow-ups pending.') + '</div>';
    return h;
  }
  function dispRow(p, o) {
    var d = S.dealers.filter(function (x) { return x.id === p.dealer_id; })[0], ed = NH.canEdit();
    var b = p.photo ? '<button class="btn sm" data-dx="photo" data-id="' + e(p.photo) + '">Receipt</button> ' : '';
    if (ed) {
      if (p.status === 'To be sent') b += '<button class="btn sm" data-dx="dset" data-id="' + e(p.id) + '" data-s="Sent">Sent</button> ';
      if (p.status === 'To be sent' || p.status === 'Sent') b += '<button class="btn sm primary" data-dx="dset" data-id="' + e(p.id) + '" data-s="Delivered">Delivered</button> ';
      if (p.status === 'Delivered') b += '<button class="btn sm" data-dx="dset" data-id="' + e(p.id) + '" data-s="Returned">Returned</button> ';
      b += '<button class="btn sm" data-dx="dedit" data-id="' + e(p.id) + '">Edit</button> <button class="btn sm danger" data-dx="ddel" data-id="' + e(p.id) + '" aria-label="Delete dispatch">✕</button>';
    }
    var pillc = { 'To be sent': 'sample', 'Sent': 'followup', 'Delivered': 'sale', 'Returned': 'closed' }[p.status] || 'visit';
    return '<tr>' + (o && o.dealer ? '<td><b>' + (d ? '<a href="#dealers" data-dx="open" data-id="' + e(d.id) + '">' + e(d.name) + '</a>' : '?') + '</b></td>' : '') + '<td class="num" style="white-space:nowrap">' + e(dd(p.date)) + '</td><td>' + e(p.kind) + '</td><td><span class="pill g-' + pillc + '">' + e(p.status) + '</span></td><td class="num">' + (p.qty || '') + '</td><td class="rem">' + (p.codes ? '<div class="mono">' + e(p.codes) + '</div>' : '') + e([p.method, p.by_person, p.return_due ? 'return due ' + dd(p.return_due) : '', p.notes].filter(Boolean).join(' · ')) + '</td><td style="white-space:nowrap;text-align:right">' + b + '</td></tr>';
  }
  function stockCard() {
    var ed = NH.canEdit(), si = stockInfo(), L = (S.stock || []).slice().sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : (b.created || 0) - (a.created || 0); });
    var h = '<div class="card" style="margin-bottom:14px"><h2>Full-set stock</h2>';
    if (!S.stockOk) return h + '<p class="note">Stock tracking needs the latest <code>supabase.sql</code> (run it once in Supabase, then reload).</p></div>';
    if (!si) h += '<p class="note" style="margin:0 0 10px">Enter how many complete sample sets you have right now. After that every full-set dispatch you mark sent or delivered reduces the count automatically, and you see when to reorder.</p>';
    else {
      var low = si.avail < 0 ? 'bad' : si.avail <= si.level ? 'warn' : 'good', msg = si.avail < 0 ? 'Short by ' + (-si.avail) + ' sets: reorder now' : si.avail <= si.level ? 'At or below reorder level: plan a reorder' : 'Stock is fine';
      h += '<div class="kpis k6" style="margin-bottom:10px"><div class="kpi"><div class="l">On hand</div><div class="n">' + si.on + '</div><div class="d">since ' + e(dd(si.op.date)) + '</div></div><div class="kpi"><div class="l">Promised (to be sent)</div><div class="n">' + si.res + '</div></div><div class="kpi key"><div class="l">Available</div><div class="n" style="color:var(--' + low + ')">' + si.avail + '</div><div class="d">' + e(msg) + '</div></div><div class="kpi"><div class="l">Reorder level</div><div class="n">' + si.level + '</div></div></div>';
    }
    if (ed) h += '<form id="stform" class="row" autocomplete="off"><select class="sel" id="st-kind">' + (si ? '<option>Received</option><option>Written off</option><option>Reorder level</option><option>Opening</option>' : '<option>Opening</option>') + '</select><input class="inp" type="number" min="0" id="st-qty" placeholder="Sets" required style="width:100px"><input class="inp" type="date" id="st-date" value="' + T() + '"><input class="inp" id="st-note" placeholder="Note (optional)" style="flex:1;min-width:140px"><button class="btn primary" type="submit">' + (si ? 'Add entry' : 'Save opening stock') + '</button></form><p class="note" style="margin:6px 0 0">“Opening” resets the starting count. Only full sets are counted; partial and update dispatches do not use up stock.</p>';
    if (L.length) h += '<div class="tw" style="margin-top:10px"><table><thead><tr><th>Date</th><th>Entry</th><th class="r">Sets</th><th>Note</th><th></th></tr></thead><tbody>' + L.slice(0, 8).map(function (x) { return '<tr><td class="num">' + e(dd(x.date)) + '</td><td>' + e(x.kind) + '</td><td class="r">' + x.qty + '</td><td class="rem">' + e(x.note) + '</td><td style="text-align:right">' + (ed ? '<button class="btn sm danger" data-dx="stdel" data-id="' + e(x.id) + '" aria-label="Delete entry">✕</button>' : '') + '</td></tr>'; }).join('') + '</tbody></table></div>';
    return h + '</div>';
  }
  function tabSamples() {
    var ed = NH.canEdit(), t = T();
    var pend = S.dispatches.filter(function (p) { return p.status === 'To be sent'; });
    var upd = S.dealers.filter(function (d) { return d.stage !== 'Inactive' && DV[d.id].missing.length; });
    var tran = S.dispatches.filter(function (p) { return p.status === 'Sent' || (p.return_due && p.status !== 'Returned'); });
    var rec = S.dispatches.filter(function (p) { return p.status === 'Delivered' || p.status === 'Returned'; }).sort(function (a, b) { return (b.date || '') > (a.date || '') ? 1 : -1; }).slice(0, 25);
    var th = '<thead><tr><th>Dealer</th><th>Date</th><th>Type</th><th>Status</th><th>Qty</th><th>Codes / details</th><th></th></tr></thead>';
    var h = stockCard() + '<div class="card" style="margin-bottom:14px"><h2>To be sent <span class="muted">(' + pend.length + ')</span></h2>' + (pend.length ? '<div class="tw"><table>' + th + '<tbody>' + pend.map(function (p) { return dispRow(p, { dealer: 1 }); }).join('') + '</tbody></table></div>' : '<div class="empty">Nothing waiting to be sent.</div>') + '</div>';
    h += '<div class="card" style="margin-bottom:14px"><div class="row" style="justify-content:space-between"><h2 style="margin:0">Dealers whose samples need updating <span class="muted">(' + upd.length + ')</span></h2>' + (ed && upd.length ? '<button class="btn sm primary" data-dx="bulkupd">Create update dispatch for all ' + upd.length + '</button>' : '') + '</div>';
    h += upd.length ? '<div class="tw"><table><thead><tr><th>Dealer</th><th>Missing codes</th><th></th></tr></thead><tbody>' + upd.map(function (d) { var m = DV[d.id].missing; return '<tr><td><b>' + e(d.name) + '</b><div class="muted">' + e(d.owners) + '</div></td><td class="mono">' + e(m.join(', ')) + ' <span class="muted">(' + m.length + ')</span></td><td style="text-align:right">' + (ed ? '<button class="btn sm" data-dx="mkupd" data-id="' + e(d.id) + '">Create dispatch</button>' : '') + '</td></tr>'; }).join('') + '</tbody></table></div>' : '<div class="empty">Every dealer with a full set holds all active samples. 🎉</div>';
    h += '<p class="note" style="margin-top:8px">A dealer is checked against the Catalog: if a new code is added there, every dealer who got the full set before it appears here until the update is sent.</p></div>';
    if (tran.length) h += '<div class="card" style="margin-bottom:14px"><h2>In transit / return due</h2><div class="tw"><table>' + th + '<tbody>' + tran.map(function (p) { return dispRow(p, { dealer: 1 }); }).join('') + '</tbody></table></div></div>';
    h += '<div class="card"><h2>Recent deliveries</h2>' + (rec.length ? '<div class="tw"><table>' + th + '<tbody>' + rec.map(function (p) { return dispRow(p, { dealer: 1 }); }).join('') + '</tbody></table></div>' : '<div class="empty">None yet.</div>') + '</div>';
    return h;
  }

  function tabCatalog() {
    var ed = NH.canEdit(), cat = S.catalog.slice().sort(function (a, b) { return (a.added || '') < (b.added || '') ? -1 : a.id < b.id ? -1 : 1; });
    var fullDealers = S.dealers.filter(function (d) { return DV[d.id].full; });
    var h = '<div class="card" style="margin-bottom:14px"><h2>Sample catalog</h2><p class="note" style="margin:0 0 10px">The list of sample codes dealers should hold. The original set is what every dealer received first. When a new design launches, add it here with today’s date: dealers who got the full set earlier will show up under Samples → needs updating.</p>';
    if (ed) h += '<form id="catform" class="form" autocomplete="off"><label class="field full">Sample codes (one or many, separated by commas, spaces or new lines)<textarea id="c-codes" required placeholder="e.g. 2118, 2117, 2120"></textarea></label><label class="field">Batch name<input id="c-batch" placeholder="e.g. Original set, New samples (Dec 2026)"></label><label class="field">Added on<input type="date" id="c-added" value="' + T() + '"></label><label class="field" style="flex-direction:row;align-items:center;gap:8px;align-self:end"><input type="checkbox" id="c-orig" style="width:auto"> Original set (all existing dealers already have it)</label><div class="full"><button class="btn primary" type="submit">Add to catalog</button></div></form>';
    h += '</div>';
    if (!cat.length) return h + '<div class="card empty">No codes in the catalog yet. Add the original set first, then every new launch.</div>';
    h += '<div class="tw"><table><thead><tr><th>Code</th><th>Name</th><th>Batch</th><th>Added</th><th>Status</th><th>Held by</th><th></th></tr></thead><tbody>';
    cat.forEach(function (c) {
      var n = fullDealers.filter(function (d) { return DV[d.id].held[c.id]; }).length;
      h += '<tr><td class="mono"><b>' + e(c.id) + '</b></td><td>' + e(c.name) + '</td><td>' + e(c.batch) + '</td><td class="num">' + (c.added ? e(dd(c.added)) : 'Original set') + '</td><td>' + (c.status === 'Discontinued' ? '<span class="pill g-closed">Discontinued</span>' : '<span class="pill g-sale">Active</span>') + '</td><td class="num">' + n + ' of ' + fullDealers.length + '</td><td style="text-align:right;white-space:nowrap">' + (ed ? '<button class="btn sm" data-dx="ctoggle" data-id="' + e(c.id) + '">' + (c.status === 'Discontinued' ? 'Reactivate' : 'Discontinue') + '</button> <button class="btn sm danger" data-dx="cdel" data-id="' + e(c.id) + '" aria-label="Remove code">✕</button>' : '') + '</td></tr>';
    });
    return h + '</tbody></table></div>';
  }

  /* ---- dialog ---- */
  function dlg() { return $('ddlg'); }
  function open(html) { var d = dlg(); d.innerHTML = html; if (!d.open) d.showModal(); }
  function close() { ST.mode = ''; ST.id = null; if (dlg().open) dlg().close(); }
  function dealer(id) { return S.dealers.filter(function (x) { return x.id === id; })[0]; }
  function opt(a, v) { return a.map(function (x) { return '<option' + (x === v ? ' selected' : '') + '>' + e(x) + '</option>'; }).join(''); }
  function head(t) { return '<div class="dh"><h2>' + t + '</h2><button type="button" data-dx="close" aria-label="Close">×</button></div>'; }

  function perfBlock(v) {
    var lk = v.lk, h = '<h3 style="margin:20px 0 8px;font-size:14px">Business from this dealer</h3><div class="row" style="gap:26px;margin-bottom:8px"><div><div class="note">Visits</div><b>' + lk.visits.length + '</b></div><div><div class="note">Quotations</div><b>' + lk.quotes.length + '</b> <span class="muted">PKR ' + NH.fmt(v.qv) + '</span></div><div><div class="note">Won</div><b>PKR ' + NH.fmt(v.won) + '</b></div><div><div class="note">Last order</div><b>' + (v.lastOrder ? e(NH.dDay(v.lastOrder)) : '–') + '</b></div></div>';
    if (!lk.visits.length && !lk.quotes.length) return h + '<p class="note">No visits or quotations matched yet. They link automatically when a visit’s Dealer, Reference or Architect field, or a quotation’s client name, contains this dealer’s name.</p>';
    var qs = lk.quotes.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; }).slice(0, 6), vs = lk.visits.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; }).slice(0, 6);
    if (qs.length) h += '<div class="tw" style="margin-bottom:8px"><table><tbody>' + qs.map(function (q) { return '<tr><td><b>#' + e(q.no) + '</b> ' + e(q.client || '') + '</td><td class="num">' + e(dd(q.date)) + '</td><td class="r">PKR ' + NH.fmt(q.total) + '</td><td><span class="pill p-' + e(q.status) + '">' + e(q.status) + '</span></td><td style="text-align:right"><button class="btn sm" data-dx="qopen" data-id="' + e(q.no) + '">Open</button></td></tr>'; }).join('') + '</tbody></table></div>';
    if (vs.length) h += '<div class="tw"><table><tbody>' + vs.map(function (x) { return '<tr><td class="num">' + e(dd(x.date)) + '</td><td><b>' + e(x.client) + '</b><div class="muted">' + e(x.salesperson || '') + '</div></td><td><span class="pill g-' + NHS.group(x.status) + '">' + e(x.status) + '</span></td><td class="rem">' + e(String(x.remarks || x.interest || '').slice(0, 90)) + '</td></tr>'; }).join('') + '</tbody></table></div>';
    return h;
  }
  function picker(id, list, cur) {
    return '<input type="hidden" id="' + id + '" value="' + e(cur) + '"><div class="chips">' + list.map(function (x) { return '<button type="button" class="cp' + (x === cur ? ' on' : '') + '" data-dx="pick" data-k="' + id + '" data-v="' + e(x) + '">' + e(x) + '</button>'; }).join('') + '</div>';
  }
  function logForm(d, v) {
    var t = T(), fut = d.next_follow && d.next_follow > t ? d.next_follow : '';
    return '<form id="dlog" autocomplete="off"><div class="lf-l">What happened</div>' + picker('l-kind', KINDS, 'Call') + '<div class="lf-l">Outcome</div>' + picker('l-out', OUTC.map(function (x) { return x[0]; }), '') +
      '<label class="field">Note<textarea id="l-note" placeholder="What was said, what he needs, what we promised…"></textarea></label>' +
      '<div class="lf-l" style="margin-top:12px">Next follow-up</div><div class="row" style="margin:4px 0 8px"><input type="date" class="inp" id="l-next" value="' + fut + '" style="width:auto"><button type="button" class="btn sm" data-dx="lnext" data-n="1">Tomorrow</button><button type="button" class="btn sm" data-dx="lnext" data-n="3">3 days</button><button type="button" class="btn sm" data-dx="lnext" data-n="7">1 week</button><button type="button" class="btn sm" data-dx="lnext" data-n="14">2 weeks</button><button type="button" class="btn sm" data-dx="lnext" data-n="30">1 month</button><button type="button" class="btn sm" data-dx="lnext" data-n="0">None needed</button></div>' +
      '<label class="field"><span>Next step <span class="muted">(what to do next time)</span></span><input id="l-step" placeholder="e.g. Send price list, bring the new samples"></label>' +
      '<div class="form" style="margin-top:10px"><label class="field">Date of contact<input type="date" id="l-date" value="' + t + '" required></label><label class="field">By<input id="l-by" list="dl-own" value="' + e((d.owners || '').split(',')[0].trim()) + '"></label></div><datalist id="dl-own">' + ownerList().map(function (o) { return '<option value="' + e(o) + '">'; }).join('') + '</datalist>' +
      '<div class="row" style="margin-top:12px"><button class="btn primary" type="submit">Save follow-up</button><span class="note">Picking an outcome suggests the next date. You can change it.</span></div></form>';
  }
  function quickLog(id) {
    var d = dealer(id); if (!d) return; DV = derive(); var v = DV[id], a0 = v.A[0];
    ST.mode = 'qlog'; ST.id = id;
    open(head('Log follow-up · ' + e(d.name)) + '<div class="db"><div class="ctx"><div class="row">' + callBtns(d.phone) + stagePill(d.stage) + '<span class="muted">' + e([d.type, d.city, d.owners].filter(Boolean).join(' · ')) + '</span></div><div style="margin-top:6px">' + (v.last ? 'Last contact <b>' + e(ago(v.last)) + '</b>' + (a0 ? ' · ' + outChip(a0.outcome) + ' ' + e(String(a0.note || '').replace(/^Imported from sheet:? ?/, '').slice(0, 140)) : '') : 'Not contacted yet') + (a0 && a0.next_step ? '<div class="step">Planned: ' + e(a0.next_step) + '</div>' : '') + '</div>' + (v.pending.length ? '<div class="muted" style="margin-top:4px">Samples waiting to be sent</div>' : '') + '</div>' + logForm(d, v) + '</div>');
    $('l-note').focus();
  }
  function detail(id, tab) {
    var d = dealer(id); if (!d) { close(); return; }
    if (tab) ST.dtab = tab; ST.mode = 'detail'; ST.id = id; DV = derive(); var v = DV[id], ed = NH.canEdit(), t = T(), a0 = v.A[0];
    var h = head(e(d.name) + ' ' + stagePill(d.stage)) + '<div class="db"><div class="row" style="margin-bottom:4px">' + callBtns(d.phone) + (ed ? '<button class="btn sm primary" data-dx="dtab" data-id="fu" data-focus="1">Log follow-up</button><button class="btn sm" data-dx="newdisp" data-id="' + e(id) + '">New dispatch</button><button class="btn sm" data-dx="editdealer" data-id="' + e(id) + '">Edit dealer</button>' : '') + '<span class="muted">' + e([d.type, d.city, d.owners].filter(Boolean).join(' · ')) + '</span></div>';
    h += '<div class="tiles"><div class="tile"><div class="l">Next follow-up</div><div class="v">' + fuChip(d.next_follow) + '</div>' + (d.next_follow ? '<div class="muted">' + e(NH.dDay(d.next_follow)) + '</div>' : '') + (ed ? '<div class="row" style="gap:4px;margin-top:6px"><button class="btn sm" data-dx="nf" data-id="' + e(id) + '" data-n="3">+3d</button><button class="btn sm" data-dx="nf" data-id="' + e(id) + '" data-n="7">+1w</button><button class="btn sm" data-dx="nf" data-id="' + e(id) + '" data-n="0">Clear</button></div>' : '') + '</div>' +
      '<div class="tile"><div class="l">Last contact</div><div class="v">' + (v.last ? e(ago(v.last)) : 'Never') + '</div><div class="muted">' + (a0 ? outChip(a0.outcome) + ' ' + e(a0.kind) : '') + '</div></div>' +
      '<div class="tile"><div class="l">Samples</div><div class="v">' + (v.any ? v.count + (v.full ? '' : ' (partial)') : 'None') + '</div><div class="muted">' + (v.pending.length ? chip('To send', 'info') + ' ' : '') + (v.missing.length ? chip(v.missing.length + ' to update', 'warn') : v.any ? 'Up to date' : '') + '</div></div>' +
      '<div class="tile"><div class="l">Business</div><div class="v">' + (v.qv ? 'PKR ' + short(v.qv) : '–') + '</div><div class="muted">' + v.lk.quotes.length + ' quotes · ' + (v.lastOrder ? 'last order ' + e(dd(v.lastOrder)) : 'no order yet') + '</div></div></div>';
    h += '<div class="tabs">' + [['fu', 'Follow-ups (' + v.A.length + ')'], ['samples', 'Samples' + (v.pending.length ? ' •' : '')], ['biz', 'Business'], ['det', 'Details']].map(function (x) { return '<button type="button" data-dx="dtab" data-id="' + x[0] + '" class="' + (ST.dtab === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</div>';
    if (ST.dtab === 'samples') {
      h += '<div class="row" style="margin-bottom:8px"><span>' + (v.any ? '<b>' + v.count + '</b> samples' + (v.full ? ' (full set)' : ' (partial set, codes not fully recorded)') : 'No samples delivered yet') + '</span>' + (ed ? '<button class="btn sm" data-dx="newdisp" data-id="' + e(id) + '">+ New dispatch</button>' : '') + '</div>';
      if (v.missing.length) h += '<div class="msg" style="background:var(--warn-soft);color:var(--warn);margin-bottom:8px">Missing ' + v.missing.length + ' active sample' + (v.missing.length > 1 ? 's' : '') + ': <b class="mono">' + e(v.missing.join(', ')) + '</b>' + (ed ? ' <button class="btn sm" data-dx="mkupd" data-id="' + e(id) + '">Create update dispatch</button>' : '') + '</div>';
      h += v.P.length ? '<div class="tw"><table><thead><tr><th>Date</th><th>Type</th><th>Status</th><th>Qty</th><th>Codes / details</th><th></th></tr></thead><tbody>' + v.P.map(function (p) { return dispRow(p); }).join('') + '</tbody></table></div>' : '<p class="note">No dispatches recorded.</p>';
    } else if (ST.dtab === 'biz') {
      h += perfBlock(v);
    } else if (ST.dtab === 'det') {
      h += '<div class="form" style="margin-bottom:12px">' + [['Type', d.type], ['City', d.city], ['Owner', d.owners], ['Contact person', d.contact], ['Phone', d.phone], ['Priority', d.priority], ['Address', d.address]].map(function (x) { return '<div><div class="note">' + x[0] + '</div><div>' + (x[1] ? e(x[1]) : '<span class="muted">–</span>') + '</div></div>'; }).join('') + (d.notes ? '<div class="full"><div class="note">Notes</div><div>' + e(d.notes) + '</div></div>' : '') + '</div>' +
        (ed ? '<label class="field" style="max-width:260px">Stage<select id="dd-stage">' + opt(STAGES, d.stage) + '</select></label><div class="row" style="margin-top:14px;justify-content:space-between"><span></span><button class="btn sm danger" data-dx="deldealer" data-id="' + e(id) + '">Delete dealer</button></div>' : '');
    } else {
      if (ed) h += logForm(d, v);
      h += '<h3 class="gh" style="margin-top:20px">History</h3>' + (v.A.length ? '<ul class="tl">' + v.A.map(function (a) { return '<li><div><b>' + e(dd(a.date)) + '</b> ' + chip(a.kind) + ' ' + outChip(a.outcome) + (a.by_person ? ' <span class="muted">' + e(a.by_person) + '</span>' : '') + (ed ? ' <button class="btn sm danger" data-dx="adel" data-id="' + e(a.id) + '" aria-label="Delete entry">✕</button>' : '') + '</div>' + (a.note ? '<div>' + e(a.note) + '</div>' : '') + (a.next_step ? '<div class="step">Next step: ' + e(a.next_step) + '</div>' : '') + '</li>'; }).join('') + '</ul>' : '<p class="note">No follow-ups logged yet.</p>');
    }
    open(h + '</div>');
  }
  function dealerForm(id) {
    var d = id ? dealer(id) : {}, ed = !!id; ST.mode = 'dform'; ST.id = id || null;
    function inp(k, l, x) { return '<label class="field">' + l + '<input id="df-' + k + '" value="' + e(d[k] || '') + '" ' + (x || '') + '></label>'; }
    var cities = Array.from(new Set(S.dealers.map(function (x) { return x.city; }).filter(Boolean)));
    open(head(ed ? 'Edit dealer' : 'New dealer') + '<div class="db"><form id="dform" autocomplete="off"><div class="form">' + inp('name', 'Dealer / firm name *', 'required') + '<label class="field">Type<select id="df-type">' + opt(TYPES, d.type || 'Other') + '</select></label>' + inp('contact', 'Contact person') + inp('phone', 'Phone', 'inputmode="tel"') + inp('city', 'City', 'list="dl-city"') + inp('owners', 'Owner (sales person)', 'placeholder="e.g. Kamran, Sajawal"') + '<label class="field">Stage<select id="df-stage">' + opt(STAGES, d.stage || 'Lead') + '</select></label><label class="field">Priority<select id="df-priority">' + opt(['High', 'Normal', 'Low'], d.priority || 'Normal') + '</select></label><label class="field">Next follow-up<input type="date" id="df-next" value="' + e(d.next_follow || '') + '"></label><label class="field full">Address<input id="df-address" value="' + e(d.address || '') + '"></label><label class="field full">Notes<textarea id="df-notes">' + e(d.notes || '') + '</textarea></label></div><datalist id="dl-city">' + cities.map(function (c) { return '<option value="' + e(c) + '">'; }).join('') + '</datalist><div class="row" style="margin-top:16px"><button class="btn primary" type="submit">' + (ed ? 'Save changes' : 'Save dealer') + '</button>' + (ed && ST.queue.indexOf(id) >= 0 && ST.queue.indexOf(id) < ST.queue.length - 1 ? '<button class="btn" type="submit" data-next>Save &amp; next (' + (ST.queue.length - ST.queue.indexOf(id) - 1) + ' left)</button>' : '') + '<button type="button" class="btn" data-dx="' + (ed ? 'dback' : 'close') + '" data-id="' + e(id || '') + '">Cancel</button></div></form></div>');
  }

  function dispForm(dealerId, p, pre) {
    ST.mode = 'dpform'; ST.id = dealerId; ST.editDisp = p ? p.id : null; var d = dealer(dealerId); p = p || pre || {};
    function inp(k, l, x, val) { return '<label class="field">' + l + '<input id="dp-' + k + '" value="' + e(val != null ? val : p[k] || '') + '" ' + (x || '') + '></label>'; }
    open(head((ST.editDisp ? 'Edit dispatch' : 'New dispatch') + ' · ' + e(d ? d.name : '')) + '<div class="db"><form id="dpform" autocomplete="off"><div class="form"><label class="field">Type<select id="dp-kind">' + opt(DKINDS, p.kind || 'Partial') + '</select></label><label class="field">Status<select id="dp-status">' + opt(DSTAT, p.status || 'Delivered') + '</select></label><label class="field">Date<input type="date" id="dp-date" value="' + e(p.date !== undefined ? p.date || '' : T()) + '"></label>' + inp('qty', 'Number of samples', 'type="number" min="0"', p.qty || '') + '<label class="field full">Sample codes<input id="dp-codes" value="' + e(p.codes || '') + '" placeholder="e.g. 2118, 2117, 2120 (leave empty for a full set if codes are not listed)"></label><label class="field">Sent how<input id="dp-method" list="dl-meth" value="' + e(p.method || '') + '"></label>' + inp('by_person', 'Sent by') + '<label class="field">Return due (if lent)<input type="date" id="dp-return" value="' + e(p.return_due || '') + '"></label><div class="field full"><span>Photo or receipt (optional)</span><input type="file" id="dp-file" accept="image/*,application/pdf"><input type="hidden" id="dp-photo" value="' + e(p.photo || '') + '"><span class="note" id="dp-fnote">' + (p.photo ? 'A file is attached. Choose another to replace it.' : 'Take a photo of the signed challan or receipt.') + '</span></div><label class="field full">Notes<textarea id="dp-notes">' + e(p.notes || '') + '</textarea></label></div><datalist id="dl-meth">' + METHODS.map(function (m) { return '<option value="' + e(m) + '">'; }).join('') + '</datalist><div class="row" style="margin-top:16px"><button class="btn primary" type="submit">Save dispatch</button><button type="button" class="btn" data-dx="dback" data-id="' + e(dealerId) + '">Cancel</button></div></form></div>');
  }

  /* ---- actions ---- */
  function nextFollow(id, n) { var d = dealer(id); if (!d) return; putDealer(d, { next_follow: n ? NH.addDays(T(), n) : '' }, n ? 'Next follow-up set to ' + dd(NH.addDays(T(), n)) : 'Follow-up cleared'); }
  function makeUpdate(id) {
    var d = dealer(id), v = DV[id]; if (!d || !v || !v.missing.length) return Promise.resolve();
    return save('POST', '/api/dispatches', { dealer_id: id, date: '', kind: 'Update (new samples)', status: 'To be sent', qty: v.missing.length, codes: v.missing.join(','), notes: 'Created from catalog: new samples this dealer does not hold yet.' }, 'Update dispatch created').then(function () { var d2 = dealer(id); if (d2) return putDealer(d2, { stage: raise(d2, 'Samples to be sent') }); });
  }
  function seed() {
    NH.toast('Loading existing dealers…');
    fetch('/dealers_seed.json').then(function (r) { return r.json(); }).then(function (s) {
      var seq = [['/api/catalog', s.catalog], ['/api/dealers', s.dealers], ['/api/dealer-activity', s.activity], ['/api/dispatches', s.dispatches]], p = Promise.resolve();
      seq.forEach(function (x) { for (var i = 0; i < x[1].length; i += 100) (function (c) { p = p.then(function () { return NH.api('POST', x[0], c); }); })(x[1].slice(i, i + 100)); });
      return p;
    }).then(function () { NH.toast('Existing dealers loaded'); return NH.reload(); }, function (er) { fail(er); });
  }

  function slots(n, start, per) {
    var out = [], d = NH.addDays(T(), start);
    while (out.length < n) { if (NH.parse(d).getDay() !== 0) for (var c = 0; c < per && out.length < n; c++) out.push(d); d = NH.addDays(d, 1); }
    return out;
  }
  function schedForm() {
    ST.mode = 'sched'; var q = queue().filter(function (it) { return !it.date; }), nd = q.filter(function (x) { return x.kind === 'dealer'; }).length, nq = q.length - nd;
    open(head('Schedule undated follow-ups') + '<div class="db"><form id="sform" autocomplete="off"><p class="note" style="margin-top:0">Spreads follow-up dates across working days (Sundays skipped) so nobody gets 50 calls on one morning. Open quotations go first, then dealers not contacted for the longest time.</p><div class="form"><label class="field">Start in (days from today)<input type="number" min="0" id="s-start" value="1"></label><label class="field">Follow-ups per day<input type="number" min="1" id="s-per" value="6"></label><label class="field" style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" id="s-d" checked style="width:auto"> Dealers (' + nd + ')</label><label class="field" style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" id="s-q" checked style="width:auto"> Open quotations (' + nq + ')</label></div><div class="row" style="margin-top:16px"><button class="btn primary" type="submit">Schedule</button><button type="button" class="btn" data-dx="close">Cancel</button></div></form></div>');
  }
  function compress(file) {
    return new Promise(function (res, rej) {
      if (file.type === 'application/pdf') return file.size > 2.5 * 1048576 ? rej(new Error('PDF too large (max 2.5 MB)')) : res(file);
      var img = new Image(), u = URL.createObjectURL(file);
      img.onload = function () { var sc = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u); c.toBlob(function (b) { b ? res(b) : rej(new Error('Could not read the image')); }, 'image/jpeg', 0.72); };
      img.onerror = function () { rej(new Error('Could not read the image')); }; img.src = u;
    });
  }
  function b64(blob) { return new Promise(function (res) { var r = new FileReader(); r.onload = function () { res(String(r.result).split(',')[1]); }; r.readAsDataURL(blob); }); }
  document.addEventListener('change', function (ev) {
    if (ev.target.id !== 'dp-file' || !ev.target.files[0]) return;
    var note = $('dp-fnote'); ST.uploading = true; note.textContent = 'Uploading…';
    compress(ev.target.files[0]).then(function (b) { return b64(b).then(function (data) { return NH.api('POST', '/api/files', { type: b.type, data: data }); }); }).then(function (r) { $('dp-photo').value = r.path; note.textContent = 'Attached ✓'; }, function (er) { note.textContent = er && er.message && er.message !== 'auth' ? er.message : 'Upload failed. Try again.'; }).then(function () { ST.uploading = false; });
  });
  var pd = $('pdlg');
  function closePhoto() { if (pd.open) pd.close(); if (pd._u) { URL.revokeObjectURL(pd._u); pd._u = null; } }
  pd.addEventListener('click', function (ev) { if (ev.target === pd) closePhoto(); });
  document.addEventListener('click', function (ev) {
    if (ev.target.closest('a[href^="tel:"],a[href^="https://wa.me/"]')) return;
    var t = ev.target.closest('[data-dx]'); if (!t) return; var a = t.getAttribute('data-dx'), id = t.getAttribute('data-id');
    if (t.tagName === 'A') ev.preventDefault();
    if (a === 'tab') { ST.tab = id; render(); }
    else if (a === 'open') { ST.dtab = 'fu'; detail(id); }
    else if (a === 'dback') detail(id);
    else if (a === 'dtab') { detail(ST.id, id); if (t.getAttribute('data-focus') && $('l-note')) $('l-note').focus(); }
    else if (a === 'log') quickLog(id);
    else if (a === 'qf') { ST.qf = id; render(); }
    else if (a === 'pick') {
      var k = t.getAttribute('data-k'), pv = t.getAttribute('data-v'), inp = $(k);
      inp.value = k === 'l-out' && inp.value === pv ? '' : pv;
      t.parentNode.querySelectorAll('.cp').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-v') === inp.value); });
      if (k === 'l-out' && inp.value && $('l-next').dataset.manual !== '1') { var o = OUTC.filter(function (x) { return x[0] === inp.value; })[0]; $('l-next').value = o[1] ? NH.addDays($('l-date').value || T(), o[1]) : ''; }
    }
    else if (a === 'close') close();
    else if (a === 'seed') seed();
    else if (a === 'newdealer') dealerForm(null);
    else if (a === 'editdealer') { ST.queue = ST.mode === 'detail' || ST.mode === 'dform' ? ST.queue : ST.order.slice(); if (ST.queue.indexOf(id) < 0) ST.queue = [id]; dealerForm(id); }
    else if (a === 'nf') nextFollow(id, +t.getAttribute('data-n'));
    else if (a === 'lnext') { var ln = +t.getAttribute('data-n'); $('l-next').value = ln ? NH.addDays($('l-date').value || T(), ln) : ''; $('l-next').dataset.manual = '1'; }
    else if (a === 'newdisp') { ST.dtab = 'samples'; dispForm(id); }
    else if (a === 'dedit') { var p = S.dispatches.filter(function (x) { return x.id === id; })[0]; if (p) dispForm(p.dealer_id, p); }
    else if (a === 'ddel') { if (confirm('Delete this dispatch record?')) save('DELETE', '/api/dispatches?id=' + encodeURIComponent(id), null, 'Dispatch deleted'); }
    else if (a === 'adel') { if (confirm('Delete this history entry?')) save('DELETE', '/api/dealer-activity?id=' + encodeURIComponent(id), null, 'Entry deleted'); }
    else if (a === 'deldealer') { if (confirm('Delete this dealer and all their follow-ups and dispatches? This cannot be undone.')) save('DELETE', '/api/dealers?id=' + encodeURIComponent(id), null, 'Dealer deleted').then(close); }
    else if (a === 'dset') {
      var p2 = S.dispatches.filter(function (x) { return x.id === id; })[0]; if (!p2) return; var s = t.getAttribute('data-s');
      var patch = { status: s }; if (s !== 'Returned' && (!p2.date || p2.status === 'To be sent')) patch.date = T(); if (s === 'Returned') patch.return_due = '';
      save('PUT', '/api/dispatches?id=' + encodeURIComponent(id), Object.assign({}, p2, patch), 'Marked ' + s.toLowerCase()).then(function () {
        var d = dealer(p2.dealer_id); if (d && s === 'Delivered' && !DV[d.id].pending.length) return putDealer(d, { stage: raise(d, 'Samples delivered') });
      });
    }
    else if (a === 'flag') { ST.f.flag = ST.f.flag === id ? '' : id; ST.limit = 50; render(); }
    else if (a === 'more') { ST.limit += 50; render(); }
    else if (a === 'sched') schedForm();
    else if (a === 'pclose') closePhoto();
    else if (a === 'photo') NH.blob('/api/files?path=' + encodeURIComponent(id)).then(function (b) { var u = URL.createObjectURL(b); pd._u = u; pd.innerHTML = '<div class="dh"><h2>Delivery receipt</h2><button type="button" data-dx="pclose" aria-label="Close">×</button></div><div class="db" style="text-align:center">' + (b.type === 'application/pdf' ? '<iframe src="' + u + '" style="width:100%;height:70vh;border:0" title="Receipt"></iframe>' : '<img src="' + u + '" alt="Delivery receipt" style="max-width:100%;max-height:72vh">') + '<div style="margin-top:10px"><a class="btn sm" href="' + u + '" download="receipt">Download</a></div></div>'; pd.showModal(); }, function () { NH.toast('Could not open the file'); });
    else if (a === 'stdel') { if (confirm('Delete this stock entry?')) save('DELETE', '/api/stock?id=' + encodeURIComponent(id), null, 'Entry deleted'); }
    else if (a === 'qopen') { close(); NH.quote.openNo(id); }
    else if (a === 'qnf' || a === 'qset') {
      var q = S.quotes.filter(function (x) { return x.no === id; })[0]; if (!q) return;
      var patch = a === 'qnf' ? { follow: NH.addDays(T(), +t.getAttribute('data-n')) } : { status: t.getAttribute('data-s') };
      save('PUT', '/api/quotations', Object.assign({}, q, patch), a === 'qnf' ? 'Quote #' + id + ' follow-up moved to ' + dd(patch.follow) : 'Quote #' + id + ' marked ' + patch.status.toLowerCase());
    }
    else if (a === 'mkupd') makeUpdate(id);
    else if (a === 'bulkupd') { var ids = S.dealers.filter(function (d) { return d.stage !== 'Inactive' && DV[d.id].missing.length; }).map(function (d) { return d.id; }); if (!ids.length) return; var pr = Promise.resolve(); ids.forEach(function (i) { pr = pr.then(function () { return makeUpdate(i); }); }); }
    else if (a === 'ctoggle') { var c = S.catalog.filter(function (x) { return x.id === id; })[0]; if (c) save('PUT', '/api/catalog?id=' + encodeURIComponent(id), Object.assign({}, c, { status: c.status === 'Discontinued' ? 'Active' : 'Discontinued' }), c.status === 'Discontinued' ? 'Reactivated' : 'Discontinued'); }
    else if (a === 'cdel') { if (confirm('Remove code ' + id + ' from the catalog?')) save('DELETE', '/api/catalog?id=' + encodeURIComponent(id), null, 'Code removed'); }
  });
  dlg().addEventListener('click', function (ev) { if (ev.target === dlg()) close(); });
  dlg().addEventListener('close', function () { ST.mode = ''; });

  function bind(id, ev, fn) { document.addEventListener(ev, function (x) { if (x.target.id === id) fn(x.target, x); }); }
  bind('dtype', 'change', function (el) { ST.f.type = el.value; ST.limit = 50; render(); });
  bind('dstage', 'change', function (el) { ST.f.stage = el.value; ST.limit = 50; render(); });
  bind('down', 'change', function (el) { ST.f.owner = el.value; ST.limit = 50; render(); });
  bind('dflag', 'change', function (el) { ST.f.flag = el.value; ST.limit = 50; render(); });
  bind('l-next', 'input', function (el) { el.dataset.manual = '1'; });
  bind('dd-stage', 'change', function (el) { var d = dealer(ST.id); if (d) putDealer(d, { stage: el.value }, 'Stage updated'); });
  bind('dsort', 'change', function (el) { ST.sort = el.value; render(); });
  bind('dq', 'input', function (el) { ST.f.q = el.value; ST.limit = 50; render(); var q = $('dq'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); });

  document.addEventListener('submit', function (ev) {
    var f = ev.target, id = f.id; if (['dlog', 'dform', 'dpform', 'catform', 'stform', 'sform'].indexOf(id) < 0) return; ev.preventDefault();
    var g = function (k) { return $(k).value.trim(); }, btn = f.querySelector('button[type=submit]'); btn.disabled = true;
    var done = function (p) { p.then(null, function () { btn.disabled = false; }); };
    if (id === 'dlog') {
      var d = dealer(ST.id), rec = { dealer_id: d.id, date: g('l-date'), kind: g('l-kind') || 'Call', outcome: g('l-out'), by_person: g('l-by'), note: g('l-note'), next_step: g('l-step'), next_follow: g('l-next') }, wasQuick = ST.mode === 'qlog';
      if (!rec.note && !rec.outcome && !rec.next_step) { NH.toast('Add an outcome or a note first.'); btn.disabled = false; return; }
      done(save('POST', '/api/dealer-activity', rec).then(function () { var d2 = dealer(d.id), st2 = raise(d2, 'Contacted'); if (rec.outcome === 'Ordered') st2 = raise(Object.assign({}, d2, { stage: st2 }), 'Active dealer'); return putDealer(d2, { next_follow: rec.next_follow, stage: st2 }, 'Follow-up saved'); }).then(function () { if (wasQuick) close(); }));
    } else if (id === 'dform') {
      var body = { name: g('df-name'), type: g('df-type'), contact: g('df-contact'), phone: g('df-phone'), city: g('df-city'), address: g('df-address'), owners: g('df-owners'), stage: g('df-stage'), priority: g('df-priority'), next_follow: g('df-next'), notes: g('df-notes') };
      if (ST.id) { var nx = ev.submitter && ev.submitter.hasAttribute('data-next') ? ST.queue[ST.queue.indexOf(ST.id) + 1] : ''; done(save('PUT', '/api/dealers?id=' + encodeURIComponent(ST.id), body, 'Dealer saved').then(function () { if (nx) dealerForm(nx); else detail(ST.id); })); }
      else done(save('POST', '/api/dealers', body, 'Dealer added').then(function (r) { detail(r.ids[0]); }));
    } else if (id === 'dpform') {
      var cs = codes(g('dp-codes')), qty = parseInt(g('dp-qty'), 10) || cs.length, st = g('dp-status');
      var pb = { dealer_id: ST.id, date: g('dp-date'), kind: g('dp-kind'), status: st, qty: qty, codes: cs.join(','), method: g('dp-method'), by_person: g('dp-by_person'), return_due: g('dp-return'), notes: g('dp-notes'), photo: g('dp-photo') };
      if (ST.uploading) { NH.toast('Wait for the photo to finish uploading.'); btn.disabled = false; return; }
      var si0 = stockInfo(); if (!ST.editDisp && si0 && pb.kind === 'Full set' && pb.status !== 'Returned' && si0.avail < 1 && !confirm('Stock shows ' + si0.avail + ' full sets available. Record this dispatch anyway?')) { btn.disabled = false; return; }
      var dl = dealer(ST.id), ep = ST.editDisp;
      var r = ep ? save('PUT', '/api/dispatches?id=' + encodeURIComponent(ep), pb, 'Dispatch saved') : save('POST', '/api/dispatches', pb, 'Dispatch saved');
      done(r.then(function () { var d3 = dealer(ST.id); var tgt = st === 'To be sent' ? 'Samples to be sent' : st === 'Returned' ? d3.stage : 'Samples delivered'; var ns = raise(d3, tgt); if (ns !== d3.stage) return putDealer(d3, { stage: ns }); }).then(function () { detail(ST.id); }));
    } else if (id === 'stform') {
      done(save('POST', '/api/stock', { kind: g('st-kind'), qty: parseInt(g('st-qty'), 10) || 0, date: g('st-date') || T(), note: g('st-note') }, 'Stock updated'));
    } else if (id === 'sform') {
      var its = queue().filter(function (it) { return !it.date && (it.kind === 'dealer' ? $('s-d').checked : $('s-q').checked); });
      its.sort(function (a, b) { return a.kind !== b.kind ? (a.kind === 'quote' ? -1 : 1) : (a.last || '') < (b.last || '') ? -1 : 1; });
      var days = slots(its.length, parseInt(g('s-start'), 10) || 0, Math.max(1, parseInt(g('s-per'), 10) || 6)), pr = Promise.resolve();
      its.forEach(function (it, i) {
        pr = pr.then(function () {
          if (it.kind === 'dealer') { var d = dealer(it.id); return NH.api('PUT', '/api/dealers?id=' + encodeURIComponent(d.id), Object.assign({}, d, { next_follow: days[i] })); }
          var q = S.quotes.filter(function (x) { return x.no === it.id; })[0]; return NH.api('PUT', '/api/quotations', Object.assign({}, q, { follow: days[i] }));
        });
      });
      done(pr.then(function () { NH.toast(its.length + ' follow-ups scheduled'); close(); return NH.reload(); }, fail));
    } else if (id === 'catform') {
      var cl = codes(g('c-codes')), orig = $('c-orig').checked, batch = g('c-batch') || (orig ? 'Original set' : 'New samples (' + NH.dShort(g('c-added') || T()) + ')');
      var have = S.catalog.map(function (c) { return c.id; }), nw = cl.filter(function (c, i) { return cl.indexOf(c) === i && have.indexOf(c) < 0; });
      if (!nw.length) { NH.toast('Those codes are already in the catalog.'); btn.disabled = false; return; }
      done(save('POST', '/api/catalog', nw.map(function (c) { return { id: c, name: '', batch: batch, added: orig ? '' : g('c-added') || T(), status: 'Active' }; }), nw.length + ' code' + (nw.length > 1 ? 's' : '') + ' added'));
    }
  });

  /* ---- hooks for the rest of the app ---- */
  function dashCard() {
    if (S.dealersErr || !S.dealers.length) return '';
    var st = stats(), t = T(), si = stockInfo();
    var h = '<div class="card" style="margin-top:14px"><div class="row" style="justify-content:space-between"><h2 style="margin:0">Dealers and follow-ups</h2><a class="btn sm" href="#dealers">Open dealers</a></div><div class="row" style="margin:12px 0;gap:22px"><div><div class="note">Dealers</div><b style="font-size:22px">' + st.dealers + '</b></div><div><div class="note">Follow-ups overdue</div><b style="font-size:22px;color:' + (st.overdue ? 'var(--bad)' : 'inherit') + '">' + st.overdue + '</b></div><div><div class="note">Samples to be sent</div><b style="font-size:22px">' + st.tosend + '</b></div><div><div class="note">Sample updates needed</div><b style="font-size:22px">' + st.upd + '</b></div>' + (si ? '<div><div class="note">Full sets available</div><b style="font-size:22px;color:' + (si.avail < 0 ? 'var(--bad)' : si.avail <= si.level ? 'var(--warn)' : 'inherit') + '">' + si.avail + '</b></div>' : '') + '</div>';
    h += st.due.length ? '<div class="tw"><table><tbody>' + st.due.slice(0, 6).map(function (it) { return '<tr data-dx="' + (it.kind === 'quote' ? 'qopen' : 'open') + '" data-id="' + e(it.id) + '" style="cursor:pointer"><td>' + (it.kind === 'quote' ? '<span class="pill g-quote" style="margin-right:6px">Quote</span>' : '') + '<b>' + e(it.title) + '</b><div class="muted">' + e(it.sub) + '</div></td><td class="num" style="' + (it.date < t ? 'color:var(--bad);font-weight:600' : '') + '">' + (it.date < t ? NH.diffDays(it.date, t) + ' days late' : 'Today') + '</td></tr>'; }).join('') + '</tbody></table></div>' : '<p class="note" style="margin:0">No follow-ups are due. Items without a next date are listed under Dealers → Follow-ups.</p>';
    return h + '</div>';
  }
  function reportLines(a, b) {
    if (S.dealersErr || !S.dealers.length) return [];
    var st = stats(), L = [], inr = function (d) { return d && d >= a && d <= b; }, si = stockInfo();
    var acts = S.activity.filter(function (x) { return inr(x.date); }), sent = S.dispatches.filter(function (p) { return inr(p.date) && (p.status === 'Sent' || p.status === 'Delivered'); });
    if (!acts.length && !sent.length && !st.overdue && !st.tosend && !st.upd && !st.due.length) return [];
    L.push('', '*Dealers*', 'Follow-ups done: ' + acts.length + '  |  Samples sent / delivered: ' + sent.length + '  |  Follow-ups overdue: ' + st.overdue + (st.qOverdue ? ' (' + st.qOverdue + ' quotations)' : '') + '  |  Samples still to send: ' + st.tosend + '  |  Updates needed: ' + st.upd);
    if (si) L.push('Full sets available: ' + si.avail + ' (on hand ' + si.on + ', promised ' + si.res + ')' + (si.avail <= si.level ? ' – REORDER' : ''));
    acts.forEach(function (x) { var d = dealer(x.dealer_id); L.push('• ' + (d ? d.name : '?') + ' – ' + x.kind + (x.outcome ? ' [' + x.outcome + ']' : '') + (x.by_person ? ' (' + x.by_person + ')' : '') + (x.note ? ': ' + x.note.replace(/^Imported from sheet:? ?/, '') : '')); });
    sent.forEach(function (p) { var d = dealer(p.dealer_id); L.push('• Samples ' + p.status.toLowerCase() + ': ' + (d ? d.name : '?') + ' – ' + p.kind + (p.qty ? ' (' + p.qty + ')' : '')); });
    var due = st.due.slice(0, 8); if (due.length) { L.push('Follow-ups due:'); due.forEach(function (it) { L.push('• ' + it.title + ' – ' + (it.date < T() ? NH.diffDays(it.date, T()) + ' days overdue' : 'today') + (it.owner ? ' (' + it.owner + ')' : '')); }); }
    return L;
  }
  NH.dealers = { render: render, dashCard: dashCard, reportLines: reportLines, dataChanged: function () {
    var ae = document.activeElement, inDlg = ae && ae.closest && ae.closest('#ddlg') && /INPUT|SELECT|TEXTAREA/.test(ae.tagName);
    DV = derive();
    if (S.view === 'dealers') render();
    if (dlg().open && ST.mode === 'detail' && !inDlg) detail(ST.id);
  } };
})();
