import fs from 'node:fs';
import path from 'node:path';
import { ROOT, readJson, sha256, writeCsv, writeJson, writeText } from '../../scripts/lib.mjs';

const config = readJson('avance1/punto2_modelos/experiment.json');
const rawPath = path.join(ROOT, 'data/raw/dev-v2.0.json');

if (!fs.existsSync(rawPath)) {
  throw new Error('Falta data/raw/dev-v2.0.json. Descargue la fuente oficial indicada en avance1/punto2_modelos/experiment.json.');
}

const rawBytes = fs.readFileSync(rawPath);
const actualHash = sha256(rawBytes);
if (actualHash.toUpperCase() !== config.dataset.source_sha256.toUpperCase()) {
  throw new Error(`SHA-256 inesperado para SQuAD: ${actualHash}`);
}

const source = JSON.parse(rawBytes.toString('utf8'));
const answerable = [];
const unanswerable = [];

source.data.forEach((article, articleIndex) => {
  article.paragraphs.forEach((paragraph, paragraphIndex) => {
    paragraph.qas.forEach((qa, qaIndex) => {
      const candidate = {
        source_question_id: qa.id,
        title: article.title,
        article_index: articleIndex,
        paragraph_index: paragraphIndex,
        qa_index: qaIndex,
        context: paragraph.context.trim(),
        question: qa.question.trim(),
        is_impossible: Boolean(qa.is_impossible),
        answers: (qa.answers ?? []).map((answer) => answer.text.trim()).filter(Boolean)
      };
      (candidate.is_impossible ? unanswerable : answerable).push(candidate);
    });
  });
});

function xorshift32(seed) {
  let state = seed >>> 0;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
}

function shuffled(values, seed) {
  const result = [...values];
  const random = xorshift32(seed);
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function selectDistinct(values, count, usedContexts, seed) {
  const chosen = [];
  for (const candidate of shuffled(values, seed)) {
    const contextHash = sha256(candidate.context);
    if (usedContexts.has(contextHash)) continue;
    chosen.push({ ...candidate, context_hash: contextHash });
    usedContexts.add(contextHash);
    if (chosen.length === count) break;
  }
  if (chosen.length !== count) throw new Error(`No se pudieron seleccionar ${count} contextos distintos.`);
  return chosen;
}

const usedContexts = new Set();
const seed = config.dataset.selection_seed;
const devAnswerable = selectDistinct(answerable, config.dataset.split.development.answerable, usedContexts, seed + 1);
const devUnanswerable = selectDistinct(unanswerable, config.dataset.split.development.unanswerable, usedContexts, seed + 2);
const testAnswerable = selectDistinct(answerable, config.dataset.split.test.answerable, usedContexts, seed + 3);
const testUnanswerable = selectDistinct(unanswerable, config.dataset.split.test.unanswerable, usedContexts, seed + 4);

function interleave(answerableItems, unanswerableItems) {
  const result = [];
  const spacing = Math.ceil(answerableItems.length / unanswerableItems.length);
  let a = 0;
  let u = 0;
  while (a < answerableItems.length || u < unanswerableItems.length) {
    for (let i = 0; i < spacing && a < answerableItems.length; i += 1) result.push(answerableItems[a++]);
    if (u < unanswerableItems.length) result.push(unanswerableItems[u++]);
  }
  return result;
}

const selections = [
  ...interleave(devAnswerable, devUnanswerable).map((item) => ({ ...item, split: 'development' })),
  ...interleave(testAnswerable, testUnanswerable).map((item) => ({ ...item, split: 'test' }))
];

const contexts = [];
const questions = [];

selections.forEach((item, index) => {
  const documentId = `DOC-${String(index + 1).padStart(3, '0')}`;
  const splitIndex = selections.slice(0, index).filter((x) => x.split === item.split).length + 1;
  const questionId = `${item.split === 'development' ? 'DEV' : 'TEST'}-${String(splitIndex).padStart(2, '0')}`;
  contexts.push({
    document_id: documentId,
    title: item.title,
    text: item.context,
    source_url: config.dataset.source_url,
    source_question_id: item.source_question_id,
    article_index: item.article_index,
    paragraph_index: item.paragraph_index,
    context_sha256: item.context_hash,
    license: config.dataset.license,
    language: config.dataset.language
  });
  questions.push({
    question_id: questionId,
    split: item.split,
    document_id: documentId,
    question: item.question,
    answerable: !item.is_impossible,
    reference_answers: item.is_impossible ? [] : item.answers,
    evidence_text: item.is_impossible ? '' : item.answers[0],
    absence_justification: item.is_impossible
      ? 'SQuAD 2.0 marca la pregunta como is_impossible=true y no entrega respuestas de referencia para este contexto.'
      : '',
    source_question_id: item.source_question_id
  });
});

const manifest = {
  generated_at: new Date().toISOString(),
  dataset: config.dataset,
  source_version: source.version,
  source_counts: { answerable: answerable.length, unanswerable: unanswerable.length },
  selection: {
    documents: contexts.length,
    questions: questions.length,
    development: {
      total: questions.filter((q) => q.split === 'development').length,
      answerable: questions.filter((q) => q.split === 'development' && q.answerable).length,
      unanswerable: questions.filter((q) => q.split === 'development' && !q.answerable).length
    },
    test: {
      total: questions.filter((q) => q.split === 'test').length,
      answerable: questions.filter((q) => q.split === 'test' && q.answerable).length,
      unanswerable: questions.filter((q) => q.split === 'test' && !q.answerable).length
    }
  },
  leakage_controls: [
    'Los documentos se almacenan separados de preguntas y respuestas.',
    'Las preguntas y respuestas de referencia no se incorporan al contenido documental.',
    'La particion test no se usa para seleccionar el modelo en el Avance 1.',
    'Cada contexto se utiliza una sola vez para evitar duplicados.'
  ]
};

writeJson('data/processed/contexts.json', contexts);
writeJson('data/processed/questions.json', questions);
writeJson('data/processed/manifest.json', manifest);
writeCsv('data/processed/questions.csv', questions.map((q) => ({
  question_id: q.question_id,
  split: q.split,
  document_id: q.document_id,
  question: q.question,
  answerable: q.answerable,
  reference_answers: q.reference_answers.join(' | '),
  evidence_text: q.evidence_text,
  absence_justification: q.absence_justification,
  source_question_id: q.source_question_id
})));

writeText('data/processed/README.md', `# Corpus procesado\n\nSubconjunto determinista de SQuAD 2.0 (CC BY-SA 4.0), en ingles.\n\n- 40 documentos/contextos distintos, sin duplicados.\n- 20 preguntas de desarrollo: 16 respondibles y 4 no respondibles.\n- 20 preguntas reservadas de prueba: 16 respondibles y 4 no respondibles.\n- Los documentos, preguntas y respuestas se mantienen en archivos separados.\n- La seleccion se puede regenerar con \`npm run prepare\`.\n\nLa fuente original y su hash se registran en \`manifest.json\`.\n`);

console.log(JSON.stringify(manifest.selection, null, 2));
