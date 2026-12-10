// Dealer sales imported from the ERP "Sales Analysis by Customer" sheet. One row per ERP customer per period.
// POST {period, replace?, rows:[...]}  : add rows (replace:true first clears that period)
// PUT ?id=  : link a customer to a dealer / mark ignored.   DELETE ?period= : remove a whole period.
const { sb, guard, listAll, rid } = require('./_lib');

const num = (v) => { const n = Number(v); return isFinite(n) ? Math.round(n) : 0; };
const str = (v, m) => String(v == null ? '' : v).trim().slice(0, m);

module.exports = async (req, res) => {
  const write = req.method !== 'GET';
  if (!(await guard(req, res, write))) return;
  try {
    const id = req.query && req.query.id ? String(req.query.id).slice(0, 60) : '';
    if (req.method === 'GET') return res.status(200).json(await listAll('dealer_sales', '*', 'period.asc,sales.desc'));
    if (req.method === 'POST') {
      const b = req.body || {}, period = str(b.period, 40), list = Array.isArray(b.rows) ? b.rows.slice(0, 1000) : [];
      if (!period || !list.length) return res.status(400).json({ error: 'period and rows required' });
      const rows = [], now = Date.now();
      for (const r of list) {
        const name = str(r && r.customer_name, 200); if (!name) continue;
        rows.push({ id: rid(), period, customer_code: str(r.customer_code, 40), customer_name: name, dealer_id: str(r.dealer_id, 60), ignored: r.ignored ? 1 : 0, direct: r.direct ? 1 : 0, auto: r.auto ? 1 : 0,
          orders: Math.max(0, num(r.orders)), sales: num(r.sales), profit: num(r.profit), open_orders: num(r.open_orders), created: now });
      }
      if (!rows.length) return res.status(400).json({ error: 'no valid rows' });
      // insert first, then remove the older rows of this period, so a failed import never leaves the period empty
      await sb('dealer_sales', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(rows) });
      if (b.replace) await sb('dealer_sales?period=eq.' + encodeURIComponent(period) + '&created=lt.' + now, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
      return res.status(200).json({ ok: true, count: rows.length });
    }
    if (req.method === 'PUT') {
      const b = req.body || {}; if (!id) return res.status(400).json({ error: 'id required' });
      const patch = { dealer_id: str(b.dealer_id, 60), ignored: b.ignored ? 1 : 0, direct: b.direct ? 1 : 0, auto: b.auto ? 1 : 0 };
      await sb('dealer_sales?id=eq.' + encodeURIComponent(id), { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(patch) });
      return res.status(200).json({ ok: true });
    }
    if (req.method === 'DELETE') {
      const period = req.query && req.query.period ? String(req.query.period).slice(0, 40) : '';
      if (!period) return res.status(400).json({ error: 'period required' });
      await sb('dealer_sales?period=eq.' + encodeURIComponent(period), { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
      return res.status(200).json({ ok: true });
    }
    res.setHeader('Allow', 'GET, POST, PUT, DELETE');
    return res.status(405).json({ error: 'method not allowed' });
  } catch (e) {
    return res.status(500).json({ error: 'server error' });
  }
};
