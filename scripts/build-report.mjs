import fs from 'node:fs';
import { escapeHtml, readJson, writeText } from './lib.mjs';

const config = readJson('config/experiment.json');
const models = readJson('config/models.json');
const manifest = readJson('data/processed/manifest.json');
const questions = readJson('data/processed/questions.json');
const environment = readJson('results/environment.json');
const analysis = readJson('results/analysis.json');
const summary = analysis.summary;
const decision = analysis.decision;
const selected = summary.find((row) => row.model === analysis.selected_model);

const pct = (value) => `${(value * 100).toFixed(1)}%`;
const num = (value, digits = 2) => Number(value).toFixed(digits);
const table = (headers, rows) => `<table><thead><tr>${headers.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody></table>`;

const modelTable = table(
  ['Modelo', 'Organizacion', 'Parametros', 'Cuantizacion', 'Licencia', 'Etiqueta'],
  models.map((m) => [escapeHtml(m.family), escapeHtml(m.developer), `${m.parameters_billion}B`, m.quantization, escapeHtml(m.license), `<code>${m.tag}</code>`])
);

const resultsTable = table(
  ['Modelo', 'EM', 'F1', 'Soporte', 'Abst. sem.', 'Abst. exacta', 'Latencia', 'tok/s', 'GPU max.'],
  summary.map((r) => [
    `<code>${r.model}</code>`, pct(r.exact_match_answerable), pct(r.answer_f1), pct(r.document_support),
    pct(r.abstention_accuracy), pct(r.strict_abstention_accuracy), `${num(r.median_inference_ms, 0)} ms`, num(r.median_tokens_per_second, 1), `${r.peak_gpu_memory_mib} MiB`
  ])
);

const decisionTable = table(
  ['Puesto', 'Modelo', 'Calidad', 'Soporte', 'Abstencion', 'Latencia', 'GPU', 'Licencia', 'Total'],
  decision.map((r) => [r.rank, `<code>${r.model}</code>`, num(r.score_answer_f1), num(r.score_document_support), num(r.score_abstention_accuracy), num(r.score_latency), num(r.score_gpu_memory), num(r.score_license), `<strong>${num(r.weighted_score, 3)}</strong>`])
);

const questionRows = questions.map((q) => [q.question_id, q.split === 'development' ? 'Desarrollo' : 'Prueba', q.document_id, q.answerable ? 'Si' : 'No', escapeHtml(q.question), escapeHtml(q.reference_answers.join(' | ') || config.prompt.abstention_marker)]);

const casesHtml = analysis.representative_cases.map((item) => `<section class="avoid"><h3>Caso ${item.case_number}: ${item.question_id}</h3><p><strong>Pregunta:</strong> ${escapeHtml(item.question)}<br><strong>Respondible:</strong> ${item.answerable ? 'si' : 'no'}<br><strong>Referencia:</strong> ${escapeHtml(item.reference_answers.join(' | ') || config.prompt.abstention_marker)}</p>${table(['Modelo','Respuesta','F1','Soporte'], item.model_responses.map((r) => [`<code>${r.model}</code>`,escapeHtml(r.response),num(r.mean_f1,3),num(r.mean_support,3)]))}</section>`).join('');

const methodology = `Se ejecutaron ${analysis.successful_runs} respuestas: 3 modelos x 20 preguntas de desarrollo x 2 repeticiones. Se mantuvieron constantes el prompt, el contexto pertinente, temperature=${config.generation.temperature}, top_p=${config.generation.top_p}, top_k=${config.generation.top_k}, num_ctx=${config.generation.num_ctx}, num_predict=${config.generation.num_predict} y seed=${config.generation.seed}. El modo de razonamiento se desactivo o se declaro no aplicable. La carga y la inferencia se registraron por separado con los campos de duracion de Ollama.`;

const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Avance 1 - Evaluacion de LLMs con Ollama</title><style>
@page{size:letter;margin:18mm 17mm 18mm 17mm;@bottom-center{content:"Pagina " counter(page) " de " counter(pages);font:9pt Arial;color:#64748b}}
*{box-sizing:border-box}body{margin:0;font-family:Arial,Helvetica,sans-serif;color:#162033;font-size:10.5pt;line-height:1.45}h1,h2,h3{color:#0f3b4c;line-height:1.15}h1{font-size:26pt;margin:0 0 8px}h2{font-size:17pt;margin:25px 0 10px;border-bottom:2px solid #d9a21b;padding-bottom:5px}h3{font-size:12.5pt;margin:18px 0 6px}.cover{height:235mm;display:flex;flex-direction:column;justify-content:center;page-break-after:always}.kicker{color:#b77900;font-weight:700;letter-spacing:.12em;text-transform:uppercase}.subtitle{font-size:16pt;color:#315466;max-width:620px}.meta{margin-top:40px;border-left:5px solid #d9a21b;padding:8px 0 8px 18px}.callout{background:#edf7f5;border-left:5px solid #0f766e;padding:12px 14px;margin:14px 0}.warning{background:#fff8e6;border-left-color:#d9a21b}table{width:100%;border-collapse:collapse;margin:10px 0 16px;font-size:8.7pt}tr{break-inside:avoid;page-break-inside:avoid}th{background:#0f3b4c;color:white;text-align:left}th,td{padding:6px 7px;border:1px solid #d6dee7;vertical-align:top}tr:nth-child(even) td{background:#f7fafc}code{font-family:Consolas,monospace;font-size:.92em}ul,ol{padding-left:20px}li{margin:3px 0}.chart{width:100%;max-height:380px;object-fit:contain;margin:10px 0}.small{font-size:8.8pt;color:#526174}.page-break{page-break-before:always}.avoid{break-inside:avoid}.question-table{font-size:7.7pt}.question-table thead{display:table-row-group}.question-table td:nth-child(5){width:34%}.question-table td:nth-child(6){width:25%}.sources li{word-break:break-all}.signature{margin-top:28px;border-top:1px solid #94a3b8;padding-top:8px}.badge{display:inline-block;padding:3px 8px;border-radius:12px;background:#d9a21b;color:#17212b;font-weight:700}
</style></head><body>
<section class="cover"><div class="kicker">Universidad de Los Lagos</div><h1>Avance 1<br>Evaluacion experimental de LLMs en Ollama</h1><p class="subtitle">Comparacion reproducible de tres modelos locales sobre un corpus personalizado derivado de SQuAD 2.0</p><div class="meta"><p><strong>Asignatura:</strong> Electivo Profesional: Deep Learning</p><p><strong>Docente:</strong> Joel Torres Carrasco</p><p><strong>Integrantes:</strong> [COMPLETAR NOMBRES]</p><p><strong>Fecha:</strong> 9 de diciembre de 2026</p></div></section>

<h2>Resumen ejecutivo</h2><p>Se construyo un corpus trazable de 40 contextos distintos y 40 preguntas, separado en 20 preguntas de desarrollo y 20 reservadas. Cada particion contiene 16 preguntas respondibles y 4 no respondibles. Se compararon Qwen 2.5 1.5B, Llama 3.2 3B y Gemma 3 4B, todos cuantizados en Q4_K_M y ejecutados localmente mediante Ollama.</p><div class="callout"><strong>Resultado principal.</strong> La matriz ponderada selecciona <code>${analysis.selected_model}</code> con ${num(decision[0].weighted_score, 3)} puntos normalizados. Obtuvo F1=${pct(selected.answer_f1)}, soporte documental=${pct(selected.document_support)}, exactitud de abstencion=${pct(selected.abstention_accuracy)} y latencia mediana de inferencia=${num(selected.median_inference_ms, 0)} ms.</div><p>La recomendacion es usar este modelo como generador en la siguiente etapa RAG solo si la recuperacion incorpora un umbral de evidencia y una regla externa de abstencion. Su 0% de abstencion es una limitacion critica; Llama 3.2 es la alternativa si se prioriza esa conducta. La decision debe validarse con las 20 preguntas reservadas despues de fijar la configuracion de recuperacion.</p>

<h2>1. Problema, usuarios y objetivo</h2><p>El problema es seleccionar un LLM local capaz de responder preguntas con respaldo en un corpus documental y abstenerse cuando la evidencia no existe. Los usuarios objetivo son estudiantes, docentes y desarrolladores que necesitan un asistente de consulta verificable, reproducible y ejecutable sin enviar documentos a servicios externos.</p><p>El objetivo experimental es comparar calidad, respaldo documental, abstencion, latencia, recursos y licencia bajo condiciones controladas, para elegir un modelo que se integrara posteriormente en un sistema RAG.</p>

<h2>2. Corpus de evaluacion</h2><p>Se utilizo SQuAD 2.0, conjunto publico en ingles distribuido bajo CC BY-SA 4.0. La fuente se obtuvo el ${config.dataset.source_access_date} desde <span class="small">${config.dataset.source_url}</span>; el archivo original quedo verificado con SHA-256 <code>${config.dataset.source_sha256}</code>.</p><p>El procedimiento selecciona de forma determinista, con semilla ${config.dataset.selection_seed}, 40 preguntas asociadas a 40 contextos distintos. Se eliminan duplicados por hash SHA-256 y se mantienen separados documentos, preguntas y respuestas. Las preguntas y respuestas de referencia nunca se incorporan al contenido que formaria el indice RAG.</p>${table(['Particion','Documentos','Respondibles','No respondibles','Total'],[["Desarrollo",20,16,4,20],["Prueba reservada",20,16,4,20]])}<div class="callout warning"><strong>Decision ante una ambiguedad de la pauta.</strong> Una pagina indica una particion 10/10, pero las secciones de experimento y entrega final exigen 20 preguntas de desarrollo y 20 reservadas. Se adopto la interpretacion mas exigente: 40 preguntas en total, 20 por particion.</div>

<h2>3. Modelos y configuracion</h2>${modelTable}<p>Los tres modelos pertenecen a familias y organizaciones distintas, cubren tres tamanos (1.54B, 3.21B y 3.88B) y usan la misma clase de cuantizacion. Las etiquetas son inmutables dentro del experimento y los identificadores del registro se conservan en <code>config/models.json</code>.</p>${table(['Parametro','Valor'],[['temperature',config.generation.temperature],['top_p',config.generation.top_p],['top_k',config.generation.top_k],['num_ctx',config.generation.num_ctx],['num_predict',config.generation.num_predict],['semilla',config.generation.seed],['modo de razonamiento','desactivado/no aplicable'],['repeticiones',config.generation.repetitions]])}

<h2>4. Protocolo experimental</h2><p>${methodology}</p><p>Para cada pregunta se entrega exclusivamente su contexto pertinente. La instruccion exige una respuesta breve y documentada o la cadena exacta <code>${config.prompt.abstention_marker}</code>. El archivo NDJSON conserva prompt, contexto, respuesta, configuracion, tiempos, conteos de tokens, errores y muestreos de GPU.</p><h3>Metricas</h3><ul><li><strong>Exact Match y F1 por tokens:</strong> comparacion normalizada con todas las respuestas de referencia.</li><li><strong>Soporte documental:</strong> proporcion de tokens informativos de la respuesta presentes en el contexto; es una aproximacion lexica y se calcula sobre preguntas respondibles.</li><li><strong>Abstencion:</strong> se informa tanto el cumplimiento exacto del marcador como la abstencion semantica (por ejemplo, “no se menciona”). La matriz usa la segunda porque la pauta exige abstenerse, no una cadena literal.</li><li><strong>Latencia:</strong> duracion de carga, evaluacion del prompt, generacion y tiempo de pared. La matriz usa evaluacion del prompt + generacion con el modelo cargado.</li><li><strong>Recursos:</strong> memoria, utilizacion, potencia y temperatura de GPU muestreadas con <code>nvidia-smi</code>.</li></ul>

<h2>5. Entorno de ejecucion</h2>${table(['Componente','Detalle'],[['Sistema operativo',escapeHtml(environment.operating_system)],['CPU',escapeHtml(environment.cpu)],['Nucleos logicos',environment.cpu_logical_cores],['Memoria total',`${environment.total_memory_gib} GiB`],['GPU','NVIDIA GeForce RTX 4060, 8188 MiB'],['Ollama',escapeHtml(environment.ollama_version.stdout || environment.ollama_api.body?.version || 'registrado en results/environment.json')]])}

<h2>6. Resultados</h2>${resultsTable}<img class="chart" src="../results/charts/quality.svg" alt="Grafico de calidad"><img class="chart" src="../results/charts/efficiency.svg" alt="Grafico de eficiencia"><p>Las metricas se calcularon solo con las 20 preguntas de desarrollo. Las 20 preguntas de prueba permanecen reservadas para la comparacion final entre el mismo LLM sin documentos y el sistema RAG.</p>

<h2>7. Matriz de decision</h2><p>Se ponderaron F1 (35%), soporte documental (20%), abstencion (15%), latencia de inferencia (15%), memoria GPU (10%) y licencia (5%). Los criterios cuantitativos se normalizaron por min-max; latencia y memoria se trataron como costos. La licencia recibio una valoracion explicita: Apache-2.0=1.0, Llama Community=0.7 y Gemma Terms=0.6.</p>${decisionTable}<p><strong>Seleccion:</strong> <code>${analysis.selected_model}</code>. Gana principalmente por calidad y soporte documental. El compromiso es importante: no se abstuvo en ningun caso no respondible y uso casi toda la VRAM disponible. Por ello, el futuro RAG debe aplicar un umbral de recuperacion y una abstencion externa; si el equipo prioriza abstencion sin esa salvaguarda, Llama 3.2 es la opcion mas prudente. El resultado depende de las ponderaciones y no implica superioridad universal.</p>

<h2>8. Limitaciones y amenazas a la validez</h2><ul>${analysis.limitations.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul><p>Ademas, SQuAD es un benchmark publico y algun modelo podria haber visto ejemplos durante su preentrenamiento. Por esa razon, esta comparacion evalua principalmente comportamiento bajo el protocolo definido y no debe interpretarse como una medicion pura de generalizacion.</p>

<h2>9. Reproducibilidad y artefactos</h2><ol><li>Verificar Ollama y los modelos con <code>npm run check</code>.</li><li>Regenerar el corpus con <code>npm run prepare</code>.</li><li>Ejecutar las 120 respuestas con <code>npm run experiment</code>.</li><li>Recalcular metricas y graficos con <code>npm run analyze</code>.</li><li>Regenerar este informe con <code>npm run report</code>.</li></ol><p>Los archivos principales son <code>data/processed/manifest.json</code>, <code>data/processed/questions.csv</code>, <code>results/raw.ndjson</code>, <code>results/metrics.csv</code>, <code>results/summary.csv</code>, <code>results/decision_matrix.csv</code> y <code>results/cases.md</code>.</p>

<h2>10. Casos representativos</h2><p>Se seleccionaron automaticamente los cinco casos con mayor diferencia media de F1 entre modelos. Las dos repeticiones completas permanecen en <code>results/cases.md</code>.</p>${casesHtml}

<h2>Referencias</h2><ul class="sources"><li>Rajpurkar et al. SQuAD 2.0. ${config.dataset.source_url}</li>${models.map((m) => `<li>${escapeHtml(m.family)} en Ollama: ${escapeHtml(m.source_url)}</li>`).join('')}<li>Documentacion de la API de Ollama: https://docs.ollama.com/api/introduction</li><li>Licencia del corpus: https://creativecommons.org/licenses/by-sa/4.0/</li></ul>

<div class="page-break"></div><h2>Anexo A. Preguntas y respuestas de referencia</h2><table class="question-table"><thead><tr><th>ID</th><th>Particion</th><th>Doc.</th><th>Resp.</th><th>Pregunta</th><th>Referencia</th></tr></thead><tbody>${questionRows.map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody></table><p class="small">En los casos no respondibles, la referencia operacional es el marcador de abstencion; la justificacion de ausencia se conserva en <code>data/processed/questions.json</code>.</p>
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
writeText('report/informe_avance_1.md', `# Avance 1: Evaluacion experimental de LLMs en Ollama\n\n> Version legible en HTML y PDF generada desde los resultados medidos.\n\n## Resultado principal\n\nModelo seleccionado: **${analysis.selected_model}**, puntaje ponderado ${num(decision[0].weighted_score, 3)}.\n\n${resultsTable.replaceAll(/<[^>]+>/g, ' ').replaceAll(/\s+/g, ' ').trim()}\n\nConsulte \`informe_avance_1.html\` o el PDF final para el informe completo.\n`);
console.log(`Informe generado para ${analysis.selected_model}.`);
