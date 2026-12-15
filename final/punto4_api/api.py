import json
from pathlib import Path
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field
from final.punto1_arquitectura.rag import retrieve, generate
from final.punto2_trazabilidad.indice import load
app=FastAPI(title="Consulta documental ULagos")
class Query(BaseModel):
    question:str=Field(min_length=1,max_length=1500)
@app.get("/estado")
def status():
    try: return {"fragmentos":len(load()["chunks"])}
    except (OSError,ValueError) as e: raise HTTPException(503,str(e))
@app.post("/consulta")
def ask(q:Query):
    if not q.question.strip(): raise HTTPException(422,"Pregunta vacía")
    try:
        s=load()
        k=json.loads(Path("final/punto3_evaluacion/config.json").read_text())["k"]
        result = generate(q.question,retrieve(s,q.question,k))
        return {key: result[key] for key in ("answer", "sources", "duration_ms")}
    except (OSError,ValueError) as e: raise HTTPException(503,str(e))

