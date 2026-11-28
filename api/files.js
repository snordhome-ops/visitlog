// Photos / receipts for dispatches, stored in the private Supabase Storage bucket "attachments".
//   POST {type, data(base64)} -> {path}      GET ?path=... -> the file
const { storage, guard, rid } = require('./_lib');
const TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' };
module.exports = async (req, res) => {
  const write = req.method === 'POST';
  if (!(await guard(req, res, write))) return;
  try {
    if (req.method === 'POST') {
      const b = req.body || {}, ext = TYPES[b.type];
      if (!ext || typeof b.data !== 'string') return res.status(400).json({ error: 'unsupported file' });
      const buf = Buffer.from(b.data, 'base64');
      if (!buf.length || buf.length > 3 * 1024 * 1024) return res.status(400).json({ error: 'file too large (max 3 MB)' });
      const path = 'dispatch/' + rid() + '.' + ext;
      const r = await storage('attachments/' + path, { method: 'POST', headers: { 'Content-Type': b.type }, body: buf });
      if (!r.ok) return res.status(500).json({ error: 'upload failed' });
      return res.status(200).json({ ok: true, path });
    }
    if (req.method === 'GET') {
      const path = String((req.query && req.query.path) || '');
      if (!/^dispatch\/[A-Za-z0-9_-]+\.(jpg|png|webp|pdf)$/.test(path)) return res.status(400).json({ error: 'bad path' });
      const r = await storage('authenticated/attachments/' + path);
      if (!r.ok) return res.status(404).json({ error: 'not found' });
      const ext = path.split('.').pop(), type = Object.keys(TYPES).filter((k) => TYPES[k] === ext)[0];
      res.setHeader('Content-Type', type);
      res.setHeader('Cache-Control', 'private, max-age=300');
      return res.status(200).send(Buffer.from(await r.arrayBuffer()));
    }
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'method not allowed' });
  } catch (e) {
    return res.status(500).json({ error: 'server error' });
  }
};
