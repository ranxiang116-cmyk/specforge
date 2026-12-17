/**
 * SpecForge Core Conversion Engine (Zero-dependency, browser & Node.js compatible)
 * Converts JSON payloads, JSON Schema, or cURL commands into:
 *   1. TypeScript Interfaces
 *   2. Zod Validation Schemas
 *   3. Python Pydantic v2 Models
 *   4. Go Structs with json tags
 *   5. PostgreSQL DDL (CREATE TABLE)
 *   6. JSON Schema (Draft 2020-12)
 *   7. Realistic Mock JSON Generator
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SpecForge = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function toPascal(str) {
    return String(str || 'Root')
      .replace(/[^a-zA-Z0-9]+/g, ' ')
      .trim()
      .split(/\s+/)
      .map(w => w.charAt(0).toUpperCase() + w.slice(1))
      .join('') || 'Root';
  }

  function toSnake(str) {
    return String(str || 'field')
      .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .toLowerCase() || 'field';
  }

  function isIsoDate(s) {
    return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})?)?$/.test(s);
  }

  function isEmail(s) {
    return typeof s === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
  }

  function isUrl(s) {
    return typeof s === 'string' && /^https?:\/\/[^\s]+$/.test(s);
  }

  function isUuid(s) {
    return typeof s === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s);
  }

  function inferKind(val) {
    if (val === null || val === undefined) return { kind: 'null' };
    if (Array.isArray(val)) {
      if (!val.length) return { kind: 'array', item: { kind: 'unknown' } };
      const firstObj = val.find(x => x && typeof x === 'object' && !Array.isArray(x));
      if (firstObj) {
        const merged = {};
        const optional = new Set();
        const objs = val.filter(x => x && typeof x === 'object' && !Array.isArray(x));
        const allKeys = new Set();
        objs.forEach(o => Object.keys(o).forEach(k => allKeys.add(k)));
        for (const k of allKeys) {
          let sample;
          for (const o of objs) {
            if (!(k in o) || o[k] === null || o[k] === undefined) optional.add(k);
            else if (sample === undefined) sample = o[k];
          }
          merged[k] = sample === undefined ? null : sample;
        }
        return { kind: 'array', item: { kind: 'object', value: merged, optional } };
      }
      return { kind: 'array', item: inferKind(val[0]) };
    }
    if (typeof val === 'object') return { kind: 'object', value: val, optional: new Set() };
    if (typeof val === 'boolean') return { kind: 'boolean' };
    if (typeof val === 'number') return { kind: Number.isInteger(val) ? 'integer' : 'number' };
    if (typeof val === 'string') {
      if (isUuid(val)) return { kind: 'string', format: 'uuid' };
      if (isEmail(val)) return { kind: 'string', format: 'email' };
      if (isUrl(val)) return { kind: 'string', format: 'url' };
      if (isIsoDate(val)) return { kind: 'string', format: 'datetime' };
      return { kind: 'string' };
    }
    return { kind: 'unknown' };
  }

  function parseCurl(raw) {
    const text = String(raw || '').trim();
    if (!/^curl\b/i.test(text)) return null;
    const methodMatch = text.match(/(?:-X|--request)\s+['"]?([A-Z]+)['"]?/i);
    const urlMatch = text.match(/['"]?(https?:\/\/[^\s'"]+)['"]?/i);
    const dataMatch = text.match(/(?:-d|--data|--data-raw|--data-binary)\s+(?:'([^']*)'|"((?:\\.|[^"])*)")/s);
    const headers = {};
    for (const m of text.matchAll(/(?:-H|--header)\s+['"]([^'"]+)['"]/g)) {
      const idx = m[1].indexOf(':');
      if (idx > 0) headers[m[1].slice(0, idx).trim()] = m[1].slice(idx + 1).trim();
    }
    let bodyObj = null;
    if (dataMatch) {
      const bodyStr = dataMatch[1] !== undefined ? dataMatch[1] : dataMatch[2].replace(/\\"/g, '"');
      try { bodyObj = JSON.parse(bodyStr); } catch { bodyObj = { rawBody: bodyStr }; }
    }
    return {
      method: methodMatch ? methodMatch[1].toUpperCase() : (bodyObj ? 'POST' : 'GET'),
      url: urlMatch ? urlMatch[1] : 'https://api.example.com/resource',
      headers,
      body: bodyObj || { ok: true, id: '123e4567-e89b-12d3-a456-426614174000' }
    };
  }

  function parseInput(raw) {
    const trimmed = String(raw || '').trim();
    if (!trimmed) throw new Error('Input is empty. Paste JSON or a cURL command.');
    const curl = parseCurl(trimmed);
    if (curl) {
      return { sourceType: 'curl', curl, data: curl.body };
    }
    try {
      const parsed = JSON.parse(trimmed);
      return { sourceType: 'json', curl: null, data: parsed };
    } catch (e) {
      throw new Error('Invalid JSON or cURL input: ' + e.message);
    }
  }

  function toTypeScript(data, rootName) {
    const blocks = [];
    const seen = new Set();

    function buildObj(obj, name, optSet) {
      let cls = toPascal(name);
      while (seen.has(cls)) cls += 'Item';
      seen.add(cls);
      const lines = [`export interface ${cls} {`];
      for (const [k, v] of Object.entries(obj || {})) {
        const safeKey = /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(k) ? k : JSON.stringify(k);
        const opt = (optSet && optSet.has(k)) || v === null ? '?' : '';
        const t = resolve(v, cls + toPascal(k));
        lines.push(`  ${safeKey}${opt}: ${t};`);
      }
      lines.push('}');
      blocks.push(lines.join('\n'));
      return cls;
    }

    function resolve(val, hint) {
      const info = inferKind(val);
      if (info.kind === 'null') return 'null';
      if (info.kind === 'boolean') return 'boolean';
      if (info.kind === 'integer' || info.kind === 'number') return 'number';
      if (info.kind === 'string') return 'string';
      if (info.kind === 'array') {
        if (info.item.kind === 'object') {
          const sub = buildObj(info.item.value, hint, info.item.optional);
          return `${sub}[]`;
        }
        const subT = resolve(Array.isArray(val) && val.length ? val[0] : null, hint);
        return `${subT}[]`;
      }
      if (info.kind === 'object') return buildObj(info.value, hint, info.optional);
      return 'unknown';
    }

    const rName = toPascal(rootName || 'Root');
    if (Array.isArray(data)) {
      const inner = resolve(data, rName);
      blocks.push(`export type ${rName}List = ${inner};`);
    } else if (data && typeof data === 'object') {
      buildObj(data, rName, new Set());
    } else {
      blocks.push(`export type ${rName} = ${resolve(data, rName)};`);
    }
    return blocks.join('\n\n');
  }

  function toZod(data, rootName) {
    const blocks = ["import { z } from 'zod';"];
    const seen = new Set();

    function buildObj(obj, name, optSet) {
      let sName = toPascal(name) + 'Schema';
      while (seen.has(sName)) sName = sName.replace(/Schema$/, 'ItemSchema');
      seen.add(sName);
      const lines = [`export const ${sName} = z.object({`];
      for (const [k, v] of Object.entries(obj || {})) {
        const safeKey = /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(k) ? k : JSON.stringify(k);
        let expr = resolve(v, toPascal(name) + toPascal(k));
        if ((optSet && optSet.has(k)) || v === null) expr += '.nullable().optional()';
        lines.push(`  ${safeKey}: ${expr},`);
      }
      lines.push('});');
      lines.push(`export type ${sName.replace(/Schema$/, '')} = z.infer<typeof ${sName}>;`);
      blocks.push(lines.join('\n'));
      return sName;
    }

    function resolve(val, hint) {
      const info = inferKind(val);
      if (info.kind === 'null') return 'z.null()';
      if (info.kind === 'boolean') return 'z.boolean()';
      if (info.kind === 'integer') return 'z.number().int()';
      if (info.kind === 'number') return 'z.number()';
      if (info.kind === 'string') {
        if (info.format === 'uuid') return 'z.string().uuid()';
        if (info.format === 'email') return 'z.string().email()';
        if (info.format === 'url') return 'z.string().url()';
        if (info.format === 'datetime') return 'z.string().datetime()';
        return 'z.string()';
      }
      if (info.kind === 'array') {
        if (info.item.kind === 'object') {
          const ref = buildObj(info.item.value, hint, info.item.optional);
          return `z.array(${ref})`;
        }
        return `z.array(${resolve(Array.isArray(val) && val.length ? val[0] : null, hint)})`;
      }
      if (info.kind === 'object') return buildObj(info.value, hint, info.optional);
      return 'z.unknown()';
    }

    const rName = toPascal(rootName || 'Root');
    if (Array.isArray(data)) {
      const expr = resolve(data, rName);
      blocks.push(`export const ${rName}ListSchema = ${expr};`);
    } else if (data && typeof data === 'object') {
      buildObj(data, rName, new Set());
    } else {
      blocks.push(`export const ${rName}Schema = ${resolve(data, rName)};`);
    }
    return blocks.join('\n\n');
  }

  function toPydantic(data, rootName) {
    const blocks = ['from __future__ import annotations\nfrom typing import Any, List, Optional\nfrom pydantic import BaseModel, Field'];
    const seen = new Set();

    function buildObj(obj, name, optSet) {
      let cls = toPascal(name);
      while (seen.has(cls)) cls += 'Item';
      seen.add(cls);
      const lines = [`class ${cls}(BaseModel):`];
      const entries = Object.entries(obj || {});
      if (!entries.length) lines.push('    pass');
      for (const [k, v] of entries) {
        const pyField = toSnake(k);
        let t = resolve(v, cls + toPascal(k));
        const isOpt = (optSet && optSet.has(k)) || v === null;
        if (isOpt) t = `Optional[${t}]`;
        const alias = pyField !== k ? `Field(${isOpt ? 'default=None, ' : ''}alias=${JSON.stringify(k)})` : (isOpt ? 'None' : null);
        lines.push(`    ${pyField}: ${t}${alias ? ' = ' + alias : ''}`);
      }
      blocks.push(lines.join('\n'));
      return cls;
    }

    function resolve(val, hint) {
      const info = inferKind(val);
      if (info.kind === 'null') return 'Any';
      if (info.kind === 'boolean') return 'bool';
      if (info.kind === 'integer') return 'int';
      if (info.kind === 'number') return 'float';
      if (info.kind === 'string') return 'str';
      if (info.kind === 'array') {
        if (info.item.kind === 'object') return `List[${buildObj(info.item.value, hint, info.item.optional)}]`;
        return `List[${resolve(Array.isArray(val) && val.length ? val[0] : null, hint)}]`;
      }
      if (info.kind === 'object') return buildObj(info.value, hint, info.optional);
      return 'Any';
    }

    const rName = toPascal(rootName || 'Root');
    if (Array.isArray(data)) {
      const itemType = resolve(data, rName);
      blocks.push(`# Root payload type: ${itemType}`);
    } else if (data && typeof data === 'object') {
      buildObj(data, rName, new Set());
    } else {
      blocks.push(`# Root scalar type: ${resolve(data, rName)}`);
    }
    return blocks.join('\n\n');
  }

  function toGoStruct(data, rootName) {
    const blocks = ['package schema'];
    const seen = new Set();

    function buildObj(obj, name, optSet) {
      let cls = toPascal(name);
      while (seen.has(cls)) cls += 'Item';
      seen.add(cls);
      const lines = [`type ${cls} struct {`];
      for (const [k, v] of Object.entries(obj || {})) {
        const goField = toPascal(k);
        let t = resolve(v, cls + goField);
        const isOpt = (optSet && optSet.has(k)) || v === null;
        const omitempty = isOpt ? ',omitempty' : '';
        if (isOpt && !t.startsWith('*') && !t.startsWith('[]') && t !== 'any') t = '*' + t;
        lines.push(`\t${goField} ${t} \`json:"${k}${omitempty}"\``);
      }
      lines.push('}');
      blocks.push(lines.join('\n'));
      return cls;
    }

    function resolve(val, hint) {
      const info = inferKind(val);
      if (info.kind === 'null') return 'any';
      if (info.kind === 'boolean') return 'bool';
      if (info.kind === 'integer') return 'int64';
      if (info.kind === 'number') return 'float64';
      if (info.kind === 'string') return 'string';
      if (info.kind === 'array') {
        if (info.item.kind === 'object') return `[]${buildObj(info.item.value, hint, info.item.optional)}`;
        return `[]${resolve(Array.isArray(val) && val.length ? val[0] : null, hint)}`;
      }
      if (info.kind === 'object') return buildObj(info.value, hint, info.optional);
      return 'any';
    }

    const rName = toPascal(rootName || 'Root');
    if (Array.isArray(data)) {
      const itemType = resolve(data, rName);
      blocks.push(`type ${rName}List ${itemType}`);
    } else if (data && typeof data === 'object') {
      buildObj(data, rName, new Set());
    } else {
      blocks.push(`type ${rName} ${resolve(data, rName)}`);
    }
    return blocks.join('\n\n');
  }

  function toPostgresSql(data, rootName) {
    const obj = Array.isArray(data) ? (data.find(x => x && typeof x === 'object') || { value: data[0] }) : (data && typeof data === 'object' ? data : { value: data });
    const table = toSnake(rootName || 'records');
    const cols = [];
    for (const [k, v] of Object.entries(obj || {})) {
      const col = toSnake(k);
      const info = inferKind(v);
      let sqlType = 'TEXT';
      if (info.kind === 'integer') sqlType = 'BIGINT';
      else if (info.kind === 'number') sqlType = 'DOUBLE PRECISION';
      else if (info.kind === 'boolean') sqlType = 'BOOLEAN';
      else if (info.kind === 'string' && info.format === 'uuid') sqlType = 'UUID';
      else if (info.kind === 'string' && info.format === 'datetime') sqlType = 'TIMESTAMPTZ';
      else if (info.kind === 'object' || info.kind === 'array') sqlType = 'JSONB';
      const nullable = v === null ? '' : ' NOT NULL';
      const pk = col === 'id' ? ' PRIMARY KEY' : '';
      cols.push(`  ${col} ${sqlType}${pk}${pk ? '' : nullable}`);
    }
    return `CREATE TABLE IF NOT EXISTS ${table} (\n${cols.join(',\n')}\n);`;
  }

  function toJsonSchema(data, rootName) {
    function build(val) {
      const info = inferKind(val);
      if (info.kind === 'null') return { type: 'null' };
      if (info.kind === 'boolean') return { type: 'boolean' };
      if (info.kind === 'integer') return { type: 'integer' };
      if (info.kind === 'number') return { type: 'number' };
      if (info.kind === 'string') {
        const s = { type: 'string' };
        if (info.format === 'datetime') s.format = 'date-time';
        else if (info.format) s.format = info.format;
        return s;
      }
      if (info.kind === 'array') {
        if (info.item.kind === 'object') return { type: 'array', items: build(info.item.value) };
        return { type: 'array', items: Array.isArray(val) && val.length ? build(val[0]) : {} };
      }
      if (info.kind === 'object') {
        const properties = {};
        const required = [];
        for (const [k, v] of Object.entries(info.value || {})) {
          properties[k] = build(v);
          if (v !== null && v !== undefined && !(info.optional && info.optional.has(k))) required.push(k);
        }
        return { type: 'object', properties, required, additionalProperties: false };
      }
      return {};
    }
    return JSON.stringify({
      $schema: 'https://json-schema.org/draft/2020-12/schema',
      title: toPascal(rootName || 'Root'),
      ...build(data)
    }, null, 2);
  }

  function generateMock(data, seedOffset = 1) {
    let idx = seedOffset;
    function walk(val, key = '') {
      const info = inferKind(val);
      if (info.kind === 'null') return null;
      if (info.kind === 'boolean') return (idx++ % 2) === 0;
      if (info.kind === 'integer') return Math.max(1, (val || 10) + (idx++ * 7));
      if (info.kind === 'number') return Number(((val || 19.99) + (idx++ * 1.25)).toFixed(2));
      if (info.kind === 'string') {
        if (info.format === 'uuid') return `550e8400-e29b-41d4-a716-44665544000${(idx++) % 9}`;
        if (info.format === 'email') return `user${idx++}@example.com`;
        if (info.format === 'url') return `https://api.example.com/v1/items/${idx++}`;
        if (info.format === 'datetime') return new Date(Date.now() + idx++ * 60000).toISOString();
        return `${key || 'sample'}_${idx++}`;
      }
      if (info.kind === 'array') {
        if (!Array.isArray(val) || !val.length) return [];
        return [walk(val[0], key), walk(val[0], key)];
      }
      if (info.kind === 'object') {
        const out = {};
        for (const [k, v] of Object.entries(val)) out[k] = walk(v, k);
        return out;
      }
      return null;
    }
    return JSON.stringify(walk(data), null, 2);
  }

  function convertAll(rawInput, rootName = 'ApiPayload') {
    const parsed = parseInput(rawInput);
    const data = parsed.data;
    return {
      sourceType: parsed.sourceType,
      curl: parsed.curl,
      typescript: toTypeScript(data, rootName),
      zod: toZod(data, rootName),
      pydantic: toPydantic(data, rootName),
      golang: toGoStruct(data, rootName),
      sql: toPostgresSql(data, rootName),
      jsonSchema: toJsonSchema(data, rootName),
      mock: generateMock(data, 1)
    };
  }

  return { convertAll, parseInput, parseCurl, toTypeScript, toZod, toPydantic, toGoStruct, toPostgresSql, toJsonSchema, generateMock };
});
