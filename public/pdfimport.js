/* Import a quotation PDF (made by this app or the original Nord Home quotation maker) into an editable quotation.
   Works on PDFs that contain real text. pdf.js is loaded on demand from /vendor, so nothing is downloaded until you use it. */
(function () {
  'use strict';
  var NH = window.NH = window.NH || {};
  var lib = null;
  function load() {
    if (!lib) lib = import('/vendor/pdf.min.mjs').then(function (m) { m.GlobalWorkerOptions.workerSrc = '/vendor/pdf.worker.min.mjs'; return m; });
    return lib;
  }
  var PCT = [7, 33, 11, 8, 13, 13, 15];
  var HEAD = [/^sr/i, /^product/i, /^unit$/i, /^qty/i, /^unit\s*price/i, /^rate/i, /^price/i];
  var EXTRA = /^(sales total|sub total|less:? ?returns|freight|discount|total amount|advance payment|balance payment|refund payable)/i;
  function num(v) { var n = parseFloat(String(v == null ? '' : v).replace(/[^0-9.]/g, '')); return isNaN(n) ? 0 : n; }
  function clean(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }

  function extract(file) {
    return load().then(function (pdfjs) {
      return file.arrayBuffer().then(function (buf) { return pdfjs.getDocument({ data: new Uint8Array(buf) }).promise; });
    }).then(function (doc) {
      var out = [], p = Promise.resolve();
      for (var i = 1; i <= doc.numPages; i++) (function (n) {
        p = p.then(function () { return doc.getPage(n); }).then(function (pg) { return pg.getTextContent(); }).then(function (tc) {
          tc.items.forEach(function (it) { if (it.str && it.str.trim()) out.push({ s: it.str, x: it.transform[4], y: -it.transform[5] + n * 100000, w: it.width, h: Math.abs(it.height) || 9 }); });
        });
      })(i);
      return p.then(function () { return out; });
    });
  }

  // join text fragments: in reading order, adding a space where there is a gap or a new line
  function join(items) {
    var s = '', prev = null;
    items.forEach(function (it) {
      if (prev) { var same = Math.abs(it.y - prev.y) < it.h * 0.5, gap = it.x - (prev.x + prev.w); s += (!same || gap > it.h * 0.15) && !/\s$/.test(s) && !/^\s/.test(it.s) ? ' ' : ''; }
      s += it.s; prev = it;
    });
    return clean(s);
  }
  function lines(items) {
    var L = [], arr = items.slice().sort(function (a, b) { return a.y - b.y || a.x - b.x; });
    arr.forEach(function (it) { var l = L[L.length - 1]; if (l && Math.abs(it.y - l.y) < Math.max(3, it.h * 0.45)) l.items.push(it); else L.push({ y: it.y, items: [it] }); });
    L.forEach(function (l) { l.items.sort(function (a, b) { return a.x - b.x; }); l.text = join(l.items); l.x2 = Math.max.apply(null, l.items.map(function (i) { return i.x + i.w; })); });
    return L;
  }
  function iso(y, m, d) { y = +y; m = +m; d = +d; if (!y || m < 1 || m > 12 || d < 1 || d > 31) return ''; return y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0'); }
  function parseDate(s) {
    s = clean(s); var m;
    if ((m = /(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s))) return iso(m[1], m[2], m[3]);
    if ((m = /(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/.exec(s))) return iso(m[3].length === 2 ? '20' + m[3] : m[3], m[2], m[1]);
    var mon = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
    if ((m = /(\d{1,2})\s+([A-Za-z]{3})[a-z]*\.?,?\s+(\d{2,4})/.exec(s)) && mon[m[2].toLowerCase()]) return iso(m[3].length === 2 ? '20' + m[3] : m[3], mon[m[2].toLowerCase()], m[1]);
    return '';
  }

  // items: [{s,x,y,w,h}] in PDF content order. std: the standard terms text. Returns { q, warnings, pdfTotal }.
  function parse(items, std) {
    var warn = [], q = { no: '', date: '', client: '', contact: '', sales: '', scontact: '', items: [], freight: '', discp: '', discount: '', advance: '', terms: '', status: 'Open', follow: '', vid: '' };
    var iProd = -1; items.forEach(function (it, k) { if (iProd < 0 && /^product\s*name/i.test(it.s.trim())) iProd = k; });
    if (iProd < 0) throw new Error('This does not look like a Nord Home quotation (no item table found).');
    var hy = items[iProd].y;

    /* ---- details block ---- */
    var M = join(items.slice(0, iProd)).replace(/\bSr\.?\s*No\.?\s*$/i, '');
    var LB = [['no', /(Invoice|Quotation|Quote)\s*(No\.?|Number|#)\s*:?/i], ['sales', /Sales\s*Person\s*:?/i], ['contact', /Client\s*Contact\s*(No\.?|Number)?\s*:?/i], ['client', /Client\s*Name\s*:?/i], ['date', /\bDate\s*:?/i], ['company', /Company\s*Name\s*:?/i]];
    var found = [];
    LB.forEach(function (l) { var m = l[1].exec(M); if (m) found.push({ k: l[0], i: m.index, e: m.index + m[0].length }); });
    found.sort(function (a, b) { return a.i - b.i; });
    var V = {}; found.forEach(function (f, n) { V[f.k] = clean(M.slice(f.e, n + 1 < found.length ? found[n + 1].i : undefined)); });
    q.no = (/^[A-Za-z0-9\-\/]+/.exec(V.no || '') || [''])[0];
    var sp = (V.sales || '').split('|'); q.sales = clean(sp[0]); q.scontact = clean(sp.slice(1).join(' '));
    q.contact = V.contact || ''; q.client = V.client || '';
    q.date = parseDate(V.date); if (!q.date) warn.push('Date could not be read; set it manually.');
    if (!q.no) warn.push('Quotation number could not be read.');
    if (!q.client) warn.push('Client name could not be read.');

    /* ---- table columns: fit the known column widths to the header positions ---- */
    var band = items.filter(function (it) { return Math.abs(it.y - hy) < 16; }), cum = [0];
    PCT.forEach(function (p, i) { cum.push(cum[i] + p); });
    var pts = [];
    HEAD.forEach(function (re, c) { var it = band.filter(function (b) { return re.test(b.s.trim()); })[0]; if (it) pts.push({ m: (cum[c] + PCT[c] / 2) / 100, c: it.x + it.w / 2 }); });
    var B = null;
    if (pts.length >= 4) {
      var n = pts.length, sm = 0, sc = 0, smm = 0, smc = 0; pts.forEach(function (p) { sm += p.m; sc += p.c; smm += p.m * p.m; smc += p.m * p.c; });
      var W = (n * smc - sm * sc) / (n * smm - sm * sm), Lf = (sc - W * sm) / n, err = Math.max.apply(null, pts.map(function (p) { return Math.abs(p.c - (Lf + W * p.m)); }));
      if (W > 200 && err < W * 0.05) B = cum.map(function (c) { return Lf + W * c / 100; });
    }
    if (!B) { // fallback: nearest header centre
      var cs = HEAD.map(function (re) { var it = band.filter(function (b) { return re.test(b.s.trim()); })[0]; return it ? it.x + it.w / 2 : null; });
      if (cs.some(function (x) { return x == null; })) throw new Error('Could not read the item table columns in this PDF.');
      B = [-1e9]; for (var i = 1; i < 7; i++) B.push((cs[i - 1] + cs[i]) / 2); B.push(1e9);
    }
    function col(it) { var cx = it.x + it.w / 2; for (var c = 6; c >= 0; c--) if (cx >= B[c]) return c; return 0; }

    /* ---- zones ---- */
    var iTerms = -1; items.forEach(function (it, k) { if (iTerms < 0 && k > iProd && /^terms\s*(and|&)\s*conditions/i.test(it.s.trim())) iTerms = k; });
    var termsY = iTerms >= 0 ? items[iTerms].y : 1e12;
    var body = items.filter(function (it, k) { return k > iProd && it.y < termsY - 0.1 && !HEAD.some(function (re, c) { return c !== 0 && re.test(it.s.trim()) && Math.abs(it.y - hy) < 16; }) && !(/^(sr\.?|no\.?|sr\.? ?no\.?)$/i.test(it.s.trim()) && col(it) === 0 && !/^\d/.test(it.s)); });
    var serials = body.filter(function (it) { return col(it) === 0 && /^\d{1,3}$/.test(it.s.trim()); }).sort(function (a, b) { return a.y - b.y; });
    var ex = body.filter(function (it) { return EXTRA.test(it.s.trim()); }), exY = ex.length ? Math.min.apply(null, ex.map(function (i) { return i.y; })) : termsY;
    if (!serials.length) throw new Error('No item rows were found in this PDF.');
    // a row can wrap onto several lines, so rows are the spaces between the serial numbers
    var rows = serials.map(function (s, k) { return { lo: k === 0 ? hy + 4 : (serials[k - 1].y + s.y) / 2, hi: k === serials.length - 1 ? (exY < 1e11 ? (s.y + exY) / 2 : termsY) : (s.y + serials[k + 1].y) / 2, cells: [[], [], [], [], [], [], []] }; });
    body.forEach(function (it) { if (EXTRA.test(it.s.trim())) return; rows.forEach(function (r) { if (it.y >= r.lo && it.y < r.hi && it.y < exY - 0.1) r.cells[col(it)].push(it); }); });
    rows.forEach(function (r) {
      var t = r.cells.map(function (c) { return join(c.sort(function (a, b) { return a.y - b.y || a.x - b.x; })); });
      var ret = /\(\s*return\s*\)/i.test(t[1]), dm = /\(\s*disc(?:ount)?\.?\s*([0-9.]+)\s*%\s*\)/i.exec(t[1]);
      function nm(s) { var x = String(s || '').replace(/[^0-9.]/g, ''); return x === '' || isNaN(parseFloat(x)) ? '' : String(parseFloat(x)); }
      var it = { t: ret ? 'R' : 'S', p: clean(t[1].replace(/\(\s*return\s*\)/i, '').replace(/\(\s*disc(?:ount)?\.?\s*[0-9.]+\s*%\s*\)/i, '')), d: dm ? String(parseFloat(dm[1])) : '', u: t[2], q: String(t[3]).replace(/,/g, ''), l: nm(t[4]), r: nm(t[5]) };
      if (it.p || it.q || it.l || it.r) q.items.push(it);
    });
    if (!q.items.length) throw new Error('No item rows were found in this PDF.');

    /* ---- charges ---- */
    var pdfTotal = null;
    lines(body.filter(function (it) { return it.y >= exY - 0.1; })).forEach(function (l) {
      var lab = l.items.filter(function (i) { return EXTRA.test(i.s.trim()); })[0], val = l.items[l.items.length - 1];
      if (!lab && !/^(sales total|less|freight|discount|total|advance|balance|refund)/i.test(l.text)) return;
      var key = (lab ? lab.s : l.text).trim().toLowerCase(), v = val && val !== lab ? num(val.s) : num(l.text.replace(/^[^0-9]*/, ''));
      if (/^freight/.test(key)) q.freight = v ? String(v) : '';
      else if (/^discount/.test(key)) { var pm = /discount\s*\(\s*([0-9.]+)\s*%/i.exec(l.text); if (pm) q.discp = String(parseFloat(pm[1])); else q.discount = v ? String(v) : ''; }
      else if (/^advance/.test(key)) q.advance = v ? String(v) : '';
      else if (/^total amount/.test(key)) pdfTotal = v;
    });

    /* ---- terms ---- */
    if (iTerms >= 0) {
      var tl = lines(items.filter(function (it, k) { return k > iTerms && !/^(nord homes|lahore)/i.test(it.s.trim()); }).filter(function (it) { return it.y > termsY + 1; }));
      var cut = tl.findIndex(function (l) { return /^nord homes/i.test(l.text) || /^lahore\s*\|/i.test(l.text); }); if (cut >= 0) tl = tl.slice(0, cut);
      var right = Math.max.apply(null, tl.map(function (l) { return l.x2; }).concat([0])), left = Math.min.apply(null, tl.map(function (l) { return l.items[0].x; }).concat([1e9]));
      var txt = '', prevWrap = false;
      tl.forEach(function (l, k) { txt += (k === 0 ? '' : prevWrap ? ' ' : '\n') + l.text; prevWrap = l.x2 > right - (right - left) * 0.04; });
      if (std && clean(txt) === clean(std)) q.terms = std; else q.terms = txt;
    }
    return { q: q, warnings: warn, pdfTotal: pdfTotal };
  }

  function fromFile(file, std) {
    if (!file) return Promise.reject(new Error('No file chosen'));
    if (file.size > 15 * 1048576) return Promise.reject(new Error('This PDF is too large (max 15 MB).'));
    return extract(file).then(function (items) {
      if (!items.length) throw new Error('This PDF has no selectable text (it may be a scan or a photo). Please use the original PDF.');
      return parse(items, std);
    });
  }
  NH.pdfImport = { fromFile: fromFile, parse: parse };
})();
