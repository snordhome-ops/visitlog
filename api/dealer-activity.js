// Follow-up log: every call, visit, WhatsApp or meeting with a dealer.
const { build } = require('./_crud');
module.exports = build({
  dealer_id: { type: 'text', max: 60, req: true }, date: { type: 'date', req: true }, kind: { type: 'text', max: 40 },
  by_person: { type: 'text', max: 120 }, note: { type: 'text', max: 3000 }, next_follow: { type: 'date' },
  outcome: { type: 'text', max: 40 }, next_step: { type: 'text', max: 300 },
}, { table: 'dealer_activity', label: 'follow-up', order: 'date.asc,created.asc' });
