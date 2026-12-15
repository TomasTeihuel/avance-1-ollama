"""Índice semántico latente y generación local. Ejecutar desde la raíz del proyecto."""
import hashlib, json, os, re
from pathlib import Path
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.decomposition import TruncatedSVD
from sklearn.preprocessing import normalize
import joblib

CORPUS = Path("data/processed/contexts.json")
INDEX = Path(os.getenv("RAG_INDEX", "final/index.joblib"))

def build():
    docs = json.loads(CORPUS.read_text(encoding="utf8"))
    chunks, seen = [], set()
    for d in docs:
        words = list(re.finditer(r"\S+", d["text"]))
        for start in range(0, len(words), 100):
            end = min(start + 120, len(words))
            a, b = words[start].start(), words[end-1].end()
            fragment = d["text"][a:b]
            if fragment not in seen:
                seen.add(fragment)
                chunks.append(dict(id=f"{d['document_id']}:{a}", doc=d["document_id"], text=fragment, title=d["title"], url=d["source_url"], paragraph=d["paragraph_index"], article=d["article_index"], start=a, end=b))
            if end == len(words): break
    encoder = TfidfVectorizer(stop_words="english", ngram_range=(1,2), sublinear_tf=True)
    sparse = encoder.fit_transform([c["text"] for c in chunks])
    projection = TruncatedSVD(n_components=min(32,len(chunks)-1), random_state=42)
    vectors = normalize(projection.fit_transform(sparse))
    state = dict(chunks=chunks, encoder=encoder, projection=projection, vectors=vectors, hash=hashlib.sha256(CORPUS.read_bytes()).hexdigest())
    INDEX.parent.mkdir(parents=True,exist_ok=True)
    tmp=INDEX.with_suffix(".tmp")
    joblib.dump(state,tmp)
    tmp.replace(INDEX)
    return state

def load():
    state=joblib.load(INDEX)
    if hashlib.sha256(CORPUS.read_bytes()).hexdigest()!=state["hash"]: raise ValueError("Corpus modificado: reconstruya el índice")
    return state

if __name__=="__main__": print(len(build()["chunks"]),"fragmentos indexados")
