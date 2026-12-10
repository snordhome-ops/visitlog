// Monthly sales targets, per salesperson or per dealer. Table "targets".
const { build } = require('./_crud');
module.exports = build({
  scope: { type: 'text', max: 10, req: true }, name: { type: 'text', max: 200, req: true }, month: { type: 'text', max: 7, req: true }, amount: { type: 'num' },
}, { table: 'targets', label: 'target', order: 'month.desc,name.asc' });
