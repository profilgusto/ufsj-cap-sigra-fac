---
name: verify
description: Como verificar mudanças desta app end-to-end com browser real (Playwright do pdf-worker) contra um build de produção.
---

# Verificação end-to-end (fac-cap)

## Ambiente

`docker compose up` já deixa tudo no ar: web (dev, :3000), db (:5432), garage (S3 :3900),
mailpit (SMTP :1025, API/UI :8025), pdf-worker.

## Gotcha principal: NÃO dirija o dev server headless

Contra `web:3000` (next dev), o Chromium headless do pdf-worker **não hidrata o React**
(cliques mortos em qualquer client component; websocket HMR falha com
`ERR_INVALID_HTTP_RESPONSE`). Não é bug da app. Use um build de produção:

```bash
cd web && npm run build
PORT=3001 npx next start -p 3001 &   # host; env default já aponta p/ localhost (S3 em :3900) (db/garage/mailpit expostos)
```

## Browser: Playwright já existe no pdf-worker

Sem instalar nada no host — o container `pdf-worker` tem playwright + Chromium.
O script precisa estar em `/app` (resolução de node_modules):

```bash
docker compose exec -T pdf-worker sh -c 'cat > /app/e2e.mjs' < script.mjs
docker compose exec -T pdf-worker node /app/e2e.mjs
```

- O host é acessível do container via `http://host.docker.internal:3001`.
- Mailpit API (para ler códigos/emails): `http://mailpit:8025/api/v1/search?query=to:<email>`.
- Screenshots: salvar em `/tmp` do container e `docker compose cp pdf-worker:/tmp/x.png …`.
- Use `page.goto(url, { waitUntil: "networkidle" })` antes de interagir.

## Dicas de fluxo

- Estado do banco direto: `docker compose exec -T db psql -U planos -d planos -c "…"`.
- Testes idempotentes: email único por execução (`teste.e2e.${Date.now()}@aluno.ufsj.edu.br`);
  limpar depois (`delete from solicitacao/codigo_verificacao where email like 'teste.e2e%'`).
- Após server action com `revalidatePath`, a página re-renderiza na hora — espere o
  estado novo da página, não a mensagem de sucesso do form (ele pode desmontar).
- Script de referência que cobre o fluxo de solicitações: histórico da sessão de 2026-07-14
  (verificação por código → formulário com uploads → painel → parecer → emails no Mailpit).
