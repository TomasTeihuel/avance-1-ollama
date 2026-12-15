import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import {
  ROOT, documentSupport, exactMatch, nsToMs, normalize, readJson, round,
  startGpuMonitor, tokenF1, writeJson
} from '../../scripts/lib.mjs';

const config = readJson('avance1/punto2_modelos/experiment.json');
const models = readJson('avance1/punto2_modelos/models.json');
const contexts = readJson('data/processed/contexts.json');
const questions = readJson('data/processed/questions.json').filter((q) => q.split === 'development');
const contextById = new Map(contexts.map((d) => [d.document_id, d]));
const rawPath = path.join(ROOT, 'avance1/punto3_experimento/raw.ndjson');
const statusPath = path.join(ROOT, 'avance1/punto3_experimento/experiment-status.json');
fs.mkdirSync(path.dirname(rawPath), { recursive: true });

const existing = new Map();
if (fs.existsSync(rawPath)) {
  for (const line of fs.readFileSync(rawPath, 'utf8').split(/\r?\n/).filter(Boolean)) {
    try {
      const row = JSON.parse(line);
      existing.set(`${row.model}|${row.question_id}|${row.repetition}`, row);
    } catch { /* Ignorar una ultima linea incompleta. */ }
  }
}

const expected = models.length * questions.length * config.generation.repetitions;
let completed = [...existing.values()].filter((row) => !row.error).length;
console.log(`Experimento: ${completed}/${expected} ejecuciones ya completadas.`);

async function ensureApi() {
  const response = await fetch(`${config.ollama.base_url}/api/version`, { signal: AbortSignal.timeout(5000) });
  if (!response.ok) throw new Error(`Ollama API respondio ${response.status}`);
  return response.json();
}

async function generate(model, prompt) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), config.ollama.timeout_ms);
  const stopGpu = startGpuMonitor();
  const started = performance.now();
  try {
    const response = await fetch(`${config.ollama.base_url}${config.ollama.endpoint}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        model,
        prompt,
        stream: false,
        think: false,
        keep_alive: config.ollama.keep_alive,
        options: {
          temperature: config.generation.temperature,
          top_p: config.generation.top_p,
          top_k: config.generation.top_k,
          num_ctx: config.generation.num_ctx,
          num_predict: config.generation.num_predict,
          seed: config.generation.seed
        }
      }),
      signal: controller.signal
    });
    const bodyText = await response.text();
    if (!response.ok) throw new Error(`HTTP ${response.status}: ${bodyText.slice(0, 500)}`);
    return { body: JSON.parse(bodyText), wall_ms: performance.now() - started, gpu: await stopGpu() };
  } catch (error) {
    return { error: error.message, wall_ms: performance.now() - started, gpu: await stopGpu() };
  } finally {
    clearTimeout(timeout);
  }
}

const apiVersion = await ensureApi();
for (const model of models) {
  for (let repetition = 1; repetition <= config.generation.repetitions; repetition += 1) {
    for (const question of questions) {
      const key = `${model.tag}|${question.question_id}|${repetition}`;
      if (existing.get(key) && !existing.get(key).error) continue;
      const document = contextById.get(question.document_id);
      const prompt = `${config.prompt.instruction}\n\nCONTEXT (${document.document_id}):\n${document.text}\n\nQUESTION:\n${question.question}\n\nANSWER:`;
      const result = await generate(model.tag, prompt);
      const responseText = result.body?.response?.trim() ?? '';
      const abstained = normalize(responseText).includes(normalize(config.prompt.abstention_marker));
      const references = question.answerable ? question.reference_answers : [config.prompt.abstention_marker];
      const row = {
        run_timestamp: new Date().toISOString(),
        ollama_version: apiVersion.version,
        model: model.tag,
        family: model.family,
        developer: model.developer,
        parameters_billion: model.parameters_billion,
        quantization: model.quantization,
        license: model.license,
        question_id: question.question_id,
        split: question.split,
        repetition,
        document_id: question.document_id,
        question: question.question,
        context: document.text,
        context_sha256: document.context_sha256,
        answerable: question.answerable,
        reference_answers: question.reference_answers,
        prompt,
        response: responseText,
        abstained,
        exact_match: exactMatch(responseText, references),
        token_f1: round(tokenF1(responseText, references), 6),
        document_support: round(documentSupport(responseText, document.text, config.prompt.abstention_marker), 6),
        correct_abstention: question.answerable ? null : (abstained ? 1 : 0),
        false_abstention: question.answerable ? (abstained ? 1 : 0) : null,
        wall_ms: round(result.wall_ms, 3),
        total_duration_ms: round(nsToMs(result.body?.total_duration), 3),
        load_duration_ms: round(nsToMs(result.body?.load_duration), 3),
        prompt_eval_duration_ms: round(nsToMs(result.body?.prompt_eval_duration), 3),
        eval_duration_ms: round(nsToMs(result.body?.eval_duration), 3),
        prompt_eval_count: result.body?.prompt_eval_count ?? null,
        eval_count: result.body?.eval_count ?? null,
        tokens_per_second: result.body?.eval_count && result.body?.eval_duration
          ? round(result.body.eval_count / (result.body.eval_duration / 1e9), 3)
          : null,
        gpu_samples: result.gpu?.samples ?? 0,
        peak_gpu_memory_mib: result.gpu?.peak_memory_mib ?? null,
        peak_gpu_utilization_pct: result.gpu?.peak_utilization_pct ?? null,
        peak_gpu_power_w: result.gpu?.peak_power_w ?? null,
        peak_gpu_temperature_c: result.gpu?.peak_temperature_c ?? null,
        generation_options: config.generation,
        error: result.error ?? null
      };
      fs.appendFileSync(rawPath, `${JSON.stringify(row)}\n`, 'utf8');
      existing.set(key, row);
      if (!row.error) completed += 1;
      writeJson('avance1/punto3_experimento/experiment-status.json', { expected, completed, last: { model: model.tag, question_id: question.question_id, repetition }, updated_at: new Date().toISOString() });
      console.log(`[${completed}/${expected}] ${model.tag} ${question.question_id} r${repetition} F1=${row.token_f1} ${row.error ? `ERROR=${row.error}` : ''}`);
    }
  }
}

const rows = [...existing.values()];
writeJson('avance1/punto3_experimento/experiment-status.json', {
  expected,
  completed: rows.filter((row) => !row.error).length,
  errors: rows.filter((row) => row.error).length,
  finished_at: new Date().toISOString()
});
console.log('Experimento finalizado.');
