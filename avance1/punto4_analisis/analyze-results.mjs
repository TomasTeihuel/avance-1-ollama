import fs from 'node:fs';
import path from 'node:path';
import {
  ROOT, mean, median, normalize, readJson, round, writeCsv, writeJson, writeText
} from '../../scripts/lib.mjs';

const config = readJson('avance1/punto2_modelos/experiment.json');
const models = readJson('avance1/punto2_modelos/models.json');
const rawPath = path.join(ROOT, 'avance1/punto3_experimento/raw.ndjson');
if (!fs.existsSync(rawPath)) throw new Error('No existe avance1/punto3_experimento/raw.ndjson. Ejecute npm run experiment.');

const allRows = fs.readFileSync(rawPath, 'utf8').split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line));
const expected = models.length * 20 * config.generation.repetitions;
const semanticAbstention = (text) => {
  const value = normalize(text);
  const patterns = [
    normalize(config.prompt.abstention_marker),
    'no mention', 'not mentioned', 'does not mention', 'doesnt mention',
    'context does not', 'context doesnt', 'cannot be determined', 'cannot answer',
    'not enough information', 'insufficient evidence', 'no evidence', 'not provided'
  ];
  return patterns.some((pattern) => value.includes(pattern));
};

const rows = allRows.filter((row) => !row.error).map((row) => ({
  ...row,
  strict_abstention: Boolean(row.abstained),
  semantic_abstention: semanticAbstention(row.response),
  semantic_correct_abstention: row.answerable ? null : (semanticAbstention(row.response) ? 1 : 0)
}));
if (rows.length !== expected) throw new Error(`Resultados incompletos: ${rows.length}/${expected}.`);

const byModel = new Map(models.map((model) => [model.tag, rows.filter((row) => row.model === model.tag)]));
const summary = models.map((model) => {
  const values = byModel.get(model.tag);
  const answerable = values.filter((row) => row.answerable);
  const unanswerable = values.filter((row) => !row.answerable);
  const groupedByQuestion = Map.groupBy(values, (row) => row.question_id);
  const repeatAgreement = mean([...groupedByQuestion.values()].map((group) => new Set(group.map((r) => normalize(r.response))).size === 1 ? 1 : 0));
  return {
    model: model.tag,
    family: model.family,
    developer: model.developer,
    parameters_billion: model.parameters_billion,
    quantization: model.quantization,
    license: model.license,
    runs: values.length,
    exact_match_answerable: round(mean(answerable.map((r) => r.exact_match)), 4),
    answer_f1: round(mean(answerable.map((r) => r.token_f1)), 4),
    document_support: round(mean(answerable.map((r) => r.document_support)), 4),
    abstention_accuracy: round(mean(unanswerable.map((r) => r.semantic_correct_abstention)), 4),
    strict_abstention_accuracy: round(mean(unanswerable.map((r) => r.correct_abstention)), 4),
    false_abstention_rate: round(mean(answerable.map((r) => r.false_abstention)), 4),
    repeat_agreement: round(repeatAgreement, 4),
    median_wall_ms: round(median(values.map((r) => r.wall_ms)), 2),
    median_inference_ms: round(median(values.map((r) => Number(r.prompt_eval_duration_ms) + Number(r.eval_duration_ms))), 2),
    median_load_ms: round(median(values.map((r) => r.load_duration_ms)), 2),
    cold_load_ms: round(Math.max(...values.map((r) => Number(r.load_duration_ms ?? 0))), 2),
    median_tokens_per_second: round(median(values.map((r) => r.tokens_per_second)), 2),
    peak_gpu_memory_mib: Math.max(...values.map((r) => Number(r.peak_gpu_memory_mib ?? 0))),
    peak_gpu_power_w: round(Math.max(...values.map((r) => Number(r.peak_gpu_power_w ?? 0))), 1),
    errors: allRows.filter((r) => r.model === model.tag && r.error).length,
    license_score: model.license_score
  };
});

function benefit(value, values) {
  const min = Math.min(...values);
  const max = Math.max(...values);
  return max === min ? 1 : (value - min) / (max - min);
}

function cost(value, values) {
  return 1 - benefit(value, values);
}

const weights = config.decision_weights;
const decision = summary.map((row) => {
  const scores = {
    answer_f1: benefit(row.answer_f1, summary.map((r) => r.answer_f1)),
    document_support: benefit(row.document_support, summary.map((r) => r.document_support)),
    abstention_accuracy: benefit(row.abstention_accuracy, summary.map((r) => r.abstention_accuracy)),
    latency: cost(row.median_inference_ms, summary.map((r) => r.median_inference_ms)),
    gpu_memory: cost(row.peak_gpu_memory_mib, summary.map((r) => r.peak_gpu_memory_mib)),
    license: row.license_score
  };
  const weighted = Object.entries(weights).reduce((total, [key, weight]) => total + scores[key] * weight, 0);
  return {
    model: row.model,
    ...Object.fromEntries(Object.entries(scores).map(([key, value]) => [`score_${key}`, round(value, 4)])),
    weighted_score: round(weighted, 4)
  };
}).sort((a, b) => b.weighted_score - a.weighted_score).map((row, index) => ({ rank: index + 1, ...row }));

const perQuestion = [];
for (const questionId of [...new Set(rows.map((row) => row.question_id))]) {
  const questionRows = rows.filter((row) => row.question_id === questionId);
  const modelScores = models.map((m) => ({
    model: m.tag,
    f1: mean(questionRows.filter((r) => r.model === m.tag).map((r) => r.token_f1)),
    support: mean(questionRows.filter((r) => r.model === m.tag).map((r) => r.document_support))
  }));
  const f1Values = modelScores.map((x) => x.f1);
  perQuestion.push({
    question_id: questionId,
    question: questionRows[0].question,
    document_id: questionRows[0].document_id,
    answerable: questionRows[0].answerable,
    reference_answers: questionRows[0].reference_answers,
    spread: Math.max(...f1Values) - Math.min(...f1Values),
    model_scores: modelScores,
    rows: questionRows
  });
}

const representative = perQuestion
  .sort((a, b) => b.spread - a.spread || Number(a.answerable) - Number(b.answerable))
  .slice(0, 5);

const representativeCases = representative.map((item, index) => ({
  case_number: index + 1,
  question_id: item.question_id,
  question: item.question,
  document_id: item.document_id,
  answerable: item.answerable,
  reference_answers: item.reference_answers,
  spread: round(item.spread, 4),
  model_responses: models.map((model) => {
    const modelRows = item.rows.filter((row) => row.model === model.tag);
    return {
      model: model.tag,
      response: modelRows[0].response,
      mean_f1: round(mean(modelRows.map((row) => row.token_f1)), 4),
      mean_support: round(mean(modelRows.map((row) => row.document_support)), 4),
      repetitions_identical: new Set(modelRows.map((row) => normalize(row.response))).size === 1
    };
  })
}));

let casesMd = '# Casos representativos\n\nSe seleccionan los cinco casos con mayor diferencia media de F1 entre modelos.\n\n';
for (const [index, item] of representative.entries()) {
  casesMd += `## Caso ${index + 1}: ${item.question_id}\n\n`;
  casesMd += `- Pregunta: ${item.question}\n- Respondible: ${item.answerable ? 'si' : 'no'}\n- Documento: ${item.document_id}\n- Referencia: ${item.reference_answers.length ? item.reference_answers.join(' | ') : config.prompt.abstention_marker}\n\n`;
  for (const model of models) {
    const modelRows = item.rows.filter((row) => row.model === model.tag);
    casesMd += `### ${model.tag}\n\n`;
    for (const row of modelRows) casesMd += `- Repeticion ${row.repetition}: ${row.response.replaceAll('\n', ' ')} (F1=${row.token_f1}, soporte=${row.document_support})\n`;
    casesMd += '\n';
  }
}

function barChart(title, metrics, filename) {
  const width = 900;
  const left = 210;
  const top = 70;
  const rowHeight = 34;
  const gap = 18;
  const groupHeight = models.length * rowHeight + gap;
  const height = top + metrics.length * groupHeight + 60;
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><style>text{font-family:Arial,sans-serif;fill:#152238}.title{font-size:24px;font-weight:700}.label{font-size:14px}.value{font-size:13px;font-weight:700}.grid{stroke:#dbe4ee;stroke-width:1}</style><rect width="100%" height="100%" fill="#fff"/><text x="24" y="36" class="title">${title}</text>`;
  const colors = ['#0f766e', '#2563eb', '#d97706'];
  metrics.forEach((metric, metricIndex) => {
    const y0 = top + metricIndex * groupHeight;
    svg += `<text x="24" y="${y0 + 20}" class="label" font-weight="700">${metric.label}</text>`;
    const maxValue = Math.max(...summary.map((row) => metric.value(row)), metric.minimumMax ?? 0.001);
    summary.forEach((row, modelIndex) => {
      const y = y0 + modelIndex * rowHeight;
      const value = metric.value(row);
      const barWidth = Math.max(1, (value / maxValue) * (width - left - 110));
      svg += `<text x="24" y="${y + 39}" class="label">${row.model}</text><rect x="${left}" y="${y + 24}" width="${barWidth}" height="18" rx="4" fill="${colors[modelIndex]}"/><text x="${left + barWidth + 8}" y="${y + 39}" class="value">${metric.format(value)}</text>`;
    });
  });
  svg += '</svg>';
  writeText(`avance1/punto4_analisis/charts/${filename}`, svg);
}

barChart('Calidad y conducta documental', [
  { label: 'F1 en preguntas respondibles', value: (r) => r.answer_f1, minimumMax: 1, format: (v) => v.toFixed(3) },
  { label: 'Soporte documental lexico', value: (r) => r.document_support, minimumMax: 1, format: (v) => v.toFixed(3) },
  { label: 'Exactitud de abstencion', value: (r) => r.abstention_accuracy, minimumMax: 1, format: (v) => v.toFixed(3) }
], 'quality.svg');

barChart('Eficiencia medida', [
  { label: 'Latencia mediana de inferencia', value: (r) => r.median_inference_ms, format: (v) => `${v.toFixed(0)} ms` },
  { label: 'Memoria GPU maxima observada', value: (r) => r.peak_gpu_memory_mib, format: (v) => `${v.toFixed(0)} MiB` },
  { label: 'Velocidad mediana', value: (r) => r.median_tokens_per_second, format: (v) => `${v.toFixed(1)} tok/s` }
], 'efficiency.svg');

writeCsv('avance1/punto4_analisis/metrics.csv', rows);
writeCsv('avance1/punto4_analisis/summary.csv', summary);
writeCsv('avance1/punto5_seleccion/decision_matrix.csv', decision);
writeText('avance1/punto4_analisis/cases.md', casesMd);
writeJson('avance1/punto4_analisis/analysis.json', {
  analyzed_at: new Date().toISOString(),
  expected_runs: expected,
  successful_runs: rows.length,
  failed_runs: allRows.filter((row) => row.error).length,
  summary,
  decision_weights: weights,
  decision,
  selected_model: decision[0].model,
  representative_cases: representativeCases,
  limitations: [
    'El subconjunto es pequeño y proviene de un benchmark público que podría haber estado presente en datos de preentrenamiento.',
    'F1 y Exact Match penalizan paráfrasis correctas; el soporte documental léxico es una aproximación automática, no una evaluación humana.',
    'Las mediciones de GPU se obtienen por muestreo de nvidia-smi y pueden no capturar picos muy breves.',
    'La comparación se limita a una configuración cuantizada por modelo y a preguntas en inglés.',
    'La selección es válida para este hardware, corpus, prompt y ponderaciones; no generaliza automáticamente a otros escenarios.'
  ]
});

console.log(JSON.stringify({ summary, decision, selected_model: decision[0].model }, null, 2));
