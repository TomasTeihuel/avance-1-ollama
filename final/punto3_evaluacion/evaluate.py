from final.punto1_arquitectura.rag import ABSTAIN, generate, retrieve
from final.punto2_trazabilidad.indice import build
from pathlib import Path
import json, re
import numpy as np
from collections import Counter
questions=json.loads(Path("data/processed/questions.json").read_text(encoding="utf8"))
s=build()
dev=[q for q in questions if q["split"]=="development" and q["answerable"]]
metrics=[]
for k in [1,3]:
    recall=[]; precision=[]
    for q in dev:
        hits=retrieve(s,q["question"],k)
        relevant=lambda c:c["doc"]==q["document_id"] and any(a.lower() in c["text"].lower() for a in q["reference_answers"])
        total=sum(map(relevant,s["chunks"]))
        found=sum(map(relevant,hits))
        recall.append(found/total if total else 0)
        precision.append(found/k)
    metrics.append(dict(k=k,recall=np.mean(recall),precision=np.mean(precision)))
best=max(metrics,key=lambda m:(m["recall"],m["precision"]))["k"]
Path("final/punto3_evaluacion/config.json").write_text(json.dumps(dict(k=best,development=metrics),indent=2))
def tokens(v): return re.findall(r"\w+",re.sub(r"\b(a|an|the)\b"," ",v.lower()))
def f1(a,b):
    x,y=tokens(a),tokens(b)
    return 2*sum((Counter(x)&Counter(y)).values())/max(1,len(x)+len(y))
rows=[]
for q in questions:
    if q["split"]!="test":continue
    for mode in ["sin_documentos","rag"]:
        refs=retrieve(s,q["question"],best) if mode=="rag" else None
        out=generate(q["question"],refs)
        score=max([f1(out["answer"],r) for r in q["reference_answers"]],default=float(out["answer"]==ABSTAIN))
        rows.append(dict(id=q["question_id"],mode=mode,question=q["question"],answerable=q["answerable"],references=q["reference_answers"],retrieved=refs,score=score,**out))
        Path("final/punto3_evaluacion/test.json").write_text(json.dumps(rows,ensure_ascii=False,indent=2),encoding="utf8")
print(metrics)
for mode in ["sin_documentos","rag"]:
    r=[x for x in rows if x["mode"]==mode]
    print(mode,"F1 respondibles",np.mean([x["score"] for x in r if x["answerable"]]),"abstención",np.mean([x["score"] for x in r if not x["answerable"]]))
