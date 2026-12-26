# Build stage
FROM rust:1-bookworm AS builder

WORKDIR /app

# Cache dependencies first
COPY Cargo.toml ./
RUN mkdir -p src && echo "fn main() {}" > src/main.rs
RUN cargo build --release && rm -rf src

# Build real application
COPY migrations ./migrations
COPY src ./src
RUN find src -type f -exec touch {} + && cargo build --release

# Runtime stage
FROM debian:bookworm-slim AS runtime

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
RUN mkdir -p /app/data

COPY --from=builder /app/target/release/tunnelgate-backend /usr/local/bin/tunnelgate-backend

EXPOSE 8080

CMD ["tunnelgate-backend"]
