# ---------- build stage: 扫描技能目录，生成 data/skills.json ----------
FROM python:3.12-alpine AS build
WORKDIR /app
COPY build/generate.py build/generate.py
COPY data/builtin.json data/builtin.json
COPY data/copy.zh.json data/copy.zh.json
COPY data/exclude.json data/exclude.json
COPY build-context/ build-context/
COPY public/ /app/dist/
RUN python build/generate.py \
      --global-root build-context/global \
      --global-lock build-context/global-lock.json \
      --project-root build-context/project \
      --project-lock build-context/project-lock.json \
      --builtin data/builtin.json \
      --copy-file data/copy.zh.json \
      --exclude-file data/exclude.json \
      --out /app/dist/data/skills.json

# ---------- runtime: 纯静态 nginx ----------
FROM nginx:1.27-alpine
LABEL org.opencontainers.image.title="skills-hub" \
      org.opencontainers.image.description="本机 Agent 技能大全（静态站点）"
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1/healthz >/dev/null || exit 1
