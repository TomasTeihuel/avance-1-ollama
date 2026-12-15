# Entrega Final - Evaluación de LLMs con Ollama

Proyecto reproducible para comparar tres modelos locales de familias distintas sobre un corpus personalizado derivado de SQuAD 2.0.

## Estructura

El [notebook Jupyter del avance](Avance_1_Ollama.ipynb) muestra el análisis ejecutado, un caso con evidencia y una consulta opcional a Ollama.

- [Avance 1 organizado por los cinco criterios de la rúbrica](avance1/README.md).
- [Corpus compartido por el avance y la entrega final](data/processed/README.md).
- `report/`: informe del avance en HTML y Markdown.
- `informes/`: [Informe del avance 1](informes/Informe_Avance_1_Ollama.pdf) e [informe final](informes/Informe_Final_Ollama.pdf).

## Reproducción

```powershell
npm run prepare
npm run check
npm run experiment
npm run analyze
npm run report
```

El experimento ejecuta 3 modelos x 20 preguntas de desarrollo x 2 repeticiones = 120 respuestas. Es reanudable: si se interrumpe, conserva las respuestas validas ya obtenidas en `avance1/punto3_experimento/raw.ndjson`.

## Modelos

- `qwen2.5:1.5b`
- `llama3.2:3b`
- `gemma3:4b-it-q4_K_M`

Todos se ejecutan con temperatura 0, semilla 42, `num_ctx=4096` y cuantización Q4_K_M.

## Entrega final

[Carpetas organizadas por criterio de la rúbrica](final/README.md).
