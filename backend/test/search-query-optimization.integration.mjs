import 'reflect-metadata';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import pg from 'pg';
import { parse } from 'dotenv';
import { DataSource } from 'typeorm';
import { ProductsService } from '../dist/modules/products/products.service.js';
import { SuppliersService } from '../dist/modules/suppliers/suppliers.service.js';

// Run from backend after building. Only fictional records in a disposable localhost database.
const env = parse(fs.readFileSync('.env'));
const local = { host: '127.0.0.1', port: Number(env.DB_PORT || 5432), user: env.DB_USERNAME, password: env.DB_PASSWORD };
const name = `rashidi_search_test_${process.pid}_${Date.now()}`;
assert(/^rashidi_search_test_\d+_\d+$/.test(name));
const admin = new pg.Client({ ...local, database: 'postgres' });
const entities = [];
for (const file of fs.readdirSync('dist/database/entities').filter((file) => file.endsWith('.entity.js'))) {
  entities.push(...Object.values(await import(pathToFileURL(path.resolve('dist/database/entities', file)).href)).filter((value) => typeof value === 'function'));
}
const queries = [];
const logger = { logQuery: (query) => queries.push(query), logQueryError() {}, logQuerySlow() {}, logSchemaBuild() {}, logMigration() {}, log() {} };
const db = new DataSource({ type: 'postgres', ...local, username: local.user, database: name, entities, synchronize: true, logging: ['query'], logger });
let created = false;
try {
  await admin.connect();
  assert.equal((await admin.query('SELECT host(inet_server_addr()) AS host')).rows[0].host, '127.0.0.1');
  await admin.query(`CREATE DATABASE "${name}"`); created = true;
  await db.initialize();
  const productRepo = db.getRepository('Product');
  await productRepo.insert(Array.from({ length: 50 }, (_, index) => ({ articleNumber: `TEST-${String(index).padStart(3, '0')}`, nameEn: `Fictional product ${index}`, imageData: Buffer.from('fictional image'), imageUpdatedAt: new Date(), currentStockPcs: 120 })));
  const products = new ProductsService(productRepo, db.getRepository('Category'), db.getRepository('StockLedger'), db.getRepository('Supplier'), {}, db);
  const all = await products.findAll({ search: 'TEST' });
  queries.length = 0;
  const suggestions = await products.findAll({ search: 'TEST', limit: 6 });
  assert.equal(suggestions.length, 6);
  assert.equal(queries.length, 1, 'Autocomplete must use one bounded SQL statement');
  assert.match(queries[0], /LIMIT 6/);
  assert(!queries[0].includes('imageData'), 'Autocomplete must not read image bytes');
  assert.deepEqual(suggestions, all.slice(0, 6));
  for (const limit of [0, -1, 101, 1.5, NaN]) await assert.rejects(products.findAll({ limit }), /between 1 and 100/);

  const supplierRepo = db.getRepository('Supplier');
  const [alpha, beta] = await supplierRepo.save([{ name: 'Alpha fictional supplier', totalPayable: 3.125 }, { name: 'Beta fictional supplier', totalPayable: 0 }]);
  await db.getRepository('PurchaseReceipt').insert(Array.from({ length: 500 }, (_, index) => ({ receiptNumber: `TEST-PR-${index}`, receiptDate: '2026-01-01', receivedBy: 'Fictional tester', supplierId: alpha.id, status: index % 2 ? 'COMPLETED' : 'CANCELLED' })));
  const baseline = await supplierRepo.createQueryBuilder('supplier').leftJoinAndSelect('supplier.purchases', 'purchases').orderBy('supplier.name', 'ASC').getRawMany();
  queries.length = 0;
  const service = new SuppliersService(supplierRepo, {});
  const summaries = await service.findAll();
  const summaryQueries = queries.length;
  assert.equal(summaryQueries, 1, 'Supplier summaries must use one SQL statement');
  assert.equal(summaries.length, 2);
  assert.equal(summaries.find((item) => item.id === alpha.id).shipmentCount, 500);
  assert.equal(summaries.find((item) => item.id === beta.id).shipmentCount, 0);
  assert.equal(summaries[0].totalPayable, 3.125);
  assert(summaries.every((item) => !Object.hasOwn(item, 'purchases')));
  assert(!queries[0].includes('purchases_'), 'Summary query must not select purchase details');
  console.log(JSON.stringify({ passed: true, autocompleteQueries: 1, autocompleteRows: suggestions.length, previousAutocompleteRows: all.length, supplierQueries: summaryQueries, supplierSummaryRows: summaries.length, previousJoinedRows: baseline.length, liveDatabaseAccessed: false }));
} finally {
  if (db.isInitialized) await db.destroy();
  if (created) await admin.query(`DROP DATABASE "${name}"`);
  await admin.end();
}
