#!/usr/bin/env bash
# Build da Vercel: gera o banco SQLite de demonstração, compila a API e o frontend.
set -euo pipefail

cd backend
export DATABASE_URL="file:./demo.db"
rm -f prisma/demo.db
npx prisma generate
npx prisma migrate deploy
npx ts-node --transpile-only prisma/seed.ts
npm run build
unset DATABASE_URL

cd ../frontend
VITE_API_URL=/api/v1 npm run build
