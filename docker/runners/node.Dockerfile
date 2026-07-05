# Runner image for JavaScript (Node.js) submissions.
FROM node:20-slim

RUN useradd --create-home --uid 1001 runner \
    && mkdir -p /workspace \
    && chown runner:runner /workspace

WORKDIR /workspace
USER runner

CMD ["sleep", "3600"]
