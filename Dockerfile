# Versão do Node fixada: a mesma usada no desenvolvimento e na CI.
FROM node:24.22.3-alpine AS base
WORKDIR /app

# Dependências completas, compartilhadas pelo build e pela migração.
FROM base AS dependencias
COPY package*.json ./
RUN npm ci

FROM dependencias AS build
COPY prisma ./prisma
RUN npx prisma generate
COPY tsconfig*.json nest-cli.json ./
COPY src ./src
RUN npm run build

# Imagem do Job de migração: só executa `prisma migrate deploy`.
# Leva as dependências completas porque a CLI do Prisma é dependência de desenvolvimento.
FROM base AS migracao
ENV NODE_ENV=production
COPY --from=dependencias /app/node_modules ./node_modules
COPY package.json ./
COPY prisma ./prisma
USER node
CMD ["node_modules/.bin/prisma", "migrate", "deploy"]

# Imagem da API: só dependências de produção, código compilado e cliente Prisma gerado.
# `--omit=optional` é necessário porque `prisma` e `typescript` são dependências opcionais
# do `@prisma/client` e ficam marcadas como `devOptional` no lockfile; só `--omit=dev`
# as manteria. Não há dependência opcional exclusiva de produção.
FROM base AS runtime
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --omit=dev --omit=optional && npm cache clean --force
COPY --from=build /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=build /app/dist ./dist
USER node
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORTA:-3000}/api/saude" > /dev/null || exit 1
CMD ["node", "dist/principal.js"]
