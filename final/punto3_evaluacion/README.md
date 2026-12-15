## Evaluación

El índice representa fragmentos de hasta 120 palabras, con 20 de solapamiento. TF-IDF y una proyección SVD de 32 dimensiones producen vectores normalizados. El producto escalar ordena los fragmentos por similitud coseno. La proyección se ajusta sobre los documentos del corpus, sin usar preguntas ni respuestas.

Con las 16 preguntas respondibles de desarrollo, recuperar un fragmento alcanzó 100 % de precisión y 93,75 % de recuperación. Con tres se obtuvo 37,5 % y 100 %, respectivamente. Se escogieron tres para priorizar cobertura. Ambas métricas se promedian por pregunta. La relevancia se aproxima comprobando documento y presencia literal de una referencia.

Para repetir la comparación completa de generación, ejecutar python -m final.punto3_evaluacion.evaluate. El proceso reemplaza final/punto3_evaluacion/test.json progresivamente. Abrir Entrega_Final_Ollama.ipynb para revisar los resultados una vez terminadas las 40 generaciones. Las cuatro preguntas sin respuesta por partición permiten evaluar abstención, aunque una sola respuesta cambia el porcentaje en 25 puntos.

La API verifica que la cita aparezca literalmente en el fragmento recuperado. Una cita válida puede acompañar una conclusión incorrecta. Revisar esa relación al interpretar las respuestas.

Recall@k divide los fragmentos relevantes recuperados por el total de fragmentos relevantes del índice para esa pregunta. Precision@k divide los relevantes recuperados por k.
