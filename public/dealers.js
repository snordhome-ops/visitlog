/* Dealers module: dealer records, follow-up queue, sample dispatch register, sample catalog. */
(function () {
  'use strict';
  var NH = window.NH, S = NH.state, e = NH.esc;
  var $ = function (id) { return document.getElementById(id); };
  var STAGES = ['Lead', 'Contacted', 'Samples to be sent', 'Samples delivered', 'Active dealer', 'Inactive'];
  var LADDER = ['Lead', 'Contacted', 'Samples to be sent', 'Samples delivered', 'Active dealer'];
  var STAGE_G = { 'Lead': 'visit', 'Contacted': 'followup', 'Samples to be sent': 'sample', 'Samples delivered': 'quote', 'Active dealer': 'sale', 'Inactive': 'closed' };
  var TYPES = ['Architect / designer', 'Kitchen maker', 'Furniture / joinery', 'Carpenter / KDW', 'Hardware shop', 'Developer', 'Showroom / display', 'Other'];
  var KINDS = ['Follow-up', 'Call', 'WhatsApp', 'Visit', 'Sample', 'Order', 'Note'];
  var DKINDS = ['Full set', 'Partial', 'Update (new samples)'];
  var DSTAT = ['To be sent', 'Sent', 'Delivered', 'Returned'];
  var METHODS = ['By hand', 'Courier', 'Delivered at warehouse', 'Collected by dealer'];
  var ST = { tab: 'list', f: { q: '', type: '', stage: '', owner: '', flag: '' }, mode: '', id: null, editDisp: null, prefill: null };

  function stagePill(s) { return '<span class="pill g-' + (STAGE_G[s] || 'visit') + '">' + e(s || 'Lead') + '</span>'; }
  function codes(s) { return String(s || '').split(/[\s,;]+/).map(function (x) { return x.trim(); }).filter(Boolean); }
  function dd(s) { return s ? NH.dShort(s) : '–'; }
  function T() { return NH.today(); }
  function ownerList() { var m = {}; S.dealers.forEach(function (d) { String(d.owners || '').split(',').forEach(function (o) { o = o.trim(); if (o) m[o] = 1; }); }); return Object.keys(m).sort(); }
  function mine(d, o) { return String(d.owners || '').split(',').map(function (x) { return x.trim(); }).indexOf(o) >= 0; }

  /* ---- derived data per dealer ---- */
  function derive() {
    var t = T(), act = {}, dis = {}, cat = (S.catalog || []);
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
      out[d.id] = { d: d, A: A, P: P, held: held, full: full, count: Math.max(Object.keys(held).length, full ? setQty : delQty), missing: missing, pending: pending, last: last, any: any,
        overdue: !!d.next_follow && d.next_follow < t, today: d.next_follow === t, partial: any && !full };
    });
    return out;
  }
  var DV = {};
  function stats() {
    DV = derive(); var o = { dealers: S.dealers.length, overdue: 0, tosend: 0, upd: 0, active: 0, due: [] };
    S.dealers.forEach(function (d) {
      var v = DV[d.id]; if (d.stage === 'Inactive') return;
      if (v.overdue || v.today) { o.due.push(v); }
      if (v.overdue) o.overdue++;
      if (v.pending.length) o.tosend++;
      if (v.missing.length) o.upd++;
      if (d.stage === 'Active dealer') o.active++;
    });
    o.due.sort(function (a, b) { return a.d.next_follow < b.d.next_follow ? -1 : 1; });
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
    var f = ST.f, q = f.q.toLowerCase();
    var list = S.dealers.filter(function (d) {
      var v = DV[d.id];
      if (f.type && d.type !== f.type) return false;
      if (f.stage && d.stage !== f.stage) return false;
      if (f.owner && !mine(d, f.owner)) return false;
      if (f.flag === 'overdue' && !v.overdue) return false;
      if (f.flag === 'pending' && !v.pending.length) return false;
      if (f.flag === 'update' && !v.missing.length) return false;
      if (f.flag === 'nosample' && v.any) return false;
      return !q || [d.name, d.contact, d.phone, d.city, d.address, d.notes, d.owners].join(' ').toLowerCase().indexOf(q) >= 0;
    }).sort(function (a, b) { return a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1; });
    var h = '<div class="kpis k6" style="margin-bottom:14px"><div class="kpi"><div class="l">Dealers</div><div class="n">' + st.dealers + '</div></div><div class="kpi"><div class="l">Active dealers</div><div class="n" style="color:var(--good)">' + st.active + '</div></div><div class="kpi"><div class="l">Follow-ups overdue</div><div class="n"' + (st.overdue ? ' style="color:var(--bad)"' : '') + '>' + st.overdue + '</div></div><div class="kpi"><div class="l">Samples to be sent</div><div class="n">' + st.tosend + '</div><div class="d">dealers waiting</div></div><div class="kpi key"><div class="l">Sample updates needed</div><div class="n">' + st.upd + '</div><div class="d">missing new codes</div></div></div>';
    function opt(a, v) { return a.map(function (x) { return '<option' + (x === v ? ' selected' : '') + '>' + e(x) + '</option>'; }).join(''); }
    h += '<div class="row" style="margin-bottom:12px"><input class="inp" id="dq" type="search" placeholder="Search dealers…" value="' + e(f.q) + '" style="min-width:200px;flex:1"><select class="sel" id="dtype"><option value="">All types</option>' + opt(TYPES, f.type) + '</select><select class="sel" id="dstage"><option value="">All stages</option>' + opt(STAGES, f.stage) + '</select><select class="sel" id="down"><option value="">All owners</option>' + opt(ownerList(), f.owner) + '</select><select class="sel" id="dflag"><option value="">Everything</option>' + [['overdue', 'Follow-up overdue'], ['pending', 'Samples to be sent'], ['update', 'Needs sample update'], ['nosample', 'No samples yet']].map(function (x) { return '<option value="' + x[0] + '"' + (f.flag === x[0] ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select></div>';
    if (!list.length) return h + '<div class="card empty">No dealers match these filters.</div>';
    h += '<div class="tw"><table><thead><tr><th>Dealer</th><th>City</th><th>Owner</th><th>Stage</th><th>Last contact</th><th>Next follow-up</th><th>Samples</th></tr></thead><tbody>';
    list.forEach(function (d) {
      var v = DV[d.id], nf = d.next_follow ? '<span' + (v.overdue ? ' style="color:var(--bad);font-weight:600"' : '') + '>' + e(dd(d.next_follow)) + (v.overdue ? ' · ' + (NH.diffDays(d.next_follow, T())) + 'd late' : v.today ? ' · today' : '') + '</span>' : '<span class="muted">not set</span>';
      var sm = v.pending.length ? '<span class="pill g-sample">To send</span> ' : '';
      sm += v.any ? (v.full ? '<b>' + v.count + '</b>' : '<b>' + v.count + '</b> <span class="muted">partial</span>') : '<span class="muted">none</span>';
      if (v.missing.length) sm += ' <span class="pill g-followup" title="' + e(v.missing.join(', ')) + '">' + v.missing.length + ' to update</span>';
      h += '<tr data-dx="open" data-id="' + e(d.id) + '" style="cursor:pointer"><td><b>' + e(d.name) + '</b><div class="muted">' + e([d.type, d.phone].filter(Boolean).join(' · ')) + '</div></td><td>' + e(d.city) + '</td><td>' + e(d.owners) + '</td><td>' + stagePill(d.stage) + '</td><td class="num">' + e(dd(v.last)) + '</td><td class="num">' + nf + '</td><td>' + sm + '</td></tr>';
    });
    return h + '</tbody></table></div><p class="note" style="margin-top:8px">' + list.length + ' of ' + S.dealers.length + ' dealers. Click a dealer to log a follow-up, see their samples and history.</p>';
  }

  function tabFollow() {
    var t = T(), wk = NH.addDays(t, 7), g = { o: [], t: [], w: [], l: [], n: [] }, f = ST.f;
    S.dealers.forEach(function (d) {
      if (d.stage === 'Inactive') return; if (f.owner && !mine(d, f.owner)) return;
      var n = d.next_follow; (!n ? g.n : n < t ? g.o : n === t ? g.t : n <= wk ? g.w : g.l).push(DV[d.id]);
    });
    function by(a, b) { return (a.d.next_follow || '') < (b.d.next_follow || '') ? -1 : 1; }
    g.o.sort(by); g.t.sort(by); g.w.sort(by); g.l.sort(by);
    g.n.sort(function (a, b) { return (a.last || '') < (b.last || '') ? -1 : 1; });
    var ed = NH.canEdit();
    var h = '<div class="row" style="margin-bottom:12px"><select class="sel" id="down"><option value="">All owners</option>' + ownerList().map(function (x) { return '<option' + (x === f.owner ? ' selected' : '') + '>' + e(x) + '</option>'; }).join('') + '</select><span class="note">Log a follow-up and set the next date, and the dealer moves to the right group automatically.</span></div>';
    function grp(title, arr, cls) {
      if (!arr.length) return '';
      var s = '<div class="card" style="margin-bottom:14px"><h2' + (cls ? ' style="color:var(--bad)"' : '') + '>' + title + ' <span class="muted">(' + arr.length + ')</span></h2><div class="tw"><table><tbody>';
      arr.forEach(function (v) {
        var d = v.d, when = d.next_follow ? (v.overdue ? NH.diffDays(d.next_follow, t) + ' days late' : v.today ? 'Today' : NH.dDay(d.next_follow)) : (v.last ? 'Last contact ' + dd(v.last) : 'Never contacted');
        var note = v.A[0] && v.A[0].note ? v.A[0].note.replace(/^Imported from sheet:? ?/, '') : d.notes;
        s += '<tr><td style="width:34%"><b>' + e(d.name) + '</b><div class="muted">' + e([d.owners, d.phone].filter(Boolean).join(' · ')) + '</div></td><td class="num" style="white-space:nowrap' + (v.overdue ? ';color:var(--bad);font-weight:600' : '') + '">' + e(when) + '</td><td class="rem">' + e(String(note || '').slice(0, 140)) + '</td><td style="white-space:nowrap;text-align:right">' + (ed ? '<button class="btn sm primary" data-dx="log" data-id="' + e(d.id) + '">Log follow-up</button> <button class="btn sm" data-dx="nf" data-id="' + e(d.id) + '" data-n="7" title="Push the next follow-up to a week from today">+1 week</button> ' : '') + '<button class="btn sm" data-dx="open" data-id="' + e(d.id) + '">Open</button></td></tr>';
      });
      return s + '</tbody></table></div></div>';
    }
    h += grp('Overdue', g.o, 1) + grp('Due today', g.t) + grp('Next 7 days', g.w) + grp('Later', g.l) + grp('No follow-up date set', g.n);
    if (!g.o.length && !g.t.length && !g.w.length && !g.l.length && !g.n.length) h += '<div class="card empty">Nothing to follow up.</div>';
    return h;
  }

  function dispRow(p, o) {
    var d = S.dealers.filter(function (x) { return x.id === p.dealer_id; })[0], ed = NH.canEdit();
    var b = '';
    if (ed) {
      if (p.status === 'To be sent') b += '<button class="btn sm" data-dx="dset" data-id="' + e(p.id) + '" data-s="Sent">Sent</button> ';
      if (p.status === 'To be sent' || p.status === 'Sent') b += '<button class="btn sm primary" data-dx="dset" data-id="' + e(p.id) + '" data-s="Delivered">Delivered</button> ';
      if (p.status === 'Delivered') b += '<button class="btn sm" data-dx="dset" data-id="' + e(p.id) + '" data-s="Returned">Returned</button> ';
      b += '<button class="btn sm" data-dx="dedit" data-id="' + e(p.id) + '">Edit</button> <button class="btn sm danger" data-dx="ddel" data-id="' + e(p.id) + '" aria-label="Delete dispatch">✕</button>';
    }
    var pillc = { 'To be sent': 'sample', 'Sent': 'followup', 'Delivered': 'sale', 'Returned': 'closed' }[p.status] || 'visit';
    return '<tr>' + (o && o.dealer ? '<td><b>' + (d ? '<a href="#dealers" data-dx="open" data-id="' + e(d.id) + '">' + e(d.name) + '</a>' : '?') + '</b></td>' : '') + '<td class="num" style="white-space:nowrap">' + e(dd(p.date)) + '</td><td>' + e(p.kind) + '</td><td><span class="pill g-' + pillc + '">' + e(p.status) + '</span></td><td class="num">' + (p.qty || '') + '</td><td class="rem">' + (p.codes ? '<div class="mono">' + e(p.codes) + '</div>' : '') + e([p.method, p.by_person, p.return_due ? 'return due ' + dd(p.return_due) : '', p.notes].filter(Boolean).join(' · ')) + '</td><td style="white-space:nowrap;text-align:right">' + b + '</td></tr>';
  }
  function tabSamples() {
    var ed = NH.canEdit(), t = T();
    var pend = S.dispatches.filter(function (p) { return p.status === 'To be sent'; });
    var upd = S.dealers.filter(function (d) { return d.stage !== 'Inactive' && DV[d.id].missing.length; });
    var tran = S.dispatches.filter(function (p) { return p.status === 'Sent' || (p.return_due && p.status !== 'Returned'); });
    var rec = S.dispatches.filter(function (p) { return p.status === 'Delivered' || p.status === 'Returned'; }).sort(function (a, b) { return (b.date || '') > (a.date || '') ? 1 : -1; }).slice(0, 25);
    var th = '<thead><tr><th>Dealer</th><th>Date</th><th>Type</th><th>Status</th><th>Qty</th><th>Codes / details</th><th></th></tr></thead>';
    var h = '<div class="card" style="margin-bottom:14px"><h2>To be sent <span class="muted">(' + pend.length + ')</span></h2>' + (pend.length ? '<div class="tw"><table>' + th + '<tbody>' + pend.map(function (p) { return dispRow(p, { dealer: 1 }); }).join('') + '</tbody></table></div>' : '<div class="empty">Nothing waiting to be sent.</div>') + '</div>';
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

  function detail(id, focusLog) {
    var d = dealer(id); if (!d) { close(); return; }
    ST.mode = 'detail'; ST.id = id; var v = DV[id] || derive()[id], ed = NH.canEdit(), t = T();
    var nf = d.next_follow ? e(NH.dDay(d.next_follow)) + (v.overdue ? ' <b style="color:var(--bad)">· ' + NH.diffDays(d.next_follow, t) + ' days overdue</b>' : v.today ? ' <b>· today</b>' : '') : '<span class="muted">not set</span>';
    var fut = d.next_follow && d.next_follow > t ? d.next_follow : '';
    var h = head(e(d.name) + ' ' + stagePill(d.stage)) + '<div class="db">';
    h += '<div class="form" style="margin-bottom:12px">' + [['Type', d.type], ['City', d.city], ['Owner', d.owners], ['Contact person', d.contact], ['Phone', d.phone], ['Address', d.address]].map(function (x) { return '<div><div class="note">' + x[0] + '</div><div>' + (x[1] ? e(x[1]) : '<span class="muted">–</span>') + '</div></div>'; }).join('') + (d.notes ? '<div class="full"><div class="note">Notes</div><div>' + e(d.notes) + '</div></div>' : '') + '</div>';
    h += '<div class="row" style="margin-bottom:6px"><span>Next follow-up: ' + nf + '</span>' + (ed ? '<button class="btn sm" data-dx="nf" data-id="' + e(id) + '" data-n="3">+3 days</button><button class="btn sm" data-dx="nf" data-id="' + e(id) + '" data-n="7">+1 week</button><button class="btn sm" data-dx="nf" data-id="' + e(id) + '" data-n="14">+2 weeks</button><button class="btn sm" data-dx="nf" data-id="' + e(id) + '" data-n="0">Clear</button><button class="btn sm" data-dx="editdealer" data-id="' + e(id) + '">Edit dealer</button>' : '') + '</div>';
    if (ed) h += '<h3 style="margin:18px 0 8px;font-size:14px">Log a follow-up</h3><form id="dlog" class="form" autocomplete="off"><label class="field">Date<input type="date" id="l-date" value="' + t + '" required></label><label class="field">What happened<select id="l-kind">' + opt(KINDS, 'Follow-up') + '</select></label><label class="field">By<input id="l-by" list="dl-own" value="' + e((v.d.owners || '').split(',')[0].trim()) + '"></label><label class="field">Next follow-up on<input type="date" id="l-next" value="' + fut + '"></label><label class="field full">Note<textarea id="l-note" placeholder="What was said, what he needs, what we promised…"></textarea></label><datalist id="dl-own">' + ownerList().map(function (o) { return '<option value="' + e(o) + '">'; }).join('') + '</datalist><div class="full row"><button class="btn primary" type="submit">Save follow-up</button><button type="button" class="btn sm" data-dx="lnext" data-n="3">Next: 3 days</button><button type="button" class="btn sm" data-dx="lnext" data-n="7">1 week</button><button type="button" class="btn sm" data-dx="lnext" data-n="14">2 weeks</button><span class="note">Leave “Next follow-up” empty if nothing is pending.</span></div></form>';
    // samples
    h += '<h3 style="margin:20px 0 8px;font-size:14px">Samples</h3><div class="row" style="margin-bottom:8px"><span>' + (v.any ? '<b>' + v.count + '</b> samples' + (v.full ? ' (full set)' : ' (partial set, codes not fully recorded)') : 'No samples delivered yet') + '</span>' + (ed ? '<button class="btn sm" data-dx="newdisp" data-id="' + e(id) + '">+ New dispatch</button>' : '') + '</div>';
    if (v.missing.length) h += '<div class="msg" style="background:var(--warn-soft);color:var(--warn);margin-bottom:8px">Missing ' + v.missing.length + ' active sample' + (v.missing.length > 1 ? 's' : '') + ': <b class="mono">' + e(v.missing.join(', ')) + '</b>' + (ed ? ' <button class="btn sm" data-dx="mkupd" data-id="' + e(id) + '">Create update dispatch</button>' : '') + '</div>';
    h += v.P.length ? '<div class="tw"><table><thead><tr><th>Date</th><th>Type</th><th>Status</th><th>Qty</th><th>Codes / details</th><th></th></tr></thead><tbody>' + v.P.map(function (p) { return dispRow(p); }).join('') + '</tbody></table></div>' : '<p class="note">No dispatches recorded.</p>';
    h += '<h3 style="margin:20px 0 8px;font-size:14px">History</h3>' + (v.A.length ? '<ul class="tl">' + v.A.map(function (a) { return '<li><b>' + e(dd(a.date)) + '</b> · ' + e(a.kind) + (a.by_person ? ' · ' + e(a.by_person) : '') + (a.note ? '<div>' + e(a.note) + '</div>' : '') + (ed ? ' <button class="btn sm danger" data-dx="adel" data-id="' + e(a.id) + '" aria-label="Delete entry">✕</button>' : '') + '</li>'; }).join('') + '</ul>' : '<p class="note">No follow-ups logged yet.</p>');
    if (ed) h += '<div class="row" style="margin-top:14px;justify-content:space-between"><span></span><button class="btn sm danger" data-dx="deldealer" data-id="' + e(id) + '">Delete dealer</button></div>';
    open(h + '</div>');
    if (focusLog && $('l-note')) $('l-note').focus();
  }

  function dealerForm(id) {
    var d = id ? dealer(id) : {}, ed = !!id; ST.mode = 'dform'; ST.id = id || null;
    function inp(k, l, x) { return '<label class="field">' + l + '<input id="df-' + k + '" value="' + e(d[k] || '') + '" ' + (x || '') + '></label>'; }
    var cities = Array.from(new Set(S.dealers.map(function (x) { return x.city; }).filter(Boolean)));
    open(head(ed ? 'Edit dealer' : 'New dealer') + '<div class="db"><form id="dform" autocomplete="off"><div class="form">' + inp('name', 'Dealer / firm name *', 'required') + '<label class="field">Type<select id="df-type">' + opt(TYPES, d.type || 'Other') + '</select></label>' + inp('contact', 'Contact person') + inp('phone', 'Phone', 'inputmode="tel"') + inp('city', 'City', 'list="dl-city"') + inp('owners', 'Owner (sales person)', 'placeholder="e.g. Kamran, Sajawal"') + '<label class="field">Stage<select id="df-stage">' + opt(STAGES, d.stage || 'Lead') + '</select></label><label class="field">Priority<select id="df-priority">' + opt(['High', 'Normal', 'Low'], d.priority || 'Normal') + '</select></label><label class="field">Next follow-up<input type="date" id="df-next" value="' + e(d.next_follow || '') + '"></label><label class="field full">Address<input id="df-address" value="' + e(d.address || '') + '"></label><label class="field full">Notes<textarea id="df-notes">' + e(d.notes || '') + '</textarea></label></div><datalist id="dl-city">' + cities.map(function (c) { return '<option value="' + e(c) + '">'; }).join('') + '</datalist><div class="row" style="margin-top:16px"><button class="btn primary" type="submit">' + (ed ? 'Save changes' : 'Save dealer') + '</button><button type="button" class="btn" data-dx="' + (ed ? 'open' : 'close') + '" data-id="' + e(id || '') + '">Cancel</button></div></form></div>');
  }

  function dispForm(dealerId, p, pre) {
    ST.mode = 'dpform'; ST.id = dealerId; ST.editDisp = p ? p.id : null; var d = dealer(dealerId); p = p || pre || {};
    function inp(k, l, x, val) { return '<label class="field">' + l + '<input id="dp-' + k + '" value="' + e(val != null ? val : p[k] || '') + '" ' + (x || '') + '></label>'; }
    open(head((ST.editDisp ? 'Edit dispatch' : 'New dispatch') + ' · ' + e(d ? d.name : '')) + '<div class="db"><form id="dpform" autocomplete="off"><div class="form"><label class="field">Type<select id="dp-kind">' + opt(DKINDS, p.kind || 'Partial') + '</select></label><label class="field">Status<select id="dp-status">' + opt(DSTAT, p.status || 'Delivered') + '</select></label><label class="field">Date<input type="date" id="dp-date" value="' + e(p.date !== undefined ? p.date || '' : T()) + '"></label>' + inp('qty', 'Number of samples', 'type="number" min="0"', p.qty || '') + '<label class="field full">Sample codes<input id="dp-codes" value="' + e(p.codes || '') + '" placeholder="e.g. 2118, 2117, 2120 (leave empty for a full set if codes are not listed)"></label><label class="field">Sent how<input id="dp-method" list="dl-meth" value="' + e(p.method || '') + '"></label>' + inp('by_person', 'Sent by') + '<label class="field">Return due (if lent)<input type="date" id="dp-return" value="' + e(p.return_due || '') + '"></label><label class="field full">Notes<textarea id="dp-notes">' + e(p.notes || '') + '</textarea></label></div><datalist id="dl-meth">' + METHODS.map(function (m) { return '<option value="' + e(m) + '">'; }).join('') + '</datalist><div class="row" style="margin-top:16px"><button class="btn primary" type="submit">Save dispatch</button><button type="button" class="btn" data-dx="open" data-id="' + e(dealerId) + '">Cancel</button></div></form></div>');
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

  document.addEventListener('click', function (ev) {
    var t = ev.target.closest('[data-dx]'); if (!t) return; var a = t.getAttribute('data-dx'), id = t.getAttribute('data-id');
    if (t.tagName === 'A') ev.preventDefault();
    if (a === 'tab') { ST.tab = id; render(); }
    else if (a === 'open') detail(id);
    else if (a === 'log') detail(id, true);
    else if (a === 'close') close();
    else if (a === 'seed') seed();
    else if (a === 'newdealer') dealerForm(null);
    else if (a === 'editdealer') dealerForm(id);
    else if (a === 'nf') nextFollow(id, +t.getAttribute('data-n'));
    else if (a === 'lnext') $('l-next').value = NH.addDays($('l-date').value || T(), +t.getAttribute('data-n'));
    else if (a === 'newdisp') dispForm(id);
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
    else if (a === 'mkupd') makeUpdate(id);
    else if (a === 'bulkupd') { var ids = S.dealers.filter(function (d) { return d.stage !== 'Inactive' && DV[d.id].missing.length; }).map(function (d) { return d.id; }); if (!ids.length) return; var pr = Promise.resolve(); ids.forEach(function (i) { pr = pr.then(function () { return makeUpdate(i); }); }); }
    else if (a === 'ctoggle') { var c = S.catalog.filter(function (x) { return x.id === id; })[0]; if (c) save('PUT', '/api/catalog?id=' + encodeURIComponent(id), Object.assign({}, c, { status: c.status === 'Discontinued' ? 'Active' : 'Discontinued' }), c.status === 'Discontinued' ? 'Reactivated' : 'Discontinued'); }
    else if (a === 'cdel') { if (confirm('Remove code ' + id + ' from the catalog?')) save('DELETE', '/api/catalog?id=' + encodeURIComponent(id), null, 'Code removed'); }
  });
  dlg().addEventListener('click', function (ev) { if (ev.target === dlg()) close(); });
  dlg().addEventListener('close', function () { ST.mode = ''; });

  function bind(id, ev, fn) { document.addEventListener(ev, function (x) { if (x.target.id === id) fn(x.target, x); }); }
  bind('dtype', 'change', function (el) { ST.f.type = el.value; render(); });
  bind('dstage', 'change', function (el) { ST.f.stage = el.value; render(); });
  bind('down', 'change', function (el) { ST.f.owner = el.value; render(); });
  bind('dflag', 'change', function (el) { ST.f.flag = el.value; render(); });
  bind('dq', 'input', function (el) { ST.f.q = el.value; render(); var q = $('dq'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); });

  document.addEventListener('submit', function (ev) {
    var f = ev.target, id = f.id; if (['dlog', 'dform', 'dpform', 'catform'].indexOf(id) < 0) return; ev.preventDefault();
    var g = function (k) { return $(k).value.trim(); }, btn = f.querySelector('button[type=submit]'); btn.disabled = true;
    var done = function (p) { p.then(null, function () { btn.disabled = false; }); };
    if (id === 'dlog') {
      var d = dealer(ST.id), rec = { dealer_id: d.id, date: g('l-date'), kind: g('l-kind'), by_person: g('l-by'), note: g('l-note'), next_follow: g('l-next') };
      done(save('POST', '/api/dealer-activity', rec).then(function () { var d2 = dealer(d.id); return putDealer(d2, { next_follow: rec.next_follow, stage: raise(d2, 'Contacted') }, 'Follow-up saved'); }));
    } else if (id === 'dform') {
      var body = { name: g('df-name'), type: g('df-type'), contact: g('df-contact'), phone: g('df-phone'), city: g('df-city'), address: g('df-address'), owners: g('df-owners'), stage: g('df-stage'), priority: g('df-priority'), next_follow: g('df-next'), notes: g('df-notes') };
      if (ST.id) done(save('PUT', '/api/dealers?id=' + encodeURIComponent(ST.id), body, 'Dealer saved').then(function () { detail(ST.id); }));
      else done(save('POST', '/api/dealers', body, 'Dealer added').then(function (r) { detail(r.ids[0]); }));
    } else if (id === 'dpform') {
      var cs = codes(g('dp-codes')), qty = parseInt(g('dp-qty'), 10) || cs.length, st = g('dp-status');
      var pb = { dealer_id: ST.id, date: g('dp-date'), kind: g('dp-kind'), status: st, qty: qty, codes: cs.join(','), method: g('dp-method'), by_person: g('dp-by_person'), return_due: g('dp-return'), notes: g('dp-notes') };
      var dl = dealer(ST.id), ep = ST.editDisp;
      var r = ep ? save('PUT', '/api/dispatches?id=' + encodeURIComponent(ep), pb, 'Dispatch saved') : save('POST', '/api/dispatches', pb, 'Dispatch saved');
      done(r.then(function () { var d3 = dealer(ST.id); var tgt = st === 'To be sent' ? 'Samples to be sent' : st === 'Returned' ? d3.stage : 'Samples delivered'; var ns = raise(d3, tgt); if (ns !== d3.stage) return putDealer(d3, { stage: ns }); }).then(function () { detail(ST.id); }));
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
    var st = stats(), t = T();
    var h = '<div class="card" style="margin-top:14px"><div class="row" style="justify-content:space-between"><h2 style="margin:0">Dealers</h2><a class="btn sm" href="#dealers">Open dealers</a></div><div class="row" style="margin:12px 0;gap:22px"><div><div class="note">Dealers</div><b style="font-size:22px">' + st.dealers + '</b></div><div><div class="note">Follow-ups overdue</div><b style="font-size:22px;color:' + (st.overdue ? 'var(--bad)' : 'inherit') + '">' + st.overdue + '</b></div><div><div class="note">Samples to be sent</div><b style="font-size:22px">' + st.tosend + '</b></div><div><div class="note">Sample updates needed</div><b style="font-size:22px">' + st.upd + '</b></div></div>';
    h += st.due.length ? '<div class="tw"><table><tbody>' + st.due.slice(0, 6).map(function (v) { return '<tr data-dx="open" data-id="' + e(v.d.id) + '" style="cursor:pointer"><td><b>' + e(v.d.name) + '</b><div class="muted">' + e(v.d.owners) + '</div></td><td class="num" style="' + (v.overdue ? 'color:var(--bad);font-weight:600' : '') + '">' + (v.overdue ? NH.diffDays(v.d.next_follow, t) + ' days late' : 'Today') + '</td></tr>'; }).join('') + '</tbody></table></div>' : '<p class="note" style="margin:0">No dealer follow-ups are due. Dealers without a next date are listed under Dealers → Follow-ups.</p>';
    return h + '</div>';
  }
  function reportLines(a, b) {
    if (S.dealersErr || !S.dealers.length) return [];
    var st = stats(), L = [], inr = function (d) { return d && d >= a && d <= b; };
    DV = derive(); st = stats();
    var acts = S.activity.filter(function (x) { return inr(x.date); }), sent = S.dispatches.filter(function (p) { return inr(p.date) && (p.status === 'Sent' || p.status === 'Delivered'); });
    if (!acts.length && !sent.length && !st.overdue && !st.tosend && !st.upd && !st.due.length) return [];
    L.push('', '*Dealers*', 'Follow-ups done: ' + acts.length + '  |  Samples sent / delivered: ' + sent.length + '  |  Overdue follow-ups: ' + st.overdue + '  |  Samples still to send: ' + st.tosend + '  |  Updates needed: ' + st.upd);
    acts.forEach(function (x) { var d = dealer(x.dealer_id); L.push('• ' + (d ? d.name : '?') + ' – ' + x.kind + (x.by_person ? ' (' + x.by_person + ')' : '') + (x.note ? ': ' + x.note.replace(/^Imported from sheet:? ?/, '') : '')); });
    sent.forEach(function (p) { var d = dealer(p.dealer_id); L.push('• Samples ' + p.status.toLowerCase() + ': ' + (d ? d.name : '?') + ' – ' + p.kind + (p.qty ? ' (' + p.qty + ')' : '')); });
    var due = st.due.slice(0, 8); if (due.length) { L.push('Dealer follow-ups due:'); due.forEach(function (v) { L.push('• ' + v.d.name + ' – ' + (v.overdue ? NH.diffDays(v.d.next_follow, T()) + ' days overdue' : 'today') + (v.d.owners ? ' (' + v.d.owners + ')' : '')); }); }
    return L;
  }
  NH.dealers = { render: render, dashCard: dashCard, reportLines: reportLines, dataChanged: function () {
    var ae = document.activeElement, inDlg = ae && ae.closest && ae.closest('#ddlg') && /INPUT|SELECT|TEXTAREA/.test(ae.tagName);
    DV = derive();
    if (S.view === 'dealers') render();
    if (dlg().open && ST.mode === 'detail' && !inDlg) detail(ST.id);
  } };
})();
