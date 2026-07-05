# Runner image for Python 3 submissions.
FROM python:3.12-slim

# Unprivileged user; submissions never run as root.
RUN useradd --create-home --uid 1000 runner \
    && mkdir -p /workspace \
    && chown runner:runner /workspace

WORKDIR /workspace
USER runner

# Faster, quieter Python at runtime.
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1

# Kept alive by the executor (via `sleep`); no default program.
CMD ["sleep", "3600"]
