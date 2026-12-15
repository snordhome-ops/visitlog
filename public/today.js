/* Nord Home Sales Desk: Today screen and the global "+ Add" menu. */
(function () {
  'use strict';
  var NH = window.NH, S = NH.state, esc = NH.esc, $ = function (i) { return document.getElementById(i); };
  function who() { try { return localStorage.getItem('nh_who') || ''; } catch (e) { return ''; } }
  function setWho(v) { try { localStorage.setItem('nh_who', v); } catch (e) { } }
  function people() {
    var m = {}; S.visits.concat(S.quotes).forEach(function (x) { var k = NH.spKey(x.salesperson || x.sales); if (k) m[k] = 1; });
    return Object.keys(m).sort().map(function (k) { return k.charAt(0).toUpperCase() + k.slice(1); });
  }
  function chip(t, c) { return '<span class="chip' + (c ? ' ' + c : '') + '">' + esc(t) + '</span>'; }
  function dueChip(date) { var t = NH.today(); if (date < t) return chip(NH.diffDays(date, t) + 'd late', 'bad'); return chip('Today', 'warn'); }
  function row(main, sub, right, btns, attr) {
    return '<div class="td"' + (attr || '') + '><div class="tdm"><b>' + main + '</b><div class="muted">' + sub + '</div></div><div class="tdr">' + right + '</div><div class="tdb">' + btns + '</div></div>';
  }
  function render() {
    var el = $('v-today'); if (!el) return;
    var ed = NH.canEdit(), t = NH.today(), o = who(), D = NH.dealers, ok = D && !S.dealersErr && S.dealers.length;
    var hr = new Date().getHours(), greet = hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
    var mineV = function (v) { return !o || NH.spKey(v.salesperson) === o.toLowerCase(); };
    var due = [], st = null;
    if (ok) { st = D.stats(); due = D.queue().filter(function (it) { return it.date && it.date <= t && (!o || D.ownsItem(it, o)); }).sort(function (a, b) { return a.date < b.date ? -1 : 1; }); }
    var hot = S.visits.filter(function (v) { return v.temp === 'Hot' && !NHS.isSale(v.status) && v.status !== 'Lost / not interested' && mineV(v); }).sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    var oq = S.quotes.filter(function (q) { return q.status === 'Open' && (!o || NH.spKey(q.sales) === o.toLowerCase()); });
    var exp = oq.filter(function (q) { return q.expiry && q.expiry < t; });
    var vt = S.visits.filter(function (v) { return v.date === t && mineV(v); }).length;
    var ft = S.activity.filter(function (a) { return a.date === t && (!o || NH.spKey(a.by_person) === o.toLowerCase()); }).length;
    var h = '<div class="ph"><div><h1>' + greet + '</h1><p>' + esc(NH.dDay(t)) + (o ? ' · showing ' + esc(o) + '’s work' : ' · showing everyone') + '</p></div><div class="acts"><select class="sel" id="twho" aria-label="Show work for"><option value="">Everyone</option>' + people().map(function (p) { return '<option' + (p === o ? ' selected' : '') + '>' + esc(p) + '</option>'; }).join('') + '</select></div></div>';
    h += '<div class="tk">' +
      '<div class="tkc' + (due.length ? ' hl' : '') + '"><div class="n">' + due.length + '</div><div class="l">to do now</div></div>' +
      '<div class="tkc"><div class="n">' + hot.length + '</div><div class="l">hot leads</div></div>' +
      '<div class="tkc"><div class="n">' + oq.length + '</div><div class="l">quotes open' + (exp.length ? ' · ' + exp.length + ' expired' : '') + '</div></div>' +
      '<div class="tkc"><div class="n">' + (ok && st ? st.tosend : 0) + '</div><div class="l">samples to send</div></div></div>';
    h += '<div class="card"><h2>To do now <small>follow-ups due or late</small></h2>';
    if (!ok) h += '<p class="muted">Dealers are not set up yet. Open the Dealers screen to load them.</p>';
    else if (!due.length) h += '<p class="muted">Nothing due. You are all caught up. ✓</p>';
    else {
      h += due.slice(0, 12).map(function (it) {
        var isD = it.kind === 'dealer', d = isD ? D.dealer(it.id) : null;
        var btns = (isD ? D.callBtns(it.phone) + (ed ? '<button type="button" class="btn sm primary" data-dx="log" data-id="' + esc(it.id) + '">Log</button>' : '') : '<button type="button" class="btn sm" data-dx="qopen" data-id="' + esc(it.id) + '">Open</button>');
        var note = it.note ? esc(String(it.note).slice(0, 90)) : esc(it.sub);
        return row(esc(it.title), (isD ? esc(it.sub) + (it.note ? ' · “' + note + '”' : '') : esc(it.sub)), dueChip(it.date), btns, isD ? ' data-dx="open" data-id="' + esc(it.id) + '"' : '');
      }).join('');
      if (due.length > 12) h += '<div style="margin-top:10px"><button type="button" class="btn sm" data-dx="tab" data-id="fu">See all ' + due.length + '</button></div>';
    }
    h += '</div>';
    h += '<div class="grid g2x" style="margin-top:14px"><div class="card"><h2>Hot leads <small>walk-ins who are ready</small></h2>' + (hot.length ? hot.slice(0, 6).map(function (v) {
      var ph = String(v.phone || '').replace(/[^\d+]/g, '');
      return row(esc(v.client), esc([NH.dShort(v.date), v.status, v.interest].filter(Boolean).join(' · ')), '', (ph ? '<a class="btn sm" href="tel:' + esc(ph) + '">Call</a> ' : '') + (ed ? '<button type="button" class="btn sm" data-quote="' + esc(v.id) + '">Quote</button>' : ''), '');
    }).join('') : '<p class="muted">No hot leads open. Mark a visit as “Hot” to see it here.</p>') + '</div>' +
      '<div class="card"><h2>Also today</h2><div class="tl">' +
      '<div><b>' + vt + '</b> visit' + (vt === 1 ? '' : 's') + ' logged today</div><div><b>' + ft + '</b> dealer follow-up' + (ft === 1 ? '' : 's') + ' done today</div>' +
      (ok && st && st.tosend ? '<div><button type="button" class="lnk" data-dx="stab" data-id="send"><b>' + st.tosend + '</b> dealer' + (st.tosend === 1 ? '' : 's') + ' waiting for samples →</button></div>' : '') +
      (ok && st && st.upd ? '<div><button type="button" class="lnk" data-dx="stab" data-id="upd"><b>' + st.upd + '</b> dealer' + (st.upd === 1 ? '' : 's') + ' missing new samples →</button></div>' : '') +
      (exp.length ? '<div><button type="button" class="lnk" data-go="quotes"><b>' + exp.length + '</b> quote' + (exp.length === 1 ? '' : 's') + ' expired, chase or close →</button></div>' : '') +
      '</div></div></div>';
    el.innerHTML = h;
  }
  NH.home = { render: render };

  /* ---------- global Add menu ---------- */
  var dl = $('adlg');
  function menu() {
    dl.innerHTML = '<div class="dh"><h2>Add</h2><button type="button" data-add="close" aria-label="Close">×</button></div><div class="db addm">' +
      [['visit', 'New visit', 'A walk-in client at the showroom'], ['follow', 'Log a conversation', 'You called, messaged or met a dealer'], ['quote', 'New quotation', 'Start a quotation'], ['sample', 'Send samples', 'Record a sample dispatch to a dealer']].map(function (x) {
        return '<button type="button" class="am" data-add="' + x[0] + '"><b>' + x[1] + '</b><span>' + x[2] + '</span></button>';
      }).join('') + '</div>';
    if (!dl.open) dl.showModal();
  }
  function pick(kind) {
    dl.innerHTML = '<div class="dh"><h2>' + (kind === 'follow' ? 'Which dealer?' : 'Send samples to…') + '</h2><button type="button" data-add="close" aria-label="Close">×</button></div><div class="db"><input class="inp" id="apq" type="search" placeholder="Type dealer name…" autocomplete="off" style="width:100%"><div id="apl" class="apl"></div></div>';
    dl.dataset.kind = kind; list(''); $('apq').focus();
  }
  function list(q) {
    q = q.toLowerCase(); var L = S.dealers.filter(function (d) { return !q || (d.name + ' ' + (d.city || '')).toLowerCase().indexOf(q) >= 0; }).sort(function (a, b) { return a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1; }).slice(0, 8);
    $('apl').innerHTML = L.length ? L.map(function (d) { return '<button type="button" class="am" data-add-d="' + esc(d.id) + '"><b>' + esc(d.name) + '</b><span>' + esc([d.type, d.city].filter(Boolean).join(' · ')) + '</span></button>'; }).join('') : '<p class="muted">No dealer found.</p>';
  }
  document.addEventListener('input', function (e) { if (e.target.id === 'apq') list(e.target.value); });
  document.addEventListener('change', function (e) { if (e.target.id === 'twho') { setWho(e.target.value); render(); } });
  document.addEventListener('click', function (e) {
    var d = e.target.closest('[data-add-d]');
    if (d) { var k = dl.dataset.kind, id = d.getAttribute('data-add-d'); dl.close(); if (k === 'follow') NH.dealers.log(id); else NH.dealers.dispatch(id); return; }
    var g = e.target.closest('[data-go]'); if (g) { NH.go(g.getAttribute('data-go')); return; }
    var a = e.target.closest('[data-add]'); if (a) {
      var v = a.getAttribute('data-add');
      if (v === 'menu') menu(); else if (v === 'close') dl.close();
      else if (v === 'visit') { dl.close(); NH.openVisit(null); }
      else if (v === 'quote') { dl.close(); NH.quote.create(); }
      else if (v === 'follow') { dl.close(); NH.dealers.setTab('fu'); NH.go('dealers'); }
      else if (v === 'sample') { if (!S.dealers.length) { dl.close(); NH.toast('Add dealers first on the Dealers screen.'); } else pick(v); }
      return;
    }
    var n = e.target.closest('#nav a[data-v="dealers"], #mobnav a[data-v="dealers"]');
    if (n && NH.dealers) { e.preventDefault(); NH.dealers.closePage(); NH.go('dealers'); }
  });
  dl.addEventListener('click', function (e) { if (e.target === dl) dl.close(); });
})();
