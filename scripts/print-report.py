"""Imprime el informe HTML con Edge y resuelve el índice desde el PDF paginado."""
import os
import re
import subprocess
import tempfile
from pathlib import Path
from pypdf import PdfReader

root = Path(__file__).resolve().parents[1]
report = root / "report"
html = report / "informe_avance_1.html"
edge = Path(os.environ["ProgramFiles(x86)"]) / "Microsoft/Edge/Application/msedge.exe"
with tempfile.TemporaryDirectory(dir=report) as tmp:
    draft = Path(tmp) / "avance.pdf"
    def render():
        subprocess.run([str(edge), "--headless", "--disable-gpu", "--no-pdf-header-footer",
                        f"--user-data-dir={tmp}/profile", f"--print-to-pdf={draft}",
                        html.as_uri()], check=True)
        with draft.open("rb") as stream:
            pdf = PdfReader(stream)
            result = {}
            for name, destination in pdf.named_destinations.items():
                page = pdf.pages[pdf.get_destination_page_number(destination)]
                footer = re.search(r"Universidad de Los Lagos\s*(\d+)\s*Electivo", page.extract_text())
                if not footer:
                    raise ValueError(f"No se pudo leer el folio de {name}")
                result[str(name).lstrip("/")] = int(footer[1])
            return result

    pages = render()
    source = html.read_text(encoding="utf-8")
    def folio(match):
        index = match.group(1)
        return f'<span data-folio="{index}">{pages["sec-" + index]}</span>'
    html.write_text(re.sub(r'<span data-folio="(\d+)">\d*</span>', folio, source), encoding="utf-8")
    assert render() == pages, "La paginación cambió al completar el índice."
    draft.replace(root / "informes" / "Informe_Avance_1_Ollama.pdf")
