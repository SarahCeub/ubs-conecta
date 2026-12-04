import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import * as cookieParser from 'cookie-parser';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';

describe('UBS Conecta API (E2E)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/v1/health/live e /ready devem responder ok', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/health/live')
      .expect(200)
      .expect((res) => {
        expect(res.body.status).toBe('ok');
      });

    await request(app.getHttpServer())
      .get('/api/v1/health/ready')
      .expect(200)
      .expect((res) => {
        expect(res.body.database).toBe('connected');
      });
  });

  it('deve autenticar cidadão seedado e bloquear acesso não autorizado à fila da UBS', async () => {
    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/identidade/login')
      .send({
        identificador: 'maria.cidada@exemplo.com',
        senha: 'Cidadao@2026',
      })
      .expect(200);

    expect(loginRes.body.accessToken).toBeDefined();
    expect(loginRes.body.usuario.perfil).toBe('CIDADAO');

    await request(app.getHttpServer())
      .get('/api/v1/validacoes/fila')
      .set('Authorization', `Bearer ${loginRes.body.accessToken}`)
      .expect(403);
  });

  it('deve consultar cobertura territorial por coordenada e listar horários de agendamento', async () => {
    const terRes = await request(app.getHttpServer())
      .get('/api/v1/territorio/consultar?lat=-15.771&lng=-47.889')
      .expect(200);

    expect(terRes.body.coberto).toBe(true);
    expect(terRes.body.ubs.nome).toContain('Asa Norte');

    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/identidade/login')
      .send({
        identificador: 'maria.cidada@exemplo.com',
        senha: 'Cidadao@2026',
      })
      .expect(200);

    const horariosRes = await request(app.getHttpServer())
      .get(
        `/api/v1/agendamento/ubs/${terRes.body.ubs.id}/horarios?data=2026-12-07`,
      )
      .set('Authorization', `Bearer ${loginRes.body.accessToken}`)
      .expect(200);

    expect(Array.isArray(horariosRes.body)).toBe(true);
    expect(horariosRes.body.length).toBeGreaterThan(0);
  });
});
