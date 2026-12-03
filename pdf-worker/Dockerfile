# Imagem oficial do Playwright já traz Chromium e dependências de SO.
# ATENÇÃO: a tag da imagem deve casar exatamente com a versão do pacote
# "playwright" no package.json (o binário do Chromium é versionado junto).
FROM mcr.microsoft.com/playwright:v1.61.1-noble

WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev
COPY server.mjs ./

ENV PORT=4000
# Chromium sem privilégios de root (usuário já presente na imagem do Playwright).
USER pwuser
EXPOSE 4000
CMD ["node", "server.mjs"]
