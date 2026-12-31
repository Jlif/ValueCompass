// 验证 finance.ts 的缓存逻辑（真实模块）：桩化 localStorage/fetch，统计网络请求数
// 跑法: npm run check:cache
import { readFileSync, writeFileSync, mkdtempSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const financeSrc = join(root, 'src', 'services', 'finance.ts');
// 把 import.meta.env.DEV 固定为 false，模拟生产构建（缓存开启）
const src = readFileSync(financeSrc, 'utf8').replace(/import\.meta\.env\.DEV/g, 'false');
const tempDir = mkdtempSync(join(tmpdir(), 'vc-cache-'));
const tmpTs = join(tempDir, 'finance_prod.ts');
writeFileSync(tmpTs, src);
// finance.ts 现在复用共享模块，拷贝到同一临时目录才能被 Node 解析
for (const file of ['cache.ts', 'http.ts']) {
  copyFileSync(join(root, 'src', 'services', file), join(tempDir, file));
}
copyFileSync(
  join(root, 'src', 'services', 'financePeriods.ts'),
  join(tempDir, 'financePeriods.ts')
);

// ---- 桩 ----
globalThis.window = {};
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};
let calls = 0;
const realFetch = globalThis.fetch;
globalThis.fetch = (url, ...rest) => {
  let u = String(url);
  if (u.startsWith('/em')) u = 'https://emweb.securities.eastmoney.com' + u.slice(3); // 模拟 Vite 代理
  if (u.includes('eastmoney')) calls++;
  return realFetch(u, ...rest);
};

const { fetchFinance } = await import(tmpTs);
const stock = { code: '600827', name: '百联股份', exchange: 'SH' };
const assert = (ok, msg) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${msg}`);
  if (!ok) process.exitCode = 1;
};

// 1) 首次：走网络
let t0 = Date.now();
const a = await fetchFinance(stock);
const first = calls;
assert(first > 0, `首次请求走网络（${first} 个请求, ${Date.now() - t0}ms）`);
assert(Object.keys(a.indicator).length > 0, '首次返回含指标数据');
assert(a.periodOrder?.includes(a.latestPeriod), '最新报告期已包含在三表请求中');
assert(a.periods?.[a.latestPeriod]?.reportType, 'A 股报告期包含报告类型');
assert(
  typeof a.indicator[a.latestPeriod]?.['经营现金流营收比'] === 'number',
  'A 股包含经营现金流营业收入比'
);
if (a.comparisonPeriod) {
  const latestParts = a.latestPeriod.split('-').map(Number);
  const comparisonParts = a.comparisonPeriod.split('-').map(Number);
  assert(a.periodOrder?.includes(a.comparisonPeriod), '去年同期已包含在三表请求中');
  assert(
    latestParts[0] - comparisonParts[0] === 1 &&
      latestParts[1] === comparisonParts[1] &&
      latestParts[2] === comparisonParts[2],
    '去年同期按相同月日匹配'
  );
}

// 2) 二次：命中缓存，零请求
calls = 0;
t0 = Date.now();
const b = await fetchFinance(stock);
assert(calls === 0, `二次命中缓存，零网络请求（耗时 ${Date.now() - t0}ms）`);
assert(JSON.stringify(a) === JSON.stringify(b), '缓存返回值与首次一致');

// 3) 公司类型缓存：换股票仍省掉探测请求
calls = 0;
await fetchFinance({ code: '600519', name: '贵州茅台', exchange: 'SH' });
// 首探 4 个 + 三表 5 个 + datacenter 1 个 = 10；缓存后再查应零请求
calls = 0;
await fetchFinance({ code: '600519', name: '贵州茅台', exchange: 'SH' });
assert(calls === 0, '茅台二次同样零请求');

// 4) TTL 过期后重新拉取
const raw = JSON.parse(store.get('vc.finance.v3'));
raw['600827'].t -= 25 * 3600 * 1000; // 回拨 25 小时
store.set('vc.finance.v3', JSON.stringify(raw));
calls = 0;
await fetchFinance(stock);
assert(calls > 0, `TTL 过期后重新拉取（${calls} 个请求）`);

// 5) 容量淘汰：超过 200 只时保留最新的（淘汰只在写入时触发）
const raw2 = JSON.parse(store.get('vc.finance.v3'));
for (let i = 0; i < 205; i++) raw2[`90000${i}`] = { t: Date.now() - (i + 1) * 1000, d: raw2['600827'].d };
delete raw2['600519']; // 腾出一只未缓存的股票，强制走网络触发写入
store.set('vc.finance.v3', JSON.stringify(raw2));
calls = 0;
await fetchFinance({ code: '600519', name: '贵州茅台', exchange: 'SH' });
const kept = Object.keys(JSON.parse(store.get('vc.finance.v3')));
assert(kept.length <= 200, `容量淘汰生效（保留 ${kept.length} 条 ≤ 200）`);
assert(kept.includes('600519'), '本次写入的股票被保留');
assert(!kept.includes(`90000${204}`), '最旧的条目被淘汰');

console.log(`\n首次请求数 = ${first}（其中 3 个是冗余的公司类型探测，仅每只股票一次）`);
