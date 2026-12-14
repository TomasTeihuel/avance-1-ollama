FROM python:3.13-slim
WORKDIR /app
COPY final/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY final/*.py final/config.json ./final/
COPY data/processed/contexts.json ./data/processed/
ENV PYTHONPATH=/app/final RAG_INDEX=/index/corpus.joblib
CMD ["sh","-c","python final/rag.py && uvicorn api:app --host 0.0.0.0 --port 8000"]
