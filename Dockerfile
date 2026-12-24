FROM node:22-slim AS web
WORKDIR /web
RUN corepack enable
COPY web/package.json web/pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY web ./
RUN pnpm build

FROM python:3.13-slim
WORKDIR /app
COPY matinee matinee
COPY --from=web /web/dist web/dist
ARG VERSION=dev
ENV MATINEE_VERSION=$VERSION MATINEE_DATA=/app/data PORT=8017 PYTHONUNBUFFERED=1
EXPOSE 8017
HEALTHCHECK CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://localhost:8017/api/status', timeout=5)"]
CMD ["python", "-m", "matinee"]
