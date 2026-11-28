// Full-set stock ledger: Opening balance, Received, Written off, Reorder level. Table "sample_stock".
const { build } = require('./_crud');
module.exports = build({
  kind: { type: 'text', max: 30, req: true }, qty: { type: 'int' }, date: { type: 'date', req: true }, note: { type: 'text', max: 500 },
}, { table: 'sample_stock', label: 'stock entry', order: 'date.asc,created.asc' });
