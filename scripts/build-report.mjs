import fs from 'node:fs';
import { escapeHtml, readJson, writeText } from './lib.mjs';

const config = readJson('avance1/punto2_modelos/experiment.json');
const models = readJson('avance1/punto2_modelos/models.json');
const manifest = readJson('data/processed/manifest.json');
const questions = readJson('data/processed/questions.json');
const environment = readJson('avance1/punto2_modelos/environment.json');
const analysis = readJson('avance1/punto4_analisis/analysis.json');
const summary = analysis.summary;
const decision = analysis.decision;
const selected = summary.find((row) => row.model === analysis.selected_model);

const questionsEs = fs.existsSync('data/processed/questions_es.json')
  ? JSON.parse(fs.readFileSync('data/processed/questions_es.json', 'utf8'))
  : {};
const qEs = (id, fallback) => escapeHtml(questionsEs[id] ?? fallback);

const pct = (value) => `${(value * 100).toFixed(1)}%`;
const num = (value, digits = 2) => Number(value).toFixed(digits);
const table = (headers, rows) => `<table><thead><tr>${headers.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody></table>`;

// Referencias en formato IEEE (numeradas en orden de cita).
const REFS = [
  'P. Rajpurkar, R. Jia, and P. Liang, "Know what you don\'t know: Unanswerable questions for SQuAD," in <em>Proc. 56th Annual Meeting of the Association for Computational Linguistics (ACL)</em>, Melbourne, Australia, 2018, pp. 784–789, doi: 10.18653/v1/P18-2124.',
  'P. Rajpurkar, J. Zhang, K. Lopyrev, and P. Liang, "SQuAD: 100,000+ questions for machine comprehension of text," in <em>Proc. Conference on Empirical Methods in Natural Language Processing (EMNLP)</em>, Austin, TX, USA, 2016, pp. 2383–2392, doi: 10.18653/v1/D16-1264.',
  'Ollama, "qwen2.5," <em>Ollama Library</em>. [Online]. Available: https://ollama.com/library/qwen2.5. [Accessed: Dec. 9, 2026].',
  'Ollama, "llama3.2," <em>Ollama Library</em>. [Online]. Available: https://ollama.com/library/llama3.2. [Accessed: Dec. 9, 2026].',
  'Ollama, "gemma3," <em>Ollama Library</em>. [Online]. Available: https://ollama.com/library/gemma3. [Accessed: Dec. 9, 2026].',
  'Ollama, "Ollama API documentation," <em>Ollama Docs</em>. [Online]. Available: https://docs.ollama.com/api/introduction. [Accessed: Dec. 9, 2026].',
  'Creative Commons, "Attribution-ShareAlike 4.0 International (CC BY-SA 4.0)," <em>Creative Commons</em>. [Online]. Available: https://creativecommons.org/licenses/by-sa/4.0/. [Accessed: Dec. 9, 2026].',
  'Ollama, "Ollama library," <em>Ollama</em>. [Online]. Available: https://ollama.com/library. [Accessed: Dec. 9, 2026].'
];
const ref = (n) => `<span class="cite">[${n}]</span>`;
const refsHtml = REFS.map((item, i) => `<li>[${i + 1}] ${item}</li>`).join('');

const modelRef = { 'qwen2.5:1.5b': 3, 'llama3.2:3b': 4, 'gemma3:4b-it-q4_K_M': 5 };
const modelTable = table(
  ['Modelo', 'Organización', 'Parámetros', 'Cuantización', 'Licencia', 'Etiqueta', 'Ref.'],
  models.map((m) => [escapeHtml(m.family), escapeHtml(m.developer), `${m.parameters_billion}B`, m.quantization, escapeHtml(m.license), `<code>${m.tag}</code>`, `[${modelRef[m.tag] ?? 8}]`])
);

const resultsTable = table(
  ['Modelo', 'EM', 'F1', 'Soporte', 'Abst. sem.', 'Abst. exacta', 'Latencia', 'tok/s', 'GPU máx.'],
  summary.map((r) => [
    `<code>${r.model}</code>`, pct(r.exact_match_answerable), pct(r.answer_f1), pct(r.document_support),
    pct(r.abstention_accuracy), pct(r.strict_abstention_accuracy), `${num(r.median_inference_ms, 0)} ms`, num(r.median_tokens_per_second, 1), `${r.peak_gpu_memory_mib} MiB`
  ])
);

const decisionTable = table(
  ['Puesto', 'Modelo', 'Calidad', 'Soporte', 'Abstención', 'Latencia', 'GPU', 'Licencia', 'Total'],
  decision.map((r) => [r.rank, `<code>${r.model}</code>`, num(r.score_answer_f1), num(r.score_document_support), num(r.score_abstention_accuracy), num(r.score_latency), num(r.score_gpu_memory), num(r.score_license), `<strong>${num(r.weighted_score, 3)}</strong>`])
);


const casesHtml = analysis.representative_cases.map((item) => `<section class="avoid"><h3>Caso ${item.case_number}: ${item.question_id}</h3><p><strong>Pregunta:</strong> ${qEs(item.question_id, item.question)}<br><strong>Respondible:</strong> ${item.answerable ? 'sí' : 'no'}<br><strong>Referencia:</strong> ${escapeHtml(item.reference_answers.join(' | ') || config.prompt.abstention_marker)}</p>${table(['Modelo','Respuesta','F1','Soporte'], item.model_responses.map((r) => [`<code>${r.model}</code>`,escapeHtml(r.response),num(r.mean_f1,3),num(r.mean_support,3)]))}</section>`).join('');

const questionRows = questions.map((q) => [q.question_id, q.split === 'development' ? 'Desarrollo' : 'Prueba', q.document_id, q.answerable ? 'Sí' : 'No', qEs(q.question_id, q.question), escapeHtml(q.reference_answers.join(' | ') || config.prompt.abstention_marker)]);

const methodology = `Se ejecutaron ${analysis.successful_runs} respuestas: 3 modelos × 20 preguntas de desarrollo × 2 repeticiones. Se mantuvieron constantes el prompt, el contexto pertinente, temperature=${config.generation.temperature}, top_p=${config.generation.top_p}, top_k=${config.generation.top_k}, num_ctx=${config.generation.num_ctx}, num_predict=${config.generation.num_predict} y seed=${config.generation.seed}. El modo de razonamiento se desactivó o se declaró no aplicable. La carga y la inferencia se registraron por separado con los campos de duración de Ollama.`;

const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Avance 1 - Evaluación de LLMs con Ollama</title><style>
@page{size:letter;margin:18mm 17mm 18mm 17mm;@bottom-center{content:"Página " counter(page) " de " counter(pages);font:9pt Arial;color:#64748b}}
*{box-sizing:border-box}body{margin:0;font-family:Arial,Helvetica,sans-serif;color:#162033;font-size:10.5pt;line-height:1.45}h1,h2,h3{color:#0f3b4c;line-height:1.15}h1{font-size:26pt;margin:0 0 8px}h2{font-size:17pt;margin:25px 0 10px;border-bottom:2px solid #d9a21b;padding-bottom:5px}h3{font-size:12.5pt;margin:18px 0 6px}.cover{height:235mm;display:flex;flex-direction:column;justify-content:center;page-break-after:always}.kicker{color:#b77900;font-weight:700;letter-spacing:.12em;text-transform:uppercase}.subtitle{font-size:16pt;color:#315466;max-width:620px}.meta{margin-top:40px;border-left:5px solid #d9a21b;padding:8px 0 8px 18px}.callout{background:#edf7f5;border-left:5px solid #0f766e;padding:12px 14px;margin:14px 0}.warning{background:#fff8e6;border-left-color:#d9a21b}table{width:100%;border-collapse:collapse;margin:10px 0 16px;font-size:8.7pt}tr{break-inside:avoid;page-break-inside:avoid}th{background:#0f3b4c;color:white;text-align:left}th,td{padding:6px 7px;border:1px solid #d6dee7;vertical-align:top}tr:nth-child(even) td{background:#f7fafc}code{font-family:Consolas,monospace;font-size:.92em}ul,ol{padding-left:20px}li{margin:3px 0}.chart{width:100%;max-height:380px;object-fit:contain;margin:10px 0}.small{font-size:8.8pt;color:#526174}.page-break{page-break-before:always}.avoid{break-inside:avoid}.question-table{font-size:7.7pt}.question-table thead{display:table-row-group}.question-table td:nth-child(5){width:34%}.question-table td:nth-child(6){width:25%}.sources li{word-break:break-all}.refs{list-style:none;padding-left:0}.refs li{margin:0 0 6px 8mm;text-indent:-8mm;text-align:justify}.cite{white-space:nowrap}.signature{margin-top:28px;border-top:1px solid #94a3b8;padding-top:8px}.badge{display:inline-block;padding:3px 8px;border-radius:12px;background:#d9a21b;color:#17212b;font-weight:700}
</style></head><body>
<section class="cover"><div class="kicker">Universidad de Los Lagos</div><h1>Avance 1<br>Evaluación experimental de LLMs en Ollama</h1><p class="subtitle">Comparación reproducible de tres modelos locales sobre un corpus personalizado derivado de SQuAD 2.0</p><div class="meta"><p><strong>Asignatura:</strong> Electivo Profesional: Deep Learning</p><p><strong>Docente:</strong> Joel Torres Carrasco</p><p><strong>Integrantes:</strong> [COMPLETAR NOMBRES]</p><p><strong>Fecha:</strong> 9 de diciembre de 2026</p></div></section>

<h2>Resumen ejecutivo</h2><p>Se construyó un corpus trazable de 40 contextos distintos y 40 preguntas, separado en 20 preguntas de desarrollo y 20 reservadas. Cada partición contiene 16 preguntas respondibles y 4 no respondibles. Se compararon Qwen 2.5 1.5B, Llama 3.2 3B y Gemma 3 4B, todos cuantizados en Q4_K_M y ejecutados localmente mediante Ollama ${ref(8)}.</p><div class="callout"><strong>Resultado principal.</strong> La matriz ponderada selecciona <code>${analysis.selected_model}</code> con ${num(decision[0].weighted_score, 3)} puntos normalizados. Obtuvo F1=${pct(selected.answer_f1)}, soporte documental=${pct(selected.document_support)}, exactitud de abstención=${pct(selected.abstention_accuracy)} y latencia mediana de inferencia=${num(selected.median_inference_ms, 0)} ms.</div><p>La recomendación es usar este modelo como generador en la siguiente etapa RAG solo si la recuperación incorpora un umbral de evidencia y una regla externa de abstención. Su 0% de abstención es una limitación crítica; Llama 3.2 es la alternativa si se prioriza esa conducta. La decisión debe validarse con las 20 preguntas reservadas después de fijar la configuración de recuperación.</p>

<h2>1. Problema, usuarios y objetivo</h2><p>El problema es seleccionar un LLM local capaz de responder preguntas con respaldo en un corpus documental y abstenerse cuando la evidencia no existe. Los usuarios objetivo son estudiantes, docentes y desarrolladores que necesitan un asistente de consulta verificable, reproducible y ejecutable sin enviar documentos a servicios externos.</p><p>El objetivo experimental es comparar calidad, respaldo documental, abstención, latencia, recursos y licencia bajo condiciones controladas, para elegir un modelo que se integrará posteriormente en un sistema RAG.</p>

<h2>2. Corpus de evaluación</h2><p>Se utilizó SQuAD 2.0 ${ref(1)}, ${ref(2)}, conjunto público en inglés distribuido bajo licencia CC BY-SA 4.0 ${ref(7)}. La fuente se obtuvo el ${config.dataset.source_access_date} desde <span class="small">${config.dataset.source_url}</span>; el archivo original quedó verificado con SHA-256 <code>${config.dataset.source_sha256}</code>.</p><p>El procedimiento selecciona de forma determinista, con semilla ${config.dataset.selection_seed}, 40 preguntas asociadas a 40 contextos distintos. Se eliminan duplicados por hash SHA-256 y se mantienen separados documentos, preguntas y respuestas. Las preguntas y respuestas de referencia nunca se incorporan al contenido que formaría el índice RAG.</p>${table(['Partición','Documentos','Respondibles','No respondibles','Total'],[["Desarrollo",20,16,4,20],["Prueba reservada",20,16,4,20]])}<div class="callout warning"><strong>Decisión ante una ambigüedad de la pauta.</strong> Una página indica una partición 10/10, pero las secciones de experimento y entrega final exigen 20 preguntas de desarrollo y 20 reservadas. Se adoptó la interpretación más exigente: 40 preguntas en total, 20 por partición.</div>

<h2>3. Modelos y configuración</h2>${modelTable}<p>Los tres modelos ${ref(3)}–${ref(5)} pertenecen a familias y organizaciones distintas, cubren tres tamaños (1.54B, 3.21B y 3.88B) y usan la misma clase de cuantización. Las etiquetas son inmutables dentro del experimento y los identificadores del registro se conservan en <code>avance1/punto2_modelos/models.json</code>.</p>${table(['Parámetro','Valor'],[['temperature',config.generation.temperature],['top_p',config.generation.top_p],['top_k',config.generation.top_k],['num_ctx',config.generation.num_ctx],['num_predict',config.generation.num_predict],['semilla',config.generation.seed],['modo de razonamiento','desactivado/no aplicable'],['repeticiones',config.generation.repetitions]])}

<h2>4. Protocolo experimental</h2><p>${methodology}</p><p>Para cada pregunta se entrega exclusivamente su contexto pertinente. La instrucción exige una respuesta breve y documentada o la cadena exacta <code>${config.prompt.abstention_marker}</code>. El archivo NDJSON conserva prompt, contexto, respuesta, configuración, tiempos, conteos de tokens, errores y muestreos de GPU.</p><h3>Métricas</h3><ul><li><strong>Exact Match y F1 por tokens:</strong> comparación normalizada con todas las respuestas de referencia.</li><li><strong>Soporte documental:</strong> proporción de tokens informativos de la respuesta presentes en el contexto; es una aproximación léxica y se calcula sobre preguntas respondibles.</li><li><strong>Abstención:</strong> se informa tanto el cumplimiento exacto del marcador como la abstención semántica (por ejemplo, “no se menciona”). La matriz usa la segunda porque la pauta exige abstenerse, no una cadena literal.</li><li><strong>Latencia:</strong> duración de carga, evaluación del prompt, generación y tiempo de pared. La matriz usa evaluación del prompt + generación con el modelo cargado.</li><li><strong>Recursos:</strong> memoria, utilización, potencia y temperatura de GPU muestreadas con <code>nvidia-smi</code>.</li></ul>

<h2>5. Entorno de ejecución</h2>${table(['Componente','Detalle'],[['Sistema operativo',escapeHtml(environment.operating_system)],['CPU',escapeHtml(environment.cpu)],['Núcleos lógicos',environment.cpu_logical_cores],['Memoria total',`${environment.total_memory_gib} GiB`],['GPU','NVIDIA GeForce RTX 4060, 8188 MiB'],['Ollama',`${escapeHtml(environment.ollama_version.stdout || environment.ollama_api.body?.version || 'registrado en avance1/punto2_modelos/environment.json')} ${ref(8)}`]])}

<h2>6. Resultados</h2>${resultsTable}<img class="chart" src="../avance1/punto4_analisis/charts/quality.svg" alt="Gráfico de calidad"><img class="chart" src="../avance1/punto4_analisis/charts/efficiency.svg" alt="Gráfico de eficiencia"><p>Las métricas se calcularon solo con las 20 preguntas de desarrollo. Las 20 preguntas de prueba permanecen reservadas para la comparación final entre el mismo LLM sin documentos y el sistema RAG.</p>

<h2>7. Matriz de decisión</h2><p>Se ponderaron F1 (35%), soporte documental (20%), abstención (15%), latencia de inferencia (15%), memoria GPU (10%) y licencia (5%). Los criterios cuantitativos se normalizaron por min-max; latencia y memoria se trataron como costos. La licencia recibió una valoración explícita: Apache-2.0=1.0, Llama Community=0.7 y Gemma Terms=0.6.</p>${decisionTable}<p><strong>Selección:</strong> <code>${analysis.selected_model}</code>. Gana principalmente por calidad y soporte documental. El compromiso es importante: no se abstuvo en ningún caso no respondible y usó casi toda la VRAM disponible. Por ello, el futuro RAG debe aplicar un umbral de recuperación y una abstención externa; si el equipo prioriza abstención sin esa salvaguarda, Llama 3.2 es la opción más prudente. El resultado depende de las ponderaciones y no implica superioridad universal.</p>

<h2>8. Limitaciones y amenazas a la validez</h2><ul>${analysis.limitations.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul><p>Además, SQuAD es un benchmark público y algún modelo podría haber visto ejemplos durante su preentrenamiento. Por esa razón, esta comparación evalúa principalmente comportamiento bajo el protocolo definido y no debe interpretarse como una medición pura de generalización.</p>

<h2>9. Reproducibilidad y artefactos</h2><ol><li>Verificar Ollama y los modelos con <code>npm run check</code>.</li><li>Regenerar el corpus con <code>npm run prepare</code>.</li><li>Ejecutar las 120 respuestas con <code>npm run experiment</code>.</li><li>Recalcular métricas y gráficos con <code>npm run analyze</code>.</li><li>Regenerar este informe con <code>npm run report</code>.</li></ol><p>Los archivos principales son <code>data/processed/manifest.json</code>, <code>data/processed/questions.csv</code>, <code>avance1/punto3_experimento/raw.ndjson</code>, <code>avance1/punto4_analisis/metrics.csv</code>, <code>avance1/punto4_analisis/summary.csv</code>, <code>avance1/punto5_seleccion/decision_matrix.csv</code> y <code>avance1/punto4_analisis/cases.md</code>. La interfaz de Ollama utilizada corresponde a su documentación oficial ${ref(6)}.</p>

<h2>10. Casos representativos</h2><p>Se seleccionaron automáticamente los cinco casos con mayor diferencia media de F1 entre modelos, a partir de las preguntas de SQuAD 2.0 ${ref(1)}. Las dos repeticiones completas permanecen en <code>avance1/punto4_analisis/cases.md</code>.</p>${casesHtml}

<div class="page-break"></div><h2>Referencias</h2><ol class="refs">${refsHtml}</ol>

<div class="page-break"></div><h2>Anexo A. Preguntas y respuestas de referencia</h2><table class="question-table"><thead><tr><th>ID</th><th>Partición</th><th>Doc.</th><th>Resp.</th><th>Pregunta</th><th>Referencia</th></tr></thead><tbody>${questionRows.map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody></table><p class="small">Las preguntas se muestran traducidas al español para facilitar la lectura; la ejecución experimental utilizó el texto original en inglés de SQuAD 2.0 ${ref(1)}, conservado en <code>data/processed/questions.json</code>. Las respuestas de referencia se mantienen en su idioma original. En los casos no respondibles, la referencia operacional es el marcador de abstención; la justificación de ausencia se conserva en <code>data/processed/questions.json</code>.</p>
</body></html>`;

const cover = `<section class="cover"><h1>Avance 1<br>Evaluación experimental de LLMs en Ollama</h1>
<p class="subtitle">Comparación reproducible de tres modelos locales sobre un corpus personalizado derivado de SQuAD 2.0</p>
<p class="institution">Departamento de Ciencias de la Ingeniería<br>Ingeniería Civil en Informática<br>Electivo Profesional: Deep Learning</p>
<p class="authors">Ricardo Angulo<br>Gerardo Cerón<br>Tomás Teihuel<br>Docente: Joel Torres Carrasco</p>
<p class="date">9 de diciembre de 2026</p></section>`;
const titles = [...html.matchAll(/<h2>(.*?)<\/h2>/g)].map(match => match[1]);
const contents = '<nav class="toc"><h2>Índice general</h2>' + titles.map((title,index) =>
  `<a href="#sec-${index}">${title}<i></i><span data-folio="${index}"></span></a>`).join('') + '</nav>';
let heading = 0;
const formatted = html.replaceAll('<h2>', () => `<h2 id="sec-${heading++}">`)
  .replace('</head>', '<link rel="stylesheet" href="ulagos/informe.css"></head>')
  .replace(/<section class="cover">[\s\S]*?<\/section>/, cover + contents);
writeText('report/informe_avance_1.html', formatted);
writeText('report/informe_avance_1.md', `# Avance 1: Evaluación experimental de LLMs en Ollama

> Versión legible en HTML y PDF generada desde los resultados medidos.

## Resultado principal

Modelo seleccionado: **${analysis.selected_model}**, puntaje ponderado ${num(decision[0].weighted_score, 3)}.

${resultsTable.replaceAll(/<[^>]+>/g, ' ').replaceAll(/\s+/g, ' ').trim()}

Consulte \`informe_avance_1.html\` o el PDF final para el informe completo, con las referencias en formato IEEE.
`);
console.log(`Informe generado para ${analysis.selected_model}.`);
