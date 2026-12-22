# Build from the game folder (the one with index.html):  docker build -f server/Dockerfile -t scrimyard .
FROM node:22-slim
WORKDIR /app
COPY index.html ./
COPY src ./src
COPY vendor ./vendor
COPY assets ./assets
COPY server ./server
RUN cd server && rm -rf node_modules data test && npm install --omit=dev --no-audit --no-fund && mkdir -p /data && chown -R node /data
ENV NODE_ENV=production DATA_DIR=/data PORT=8080 TRUST_PROXY=1
USER node
EXPOSE 8080
WORKDIR /app/server
CMD ["node", "--disable-warning=ExperimentalWarning", "index.js"]
