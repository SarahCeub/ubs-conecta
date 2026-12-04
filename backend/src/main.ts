import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configurarApp } from './app.setup';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  configurarApp(app);

  const port = Number(process.env.PORT ?? 3001);
  await app.listen(port);
  console.log(`UBS Conecta API rodando em http://localhost:${port}/api/v1`);
  console.log(`Swagger disponível em http://localhost:${port}/api/docs`);
}
void bootstrap();
