# Runner image for C++ 17 submissions (compiled with g++).
FROM gcc:13

RUN useradd --create-home --uid 1000 runner \
    && mkdir -p /workspace \
    && chown runner:runner /workspace

WORKDIR /workspace
USER runner

CMD ["sleep", "3600"]
