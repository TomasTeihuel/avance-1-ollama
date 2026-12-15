FROM python:3.13-slim
WORKDIR /app
COPY final/punto5_docker/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY final/punto1_arquitectura ./final/punto1_arquitectura/
COPY final/punto2_trazabilidad ./final/punto2_trazabilidad/
COPY final/punto4_api ./final/punto4_api/
COPY final/punto3_evaluacion/config.json ./final/punto3_evaluacion/
COPY data/processed/contexts.json ./data/processed/
ENV RAG_INDEX=/index/corpus.joblib
CMD ["sh","-c","python -m final.punto2_trazabilidad.indice && uvicorn final.punto4_api.api:app --host 0.0.0.0 --port 8000"]
