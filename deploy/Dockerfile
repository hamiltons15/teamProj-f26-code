FROM node:24-bookworm-slim AS client-build
WORKDIR /app
RUN npm install -g npm@11.19.1
COPY package.json package-lock.json ./
COPY client/package.json client/package.json
COPY server/package.json server/package.json
RUN npm ci --workspace client --strict-allow-scripts
COPY client/ client/
RUN npm run build --workspace client

FROM node:24-bookworm-slim AS server-deps
WORKDIR /app
RUN npm install -g npm@11.19.1
COPY package.json package-lock.json ./
COPY client/package.json client/package.json
COPY server/package.json server/package.json
RUN npm ci --workspace server --omit=dev --strict-allow-scripts

FROM node:24-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=3001
COPY --from=server-deps --chown=node:node /app/node_modules ./node_modules
COPY --chown=node:node server/package.json ./server/package.json
COPY --chown=node:node server/src ./server/src
COPY --from=client-build --chown=node:node /app/client/dist ./client/dist
USER node
EXPOSE 3001
CMD ["node", "server/src/index.js"]
