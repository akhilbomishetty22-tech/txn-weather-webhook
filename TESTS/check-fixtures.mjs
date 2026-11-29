import fs from 'node:fs';
import assert from 'node:assert/strict';
const base=new URL('../FIXTURES/', import.meta.url);
const rows=JSON.parse(fs.readFileSync(new URL('transactions.json',base),'utf8'));
assert.equal(rows.length,7);assert.equal(new Set(rows.map(x=>x.transaction_id)).size,7);
assert.equal(rows.filter(x=>x.status==='SUCCESS'&&x.location.latitude<=90).length,5);
assert.equal(rows.filter(x=>x.status==='FAILED').length,1);
assert.ok(rows.some(x=>x.location.latitude>90));
console.log('PASS: seven transactions; five success fixtures; negative scenarios present');
