# Kitab search service. Same image runs the web service and the index job.
FROM python:3.12-slim
ENV PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 HF_HOME=/models TOKENIZERS_PARALLELISM=false
WORKDIR /app
COPY requirements.txt /app/kitab/requirements.txt
RUN pip install -r /app/kitab/requirements.txt
# Bake the embedding model into the image so cold starts need no download.
ARG EMBED_MODEL=BAAI/bge-m3
ENV KITAB_EMBED_MODEL=${EMBED_MODEL}
RUN python -c "import os; from sentence_transformers import SentenceTransformer; SentenceTransformer(os.environ['KITAB_EMBED_MODEL'])"
COPY . /app/kitab
RUN touch /app/kitab/__init__.py
ENV HF_HUB_OFFLINE=1
CMD exec uvicorn kitab.service.app:app --host 0.0.0.0 --port ${PORT:-8080} --workers 1
