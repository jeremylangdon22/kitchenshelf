# Stage 1: install and build
FROM node:20-alpine AS builder
WORKDIR /app

# Install pnpm
RUN npm install -g pnpm@9

# Copy workspace manifests and lockfile
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY tsconfig.base.json ./

# Copy only the packages needed for the API
COPY app/api/package.json ./app/api/
COPY lib/db/package.json ./lib/db/
COPY lib/config/package.json ./lib/config/

# Install dependencies
RUN pnpm install --frozen-lockfile --filter=@gourmise/api...

# Copy source
COPY app/api/ ./app/api/
COPY lib/db/ ./lib/db/
COPY lib/config/ ./lib/config/

# Build
RUN pnpm --filter=@gourmise/db build
RUN pnpm --filter=@gourmise/config build
RUN pnpm --filter=@gourmise/api build

# Deploy: bundle the API with its production deps (resolves workspace packages correctly)
RUN pnpm --filter=@gourmise/api deploy --prod /deploy

# Stage 2: runtime
FROM node:20-alpine AS runner
WORKDIR /app

COPY --from=builder /deploy .

EXPOSE 3002

CMD ["node", "dist/index.js"]
