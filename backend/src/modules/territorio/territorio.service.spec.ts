import { PrismaService } from '../../prisma/prisma.service';
import { TerritorioService } from './territorio.module';

describe('TerritorioService (Geolocalização & Polígonos)', () => {
  const service = new TerritorioService({} as PrismaService);

  const poligonoAsaNorte: Array<[number, number]> = [
    [-47.898, -15.778],
    [-47.882, -15.778],
    [-47.882, -15.762],
    [-47.898, -15.762],
    [-47.898, -15.778],
  ];

  it('deve identificar ponto dentro do polígono da microárea', () => {
    expect(service.pointInPolygon(-47.889, -15.771, poligonoAsaNorte)).toBe(true);
  });

  it('deve identificar ponto fora do polígono da microárea', () => {
    expect(service.pointInPolygon(-47.92, -15.82, poligonoAsaNorte)).toBe(false);
  });

  it('deve calcular distância Haversine em metros com precisão coerente', () => {
    const dist = service.distanciaHaversineMetros(
      -15.771,
      -47.889,
      -15.7715,
      -47.8885,
    );
    expect(dist).toBeGreaterThan(20);
    expect(dist).toBeLessThan(150);
  });
});
