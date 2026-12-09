/* 纯函数测试：node tests/converter.test.cjs */
const assert = require('node:assert');
const { toRMB, toMillis, convertUnit, UNIT_CATS } = require('../app.js');

let pass = 0;
function eq(actual, expected, label) {
  assert.strictEqual(actual, expected, `${label}\n  期望: ${expected}\n  实际: ${actual}`);
  pass++;
}

// ---- 人民币大写 ----
const rmbCases = [
  ['0', '零元整'],
  ['1', '壹元整'],
  ['10', '壹拾元整'],
  ['100', '壹佰元整'],
  ['1001', '壹仟零壹元整'],
  ['1010', '壹仟零壹拾元整'],
  ['10000', '壹万元整'],
  ['10100', '壹万零壹佰元整'],
  ['100000', '壹拾万元整'],
  ['1000000', '壹佰万元整'],
  ['10000000', '壹仟万元整'],
  ['100000000', '壹亿元整'],
  ['100000001', '壹亿零壹元整'],
  ['100010000', '壹亿零壹万元整'],
  ['100010001', '壹亿零壹万零壹元整'],
  ['100500000', '壹亿零伍拾万元整'],
  ['200000000000', '贰仟亿元整'],
  ['1000000000000', '壹万亿元整'],
  ['123456789.01', '壹亿贰仟叁佰肆拾伍万陆仟柒佰捌拾玖元零壹分'],
  ['1.05', '壹元零伍分'],
  ['1.5', '壹元伍角'],
  ['1.50', '壹元伍角'],
  ['0.05', '零元零伍分'],
  ['12.34', '壹拾贰元叁角肆分'],
  ['-5', '负伍元整']
];
for (const [input, expected] of rmbCases) {
  const r = toRMB(input);
  assert.ok(r.ok, `toRMB(${input}) 应当成功，却报错: ${r.error}`);
  eq(r.upper, expected, `toRMB(${input}).upper`);
}

// 错误分支
assert.strictEqual(toRMB('1.234').ok, false);
assert.strictEqual(toRMB('abc').ok, false);
assert.strictEqual(toRMB('').ok, false);
pass += 3;

// 小写格式化
eq(toRMB('1234567.8').lower, '1,234,567.80', '小写千分位');

// ---- 时间戳 ----
eq(toMillis('1765324800', 'auto'), 1765324800000, 'auto 秒');
eq(toMillis('1765324800000', 'auto'), 1765324800000, 'auto 毫秒');
eq(toMillis('1765324800', 's'), 1765324800000, '显式秒');
eq(toMillis('1765324800', 'ms'), 1765324800, '显式毫秒');

// ---- 单位换算 ----
const close = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
assert.ok(close(convertUnit(1, 'km', 'm', 'length'), 1000), '1 km = 1000 m'); pass++;
assert.ok(close(convertUnit(1, 'mi', 'm', 'length'), 1609.344), '1 mile = 1609.344 m'); pass++;
assert.ok(close(convertUnit(0, 'c', 'f', 'temperature'), 32), '0℃ = 32℉'); pass++;
assert.ok(close(convertUnit(100, 'c', 'k', 'temperature'), 373.15), '100℃ = 373.15K'); pass++;
assert.ok(close(convertUnit(1, 'gb', 'mb', 'data'), 1024), '1 GB = 1024 MB'); pass++;
assert.ok(close(convertUnit(500, 'g', 'jin', 'weight'), 1), '500g = 1 市斤'); pass++;
assert.ok(close(convertUnit(1, 'mu', 'm2', 'area'), 666.6666666667, 1e-6), '1 亩 ≈ 666.67 m²'); pass++;

// 每个类别的单位 key 唯一
for (const [cat, def] of Object.entries(UNIT_CATS)) {
  const keys = def.units.map(u => u.k);
  assert.strictEqual(new Set(keys).size, keys.length, `类别 ${cat} 有重复单位 key`);
  pass++;
}

console.log(`✓ 全部通过，共 ${pass} 条断言`);
