import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

export const ROOT = path.resolve(import.meta.dirname, '..');
export const execFileAsync = promisify(execFile);

export function readJson(relativePath) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, relativePath), 'utf8'));
}

export function writeJson(relativePath, value) {
  const target = path.join(ROOT, relativePath);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

export function writeText(relativePath, value) {
  const target = path.join(ROOT, relativePath);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, value, 'utf8');
}

export function sha256(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function normalize(text) {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\b(a|an|the)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export function tokens(text) {
  const normalized = normalize(text);
  return normalized ? normalized.split(' ') : [];
}

export function exactMatch(prediction, references) {
  return references.some((answer) => normalize(prediction) === normalize(answer)) ? 1 : 0;
}

function multiset(items) {
  const counts = new Map();
  for (const item of items) counts.set(item, (counts.get(item) ?? 0) + 1);
  return counts;
}

export function tokenF1(prediction, references) {
  const p = tokens(prediction);
  if (!p.length) return references.some((r) => !tokens(r).length) ? 1 : 0;
  let best = 0;
  for (const reference of references) {
    const r = tokens(reference);
    if (!r.length) continue;
    const pc = multiset(p);
    const rc = multiset(r);
    let common = 0;
    for (const [token, count] of pc) common += Math.min(count, rc.get(token) ?? 0);
    if (!common) continue;
    const precision = common / p.length;
    const recall = common / r.length;
    best = Math.max(best, (2 * precision * recall) / (precision + recall));
  }
  return best;
}

const SUPPORT_STOPWORDS = new Set('a an the and or but if then is are was were be been being to of in on for with at by from as it its this that these those who whom whose what which when where why how do does did have has had can could would should may might will answer question context evidence according based'.split(' '));

export function documentSupport(prediction, context, abstentionMarker) {
  if (normalize(prediction).includes(normalize(abstentionMarker))) return 1;
  const p = tokens(prediction).filter((t) => t.length > 2 && !SUPPORT_STOPWORDS.has(t));
  if (!p.length) return 0;
  const c = new Set(tokens(context));
  return p.filter((t) => c.has(t)).length / p.length;
}

export function csvEscape(value) {
  if (value === null || value === undefined) return '';
  const s = String(value);
  return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

export function writeCsv(relativePath, rows, columns = null) {
  const cols = columns ?? [...new Set(rows.flatMap((row) => Object.keys(row)))];
  const content = [cols.join(','), ...rows.map((row) => cols.map((col) => csvEscape(row[col])).join(','))].join('\n') + '\n';
  writeText(relativePath, content);
}

export function mean(values) {
  const usable = values.filter(Number.isFinite);
  return usable.length ? usable.reduce((a, b) => a + b, 0) / usable.length : 0;
}

export function median(values) {
  const usable = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!usable.length) return 0;
  const m = Math.floor(usable.length / 2);
  return usable.length % 2 ? usable[m] : (usable[m - 1] + usable[m]) / 2;
}

export function round(value, digits = 4) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export async function queryGpu() {
  try {
    const { stdout } = await execFileAsync('nvidia-smi', [
      '--query-gpu=memory.used,utilization.gpu,power.draw,temperature.gpu',
      '--format=csv,noheader,nounits'
    ], { timeout: 5000, windowsHide: true });
    const [memory, utilization, power, temperature] = stdout.trim().split(',').map((x) => Number(x.trim()));
    return { memory_mib: memory, utilization_pct: utilization, power_w: power, temperature_c: temperature };
  } catch {
    return null;
  }
}

export function startGpuMonitor(intervalMs = 400) {
  const samples = [];
  let stopped = false;
  let pending = false;
  const sample = async () => {
    if (stopped || pending) return;
    pending = true;
    const value = await queryGpu();
    if (value) samples.push(value);
    pending = false;
  };
  sample();
  const timer = setInterval(sample, intervalMs);
  return async () => {
    stopped = true;
    clearInterval(timer);
    while (pending) await new Promise((resolve) => setTimeout(resolve, 20));
    return {
      samples: samples.length,
      peak_memory_mib: samples.length ? Math.max(...samples.map((x) => x.memory_mib)) : null,
      peak_utilization_pct: samples.length ? Math.max(...samples.map((x) => x.utilization_pct)) : null,
      peak_power_w: samples.length ? Math.max(...samples.map((x) => x.power_w)) : null,
      peak_temperature_c: samples.length ? Math.max(...samples.map((x) => x.temperature_c)) : null
    };
  };
}

export function nsToMs(value) {
  return Number(value ?? 0) / 1_000_000;
}

export function escapeHtml(text) {
  return String(text ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}
