# Organización y trazabilidad documental

El [manifiesto](../../data/processed/manifest.json) identifica el corpus. Se conservan los [originales](../../data/raw/) y los [textos procesados](../../data/processed/contexts.json). Cada fragmento conserva el documento, el artículo, el párrafo y las posiciones inicial y final. Los fragmentos de hasta 120 palabras limitan el contexto enviado al modelo. El solapamiento de 20 palabras conserva frases cercanas al límite. Se eliminan duplicados textuales.

Desde la raíz, ejecutar `python -m final.punto2_trazabilidad.indice` para reconstruir el índice tras modificar el corpus. La carga verifica la huella SHA-256.
