FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app
RUN useradd -m appuser
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
RUN chown -R appuser /app
USER appuser
EXPOSE 8000
# Apply migrations, optionally seed demo data (idempotent), then serve.
CMD ["sh", "-c", "alembic upgrade head && ([ \"$SEED_ON_STARTUP\" != \"true\" ] || python -m app.seed) && uvicorn app.main:app --host 0.0.0.0 --port 8000"]
