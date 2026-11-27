// Dealers: one row per dealer (kitchen makers, hardware shops, architects, carpenters...).
const { build } = require('./_crud');
module.exports = build({
  name: { type: 'text', max: 200, req: true }, type: { type: 'text', max: 60 }, contact: { type: 'text', max: 120 },
  phone: { type: 'text', max: 100 }, city: { type: 'text', max: 60 }, address: { type: 'text', max: 300 }, owners: { type: 'text', max: 120 },
  stage: { type: 'text', max: 40 }, priority: { type: 'text', max: 20 }, next_follow: { type: 'date' }, notes: { type: 'text', max: 3000 },
}, { table: 'dealers', label: 'dealer', updated: true, order: 'name.asc' });
