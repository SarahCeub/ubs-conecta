import { NestFactory } from '@nestjs/core';
import * as fs from 'fs';
import type { IncomingMessage, ServerResponse } from 'http';
import * as path from 'path';
import { AppModule } from './app.module';
import { configurarApp } from './app.setup';

type Handler = (req: IncomingMessage, res: ServerResponse) => void;

/**
 * Banco SQLite de demonstração na Vercel: o arquivo gerado no build é
 * somente leitura, então é copiado para /tmp (gravável) a cada cold start.
 * Os dados voltam ao estado do seed sempre que a função reinicia.
 */
function prepararBancoDemo() {
  const destino = '/tmp/ubs-conecta-demo.db';
  if (!fs.existsSync(destino)) {
    const origem = path.join(__dirname, '..', '..', 'prisma', 'demo.db');
    fs.copyFileSync(origem, destino);
  }
  process.env.DATABASE_URL = `file:${destino}`;
}

async function criarHandler(): Promise<Handler> {
  if (process.env.VERCEL) prepararBancoDemo();
  const app = await NestFactory.create(AppModule, {
    logger: ['error', 'warn'],
  });
  configurarApp(app);
  await app.init();
  return app.getHttpAdapter().getInstance() as Handler;
}

let handlerPromise: Promise<Handler> | null = null;

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse,
) {
  handlerPromise ??= criarHandler();
  const app = await handlerPromise;
  app(req, res);
}
