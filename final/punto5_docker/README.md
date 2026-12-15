## Docker y Docker Compose

El [Dockerfile](Dockerfile) construye la imagen de la API sobre Python 3.13 slim. Instala las dependencias de `requirements.txt` y copia el código, la configuración de recuperación y el corpus procesado en `/app`. Al iniciar el contenedor ejecuta `python -m final.punto2_trazabilidad.indice` para construir el índice. Si termina correctamente, Uvicorn inicia FastAPI en `0.0.0.0:8000`.

El [archivo de Compose](compose.yaml) construye la imagen desde la raíz del repositorio y configura el servicio `api`.

| Configuración | Función |
|---|---|
| `127.0.0.1:8000:8000` | El puerto 8000 del equipo local dirige las solicitudes al puerto 8000 de FastAPI en el contenedor. |
| `OLLAMA_URL=http://host.docker.internal:11434` | La API envía las solicitudes de generación al puerto 11434 de Ollama en el anfitrión. |
| `WORKDIR /app` | Directorio de trabajo desde el que se importa la API. |
| `RAG_INDEX=/index/corpus.joblib` | Define la ruta del índice dentro del contenedor. |
| `indice:/index` | El volumen conserva los archivos al recrear el contenedor. En cada arranque, el proceso de indexación vuelve a generar el índice con el corpus incluido en la imagen. |

### Puesta en marcha y comprobación

Con Docker y Ollama en ejecución, usar estos comandos desde la raíz del repositorio:

```powershell
ollama pull gemma3:4b-it-q4_K_M
docker compose -f final/punto5_docker/compose.yaml up -d --build
docker compose -f final/punto5_docker/compose.yaml ps
Invoke-RestMethod http://127.0.0.1:8000/estado
```

Ollama descarga y conserva los pesos del modelo en el anfitrión. Cuando la API envía una consulta, Ollama carga Gemma para generar la respuesta. El corpus de esta entrega produce 64 fragmentos. Para probar una pregunta y ver sus fuentes, abrir [la interfaz de FastAPI](http://127.0.0.1:8000/docs) y ejecutar `POST /consulta`.

Después de modificar `data/processed/contexts.json`, volver a ejecutar `docker compose -f final/punto5_docker/compose.yaml up -d --build` para incorporar el corpus a la imagen y generar el índice actualizado. Para detener el servicio y conservar el volumen, ejecutar `docker compose -f final/punto5_docker/compose.yaml down`.


Las respuestas registradas de las pruebas de calidad y seguridad están en [api_checks.json](api_checks.json).
