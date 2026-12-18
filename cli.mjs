#!/usr/bin/env node
// SpecForge Batch CLI — Zero-dependency JSON / cURL to Full-Stack Schema Generator
// Supports single file or batch directory conversion.
// Usage:
//   node cli.mjs <file-or-dir> --format typescript|zod|pydantic|golang|sql|jsonSchema|mock|all [--out ./generated] [--name RootName]

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const SpecForge = require('./engine.js');

const EXT = {
  typescript: '.ts',
  zod: '.zod.ts',
  pydantic: '.py',
  golang: '.go',
  sql: '.sql',
  jsonSchema: '.schema.json',
  mock: '.mock.json',
};

const args = process.argv.slice(2);
if (args.length === 0 || args.includes('-h') || args.includes('--help')) {
  console.log(`SpecForge CLI — Batch convert JSON / cURL files into TypeScript, Zod, Pydantic v2, Go, PostgreSQL DDL, JSON Schema & Mock JSON

Usage:
  node cli.mjs <input.json|dir> [--format typescript|zod|pydantic|golang|sql|jsonSchema|mock|all] [--out ./gen] [--name RootName]
`);
  process.exit(0);
}

const target = args[0];
const getOpt = (flag, def) => {
  const i = args.indexOf(flag);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
};

const fmt = getOpt('--format', 'typescript');
const outDir = getOpt('--out', '');
const customName = getOpt('--name', '');

function toPascal(s) {
  return String(s || 'Root')
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join('') || 'Root';
}

function processFile(filePath, rootName) {
  const raw = fs.readFileSync(filePath, 'utf8');
  const res = SpecForge.convertAll(raw, rootName);
  const formats = fmt === 'all' ? Object.keys(EXT) : [fmt];
  for (const f of formats) {
    if (!EXT[f]) {
      console.error(`Unknown format "${f}". Valid: ${Object.keys(EXT).join(', ')}, all`);
      process.exit(1);
    }
    const content = f === 'mock' ? JSON.stringify(res.mock, null, 2) + '\n' : res[f] + '\n';
    if (outDir) {
      fs.mkdirSync(outDir, { recursive: true });
      const base = path.basename(filePath, path.extname(filePath));
      const dest = path.join(outDir, `${base}${EXT[f]}`);
      fs.writeFileSync(dest, content, 'utf8');
      console.log(`Wrote ${dest}`);
    } else {
      process.stdout.write(content);
    }
  }
}

const stat = fs.statSync(target);
if (stat.isDirectory()) {
  const files = fs.readdirSync(target).filter((f) => /\.(json|curl|txt)$/i.test(f)).sort();
  if (!files.length) {
    console.error(`No .json/.curl/.txt files found in ${target}`);
    process.exit(1);
  }
  for (const f of files) {
    const full = path.join(target, f);
    const root = toPascal(path.basename(f, path.extname(f)));
    processFile(full, root);
  }
} else {
  const root = customName || toPascal(path.basename(target, path.extname(target)));
  processFile(target, root);
}
