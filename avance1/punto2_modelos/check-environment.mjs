import os from 'node:os';
import { execFileAsync, queryGpu, readJson, writeJson } from '../../scripts/lib.mjs';

const config = readJson('avance1/punto2_modelos/experiment.json');
const models = readJson('avance1/punto2_modelos/models.json');

async function command(file, args = []) {
  try {
    const { stdout, stderr } = await execFileAsync(file, args, { timeout: 30000, windowsHide: true });
    return { ok: true, stdout: stdout.trim(), stderr: stderr.trim() };
  } catch (error) {
    return { ok: false, message: error.message, stdout: error.stdout?.trim() ?? '', stderr: error.stderr?.trim() ?? '' };
  }
}

const ollamaPath = process.env.OLLAMA_EXE || 'C:\\Users\\stern\\AppData\\Local\\Programs\\Ollama\\ollama.exe';
const [version, list, gpu] = await Promise.all([
  command(ollamaPath, ['--version']),
  command(ollamaPath, ['list']),
  queryGpu()
]);

let api = null;
try {
  const response = await fetch(`${config.ollama.base_url}/api/version`, { signal: AbortSignal.timeout(5000) });
  api = { ok: response.ok, status: response.status, body: await response.json() };
} catch (error) {
  api = { ok: false, message: error.message };
}

const installedText = list.stdout ?? '';
const report = {
  checked_at: new Date().toISOString(),
  operating_system: `${os.type()} ${os.release()} ${os.arch()}`,
  hostname: os.hostname(),
  cpu: os.cpus()[0]?.model ?? 'No disponible',
  cpu_logical_cores: os.cpus().length,
  total_memory_gib: Math.round((os.totalmem() / 2 ** 30) * 10) / 10,
  free_memory_gib_at_check: Math.round((os.freemem() / 2 ** 30) * 10) / 10,
  gpu,
  ollama_executable: ollamaPath,
  ollama_version: version,
  ollama_api: api,
  installed_models: list,
  required_models: models.map((m) => ({ tag: m.tag, installed: installedText.includes(m.tag.split(':')[0]) && installedText.includes(m.tag.split(':')[1]) }))
};

writeJson('avance1/punto2_modelos/environment.json', report);
console.log(JSON.stringify(report, null, 2));
if (!version.ok || !api.ok || report.required_models.some((m) => !m.installed)) process.exitCode = 2;
