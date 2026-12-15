# Sistema de consulta documental

Ricardo Angulo, Gerardo Cerón y Tomás Teihuel

Desde la raíz del repositorio, con Ollama en ejecución y el modelo del avance instalado:

```powershell
python -m pip install -r final/requirements.txt
ollama pull gemma3:4b-it-q4_K_M
python final/rag.py
python -m uvicorn api:app --app-dir final
```

La documentación interactiva se encuentra en http://localhost:8000/docs. GET /estado informa cuántos fragmentos contiene el índice. POST /consulta recibe un objeto JSON con el campo question. Cada cita incluye documento, párrafo, posición y texto. Para el contenedor, iniciar Docker y ejecutar desde la raíz:

```powershell
docker compose -f final/compose.yaml up --build
```

Ollama debe ser accesible desde el contenedor mediante host.docker.internal. La API se publica en la interfaz local.

## Arquitectura

![Preparación del índice y recorrido de una consulta desde FastAPI hasta la verificación de la cita](latex/diagrama.png)

## Evaluación

El índice representa fragmentos de hasta 120 palabras, con 20 de solapamiento. TF-IDF y una proyección SVD de 32 dimensiones producen vectores normalizados. El producto escalar ordena los fragmentos por similitud coseno. La proyección se ajusta sobre los documentos del corpus, sin usar preguntas ni respuestas.

Con las 16 preguntas respondibles de desarrollo, recuperar un fragmento alcanzó 100 % de precisión y 93,75 % de recuperación. Con tres se obtuvo 37,5 % y 100 %, respectivamente. Se escogieron tres para priorizar cobertura. Ambas métricas se promedian por pregunta. La relevancia se aproxima comprobando documento y presencia literal de una referencia.

Para repetir la comparación completa de generación, ejecutar python final/evaluate.py. El proceso reemplaza final/test.json progresivamente. Abrir Entrega_Final_Ollama.ipynb para revisar los resultados una vez terminadas las 40 generaciones. Las cuatro preguntas sin respuesta por partición permiten evaluar abstención, aunque una sola respuesta cambia el porcentaje en 25 puntos.

La API verifica que la cita aparezca literalmente en el fragmento recuperado. Una cita válida puede acompañar una conclusión incorrecta. Revisar esa relación al interpretar las respuestas.
