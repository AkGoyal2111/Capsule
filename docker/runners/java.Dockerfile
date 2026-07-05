# Runner image for Java 21 submissions (compiled with javac, run with java).
FROM eclipse-temurin:21-jdk

# Unprivileged user; submissions never run as root. Debian base ships coreutils
# (`timeout`) and `sh`, which the executor relies on.
RUN useradd --create-home --uid 1002 runner \
    && mkdir -p /workspace \
    && chown runner:runner /workspace

WORKDIR /workspace
USER runner

# Kept alive by the executor (via `sleep`); no default program.
CMD ["sleep", "3600"]
