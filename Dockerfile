# Một image duy nhất: server Rust phục vụ cả API lẫn web đã build, cùng origin.
FROM node:26-slim AS web
WORKDIR /web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

FROM rust:1.100-slim-trixie AS server
RUN apt-get update && apt-get install -y --no-install-recommends cmake g++ && rm -rf /var/lib/apt/lists/*
WORKDIR /server
COPY server/ ./
# Kiểm tra SQL bằng dữ liệu trong .sqlx, không cần database lúc build.
ENV SQLX_OFFLINE=true
RUN cargo build --release --locked --bin api

FROM debian:trixie-slim
# Chứng chỉ gốc để server gọi HTTPS ra ngoài (tìm địa điểm).
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/* \
    && useradd --system app
COPY --from=server /server/target/release/api /usr/local/bin/api
COPY --from=web /web/dist /srv/web
ENV WEB_DIST=/srv/web BIND_ADDR=0.0.0.0:8080 LOG_FORMAT=json
USER app
EXPOSE 8080
CMD ["api"]
