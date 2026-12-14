# --- base ---
FROM node:24-alpine AS base
WORKDIR /app

# --- dev: hot-reload com volume montado (compose sobrepõe /app) ---
FROM base AS dev
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
EXPOSE 3000
CMD ["npm", "run", "dev"]

# --- build de produção ---
FROM base AS build
# Sub-path sob o qual a app será servida (ex.: /fac). Inlinado no bundle.
ARG NEXT_PUBLIC_BASE_PATH=
ENV NEXT_PUBLIC_BASE_PATH=$NEXT_PUBLIC_BASE_PATH
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# --- prod: imagem enxuta com output standalone ---
FROM node:24-alpine AS prod
WORKDIR /app
ENV NODE_ENV=production
# O server.js standalone escuta em $HOSTNAME; o Docker define HOSTNAME como o
# id do container, o que prende o bind a uma única rede. Força todas as ifaces.
ENV HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
# O pdfjs carrega o binário nativo @napi-rs/canvas, que exige AVX e mata o Node
# com SIGILL em CPUs antigas (servidor: Xeon X5660). A app só extrai texto de
# PDF, então ele é removido (src/lib/pdfjs.ts fornece os stubs necessários).
RUN rm -rf node_modules/@napi-rs
# Sem privilégios de root no container.
USER node
EXPOSE 3000
CMD ["node", "server.js"]
