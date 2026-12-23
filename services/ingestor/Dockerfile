FROM python:3.12-slim

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends cron \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY ingestor.py /app/ingestor.py
COPY entrypoint.sh /app/entrypoint.sh
COPY crontab /etc/cron.d/kronos-ingestor

RUN sed -i 's/\r$//' /app/entrypoint.sh /etc/cron.d/kronos-ingestor \
    && chmod +x /app/entrypoint.sh \
    && chmod 0644 /etc/cron.d/kronos-ingestor \
    && crontab /etc/cron.d/kronos-ingestor

ENTRYPOINT ["/app/entrypoint.sh"]
