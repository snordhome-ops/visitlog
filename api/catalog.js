// Sample catalog: the list of sample codes you currently offer dealers.
const { build } = require('./_crud');
module.exports = build({
  name: { type: 'text', max: 200 }, batch: { type: 'text', max: 100 }, added: { type: 'date' }, status: { type: 'text', max: 20 },
}, { table: 'sample_catalog', label: 'sample', order: 'id.asc' });
