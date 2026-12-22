# Kitab search service. Same image runs the web service and the index job.
# The embedding model is not in the image: Cloud Run mounts the Storage bucket at /models and the
# server reads BGE-M3 (ONNX) from there, which keeps this image well under the free 0.5 GB.
FROM python:3.12-slim
ENV PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 TOKENIZERS_PARALLELISM=false KITAB_EMBED_BACKEND=onnx
WORKDIR /app
COPY requirements.txt /app/kitab/requirements.txt
RUN pip install -r /app/kitab/requirements.txt
COPY . /app/kitab
RUN touch /app/kitab/__init__.py
CMD exec uvicorn kitab.service.app:app --host 0.0.0.0 --port ${PORT:-8080} --workers 1
