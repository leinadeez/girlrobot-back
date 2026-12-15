FROM node:26-alpine

WORKDIR /app

ARG GITHUB_TOKEN

COPY package.json pnpm-lock.yaml .npmrc ./
RUN npm install -g pnpm@10.16.1 && pnpm install --frozen-lockfile && rm .npmrc

COPY . .

EXPOSE 3000

CMD ["npx", "tsx", "index.ts"]
