# Arquitectura e implementación RAG

![Flujo desde el corpus hasta la respuesta con cita](diagrama.png)

El índice se construye en el punto 2. El módulo [rag.py](rag.py) ordena fragmentos por similitud coseno, consulta Gemma mediante Ollama y verifica la cita devuelta.
