import { spawn } from 'node:child_process';
import { readJson } from '../../scripts/lib.mjs';

const models = readJson('avance1/punto2_modelos/models.json');
const ollamaPath = process.env.OLLAMA_EXE || 'C:\\Users\\stern\\AppData\\Local\\Programs\\Ollama\\ollama.exe';

for (const model of models) {
  console.log(`\nDescargando ${model.tag}...`);
  await new Promise((resolve, reject) => {
    const child = spawn(ollamaPath, ['pull', model.tag], { stdio: 'inherit', windowsHide: true });
    child.on('exit', (code) => code === 0 ? resolve() : reject(new Error(`ollama pull termino con codigo ${code}`)));
    child.on('error', reject);
  });
}
