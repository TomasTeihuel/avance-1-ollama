# API y acceso al sistema

Desde la raíz, con el índice construido y Ollama disponible, ejecutar `python -m uvicorn final.punto4_api.api:app`. La [interfaz interactiva](http://127.0.0.1:8000/docs) permite inspeccionar la respuesta y las fuentes.

- `GET /estado` indica el número de fragmentos.
- `POST /consulta` recibe, por ejemplo, `{"question":"How much Saharan dust falls over the Amazon basin each year?"}`. Devuelve la respuesta y una lista de fuentes con identificador, fragmento, cita, título, URL y ubicación.
- Una pregunta vacía, en blanco o de más de 1500 caracteres produce HTTP 422. La ausencia de índice y los errores de conexión con Ollama producen HTTP 503.
