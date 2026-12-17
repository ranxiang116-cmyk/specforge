import assert from 'node:assert/strict';
import SpecForge from './engine.js';

const sampleJson = JSON.stringify({
  id: '550e8400-e29b-41d4-a716-446655440000',
  email: 'dev@example.com',
  website: 'https://example.com',
  createdAt: '2026-12-17T10:00:00Z',
  active: true,
  credits: 42,
  balance: 199.95,
  note: null,
  tags: ['api', 'schema'],
  items: [
    { sku: 'PRO-1', qty: 1 },
    { sku: 'PRO-2', qty: 2, discount: 0.1 }
  ]
});

const out = SpecForge.convertAll(sampleJson, 'OrderEvent');
assert.equal(out.sourceType, 'json');
assert.match(out.typescript, /export interface OrderEvent/);
assert.match(out.typescript, /discount\?: number;/);
assert.match(out.zod, /z\.string\(\)\.uuid\(\)/);
assert.match(out.zod, /z\.string\(\)\.email\(\)/);
assert.match(out.zod, /z\.string\(\)\.url\(\)/);
assert.match(out.zod, /z\.string\(\)\.datetime\(\)/);
assert.match(out.pydantic, /class OrderEvent\(BaseModel\):/);
assert.match(out.pydantic, /created_at: str = Field\(alias="createdAt"\)/);
assert.match(out.golang, /type OrderEvent struct/);
assert.match(out.golang, /json:"createdAt"/);
assert.match(out.sql, /CREATE TABLE IF NOT EXISTS order_event/);
assert.match(out.sql, /id UUID PRIMARY KEY/);
assert.match(out.sql, /created_at TIMESTAMPTZ NOT NULL/);

const parsedSchema = JSON.parse(out.jsonSchema);
assert.equal(parsedSchema.title, 'OrderEvent');
assert.equal(parsedSchema.properties.id.format, 'uuid');

const mockObj = JSON.parse(out.mock);
assert.equal(Array.isArray(mockObj.items), true);
assert.equal(mockObj.items.length, 2);

const curlCmd = `curl -X POST https://api.example.com/v1/orders -H "Authorization: Bearer tok" -d '{"orderId":101,"paid":true}'`;
const outCurl = SpecForge.convertAll(curlCmd, 'CreateOrder');
assert.equal(outCurl.sourceType, 'curl');
assert.equal(outCurl.curl.method, 'POST');
assert.match(outCurl.typescript, /orderId: number;/);
assert.match(outCurl.zod, /paid: z\.boolean\(\)/);

assert.throws(() => SpecForge.convertAll('   '), /Input is empty/);
assert.throws(() => SpecForge.convertAll('{bad json'), /Invalid JSON/);

console.log('ALL_SPECFORGE_TESTS_PASSED (16 assertions)');
