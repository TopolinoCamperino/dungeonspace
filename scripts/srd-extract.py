"""Extract comparison text from the verified PDF, without saving a second copy."""
import hashlib
import io
import json
import sys

import pypdf

if pypdf.__version__ != "6.21.4":
    raise SystemExit("Installare pypdf==6.21.4 per ripetere la verifica")

data = sys.stdin.buffer.read()
if hashlib.sha256(data).hexdigest() != sys.argv[1]:
    raise SystemExit("Impronta del PDF inattesa")
reader = pypdf.PdfReader(io.BytesIO(data))
if len(reader.pages) != 364:
    raise SystemExit("Numero di pagine inatteso")
json.dump([page.extract_text() for page in reader.pages], sys.stdout)
