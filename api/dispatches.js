// Sample dispatches: each time samples are queued, sent, delivered or returned.
const { build } = require('./_crud');
module.exports = build({
  dealer_id: { type: 'text', max: 60, req: true }, date: { type: 'date' }, kind: { type: 'text', max: 40 }, status: { type: 'text', max: 30 },
  qty: { type: 'int' }, codes: { type: 'text', max: 800 }, method: { type: 'text', max: 60 }, by_person: { type: 'text', max: 120 },
  return_due: { type: 'date' }, notes: { type: 'text', max: 1500 }, photo: { type: 'text', max: 200 },
}, { table: 'sample_dispatches', label: 'dispatch', order: 'created.asc' });
