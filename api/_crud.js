// Generic list / create / update / delete handler for a Supabase table, with field validation.
// Used by the dealer endpoints. A schema lists each column: type 'text' | 'date' | 'int'.
const { sb, guard, listAll, rid } = require('./_lib');

function build(schema, o) {
  const cols = Object.keys(schema);
  function clean(b, forUpdate) {
    if (!b || typeof b !== 'object') return null;
    const row = {};
    for (const c of cols) {
      const f = schema[c], v = b[c];
      if (f.type === 'date') {
        const s = v == null ? '' : String(v).slice(0, 10);
        row[c] = /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
        if (f.req && !row[c]) return null;
      } else if (f.type === 'num') {
        const n = Number(v); row[c] = isFinite(n) ? Math.max(0, Math.min(Math.round(n), 1e11)) : 0;
      } else if (f.type === 'int') {
        const n = parseInt(v, 10); row[c] = isNaN(n) ? 0 : Math.max(0, Math.min(n, 1e6));
      } else {
        row[c] = String(v == null ? '' : v).trim().slice(0, f.max || 500);
        if (f.req && !row[c]) return null;
      }
    }
    row.created = Number(b.created) > 0 ? Math.floor(Number(b.created)) : Date.now();
    if (o.updated) row.updated = Date.now();
    return row;
  }
  return async (req, res) => {
    const write = req.method !== 'GET';
    if (!(await guard(req, res, write))) return;
    try {
      const id = req.query && req.query.id ? String(req.query.id).slice(0, 60) : '';
      if (req.method === 'GET') return res.status(200).json(await listAll(o.table, '*', o.order || 'created.asc'));
      if (req.method === 'POST') {
        const items = Array.isArray(req.body) ? req.body.slice(0, 500) : [req.body];
        const rows = [];
        let supplied = false;
        for (const it of items) {
          const r = clean(it); if (!r) continue;
          const given = it && typeof it.id === 'string' && /^[A-Za-z0-9_.-]{1,60}$/.test(it.id) ? it.id : '';
          if (given) supplied = true;
          rows.push({ id: given || rid(), ...r });
        }
        if (!rows.length) return res.status(400).json({ error: 'invalid ' + o.label });
        await sb(o.table + (supplied ? '?on_conflict=id' : ''), { method: 'POST', headers: { Prefer: (supplied ? 'resolution=ignore-duplicates,' : '') + 'return=minimal' }, body: JSON.stringify(rows) });
        return res.status(200).json({ ok: true, ids: rows.map((r) => r.id) });
      }
      if (req.method === 'PUT') {
        const r = clean(req.body); if (!id || !r) return res.status(400).json({ error: 'invalid ' + o.label });
        delete r.created; // keep the original creation time
        await sb(o.table + '?id=eq.' + encodeURIComponent(id), { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(r) });
        return res.status(200).json({ ok: true });
      }
      if (req.method === 'DELETE') {
        if (!id) return res.status(400).json({ error: 'id required' });
        await sb(o.table + '?id=eq.' + encodeURIComponent(id), { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
        return res.status(200).json({ ok: true });
      }
      res.setHeader('Allow', 'GET, POST, PUT, DELETE');
      return res.status(405).json({ error: 'method not allowed' });
    } catch (e) {
      return res.status(500).json({ error: 'server error' });
    }
  };
}
module.exports = { build };
