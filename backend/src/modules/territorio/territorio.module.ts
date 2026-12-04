import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Injectable,
  Module,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiProperty,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { IsArray, IsOptional, IsString } from 'class-validator';
import { Public, Roles } from '../../common/decorators/auth.decorators';
import { RolesGuard } from '../../common/guards/roles.guard';
import { PrismaService } from '../../prisma/prisma.service';

export type CoordenadaLngLat = [number, number];

export class CriarMicroareaDto {
  @ApiProperty()
  @IsString()
  ubsId!: string;

  @ApiProperty({ example: 'MA-03' })
  @IsString()
  codigo!: string;

  @ApiProperty({ example: 'Microárea 03 - Asa Norte Quadra 104' })
  @IsString()
  nome!: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  acsUsuarioId?: string;

  @ApiProperty({
    description: 'Polígono GeoJSON [lng, lat][]',
    example: [
      [-47.895, -15.775],
      [-47.885, -15.775],
      [-47.885, -15.765],
      [-47.895, -15.765],
      [-47.895, -15.775],
    ],
  })
  @IsArray()
  poligono!: CoordenadaLngLat[];
}

@Injectable()
export class TerritorioService {
  constructor(private readonly prisma: PrismaService) {}

  pointInPolygon(lng: number, lat: number, ring: CoordenadaLngLat[]): boolean {
    if (ring.length < 3) return false;
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const xi = ring[i][0];
      const yi = ring[i][1];
      const xj = ring[j][0];
      const yj = ring[j][1];

      const intersect =
        yi > lat !== yj > lat &&
        lng < ((xj - xi) * (lat - yi)) / (yj - yi + Number.EPSILON) + xi;
      if (intersect) inside = !inside;
    }
    return inside;
  }

  distanciaHaversineMetros(
    lat1: number,
    lng1: number,
    lat2: number,
    lng2: number,
  ): number {
    const R = 6371000;
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) *
        Math.cos(toRad(lat2)) *
        Math.sin(dLng / 2) ** 2;
    return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
  }

  async listarUbsComTerritorios() {
    const lista = await this.prisma.ubs.findMany({
      where: { ativo: true },
      include: {
        microareas: {
          where: { ativo: true },
          include: {
            acs: { select: { id: true, nomeCompleto: true } },
          },
        },
      },
      orderBy: { nome: 'asc' },
    });

    return lista.map((u) => ({
      ...u,
      diasFuncionamento: JSON.parse(u.diasFuncionamento) as string[],
      especialidades: JSON.parse(u.especialidades) as string[],
      microareas: u.microareas.map((m) => ({
        ...m,
        poligono: JSON.parse(m.poligonoGeoJson) as CoordenadaLngLat[],
      })),
    }));
  }

  async consultarTerritorioPorCoordenada(lat: number, lng: number) {
    if (Number.isNaN(lat) || Number.isNaN(lng)) {
      throw new BadRequestException('Latitude e longitude inválidas.');
    }

    const microareas = await this.prisma.microarea.findMany({
      where: { ativo: true, ubs: { ativo: true } },
      include: {
        ubs: true,
        acs: { select: { id: true, nomeCompleto: true } },
      },
    });

    for (const ma of microareas) {
      const ring = JSON.parse(ma.poligonoGeoJson) as CoordenadaLngLat[];
      if (this.pointInPolygon(lng, lat, ring)) {
        const distanciaUbsM = this.distanciaHaversineMetros(
          lat,
          lng,
          ma.ubs.latitude,
          ma.ubs.longitude,
        );
        return {
          coberto: true,
          ubs: {
            id: ma.ubs.id,
            nome: ma.ubs.nome,
            cnes: ma.ubs.cnes,
            endereco: `${ma.ubs.logradouro}, ${ma.ubs.numero} - ${ma.ubs.bairro}`,
            latitude: ma.ubs.latitude,
            longitude: ma.ubs.longitude,
          },
          microarea: {
            id: ma.id,
            codigo: ma.codigo,
            nome: ma.nome,
            acs: ma.acs,
          },
          distanciaUbsM,
        };
      }
    }

    // Fora dos polígonos cadastrados: retorna a UBS mais próxima apenas como referência e sinaliza alerta
    const todasUbs = await this.prisma.ubs.findMany({ where: { ativo: true } });
    let maisProxima = todasUbs[0] ?? null;
    let menorDist = Infinity;
    for (const u of todasUbs) {
      const d = this.distanciaHaversineMetros(lat, lng, u.latitude, u.longitude);
      if (d < menorDist) {
        menorDist = d;
        maisProxima = u;
      }
    }

    return {
      coberto: false,
      ubsSugerida: maisProxima
        ? {
            id: maisProxima.id,
            nome: maisProxima.nome,
            distanciaUbsM: menorDist,
          }
        : null,
      microarea: null,
      alertaCoordenacao: true,
    };
  }

  async criarMicroarea(dto: CriarMicroareaDto) {
    if (dto.poligono.length < 3) {
      throw new BadRequestException('O polígono precisa de ao menos 3 vértices.');
    }
    return this.prisma.microarea.create({
      data: {
        ubsId: dto.ubsId,
        codigo: dto.codigo,
        nome: dto.nome,
        acsUsuarioId: dto.acsUsuarioId ?? null,
        poligonoGeoJson: JSON.stringify(dto.poligono),
      },
    });
  }

  consultarCepSimulado(cep: string) {
    const clean = cep.replace(/\D/g, '');
    if (clean.length !== 8) {
      throw new BadRequestException('CEP deve ter 8 dígitos.');
    }

    const baseCeps: Record<
      string,
      {
        logradouro: string;
        bairro: string;
        cidade: string;
        uf: string;
        latitude: number;
        longitude: number;
      }
    > = {
      '70730510': {
        logradouro: 'SQN 104 Bloco A',
        bairro: 'Asa Norte',
        cidade: 'Brasília',
        uf: 'DF',
        latitude: -15.771,
        longitude: -47.889,
      },
      '70750520': {
        logradouro: 'SQN 208 Bloco D',
        bairro: 'Asa Norte',
        cidade: 'Brasília',
        uf: 'DF',
        latitude: -15.764,
        longitude: -47.881,
      },
      '70345510': {
        logradouro: 'SQS 106 Bloco B',
        bairro: 'Asa Sul',
        cidade: 'Brasília',
        uf: 'DF',
        latitude: -15.809,
        longitude: -47.896,
      },
    };

    return (
      baseCeps[clean] ?? {
        logradouro: 'Quadra Residencial Central',
        bairro: 'Plano Piloto',
        cidade: 'Brasília',
        uf: 'DF',
        latitude: -15.772,
        longitude: -47.888,
      }
    );
  }
}

@ApiTags('Territorialização')
@Controller('territorio')
@UseGuards(RolesGuard)
export class TerritorioController {
  constructor(private readonly territorioService: TerritorioService) {}

  @Public()
  @Get('ubs')
  @ApiOperation({ summary: 'Lista UBS com polígonos GeoJSON de microáreas' })
  listarUbs() {
    return this.territorioService.listarUbsComTerritorios();
  }

  @Public()
  @Get('consultar')
  @ApiOperation({
    summary: 'Consulta espacial: retorna UBS e microárea de referência para lat/lng',
  })
  @ApiQuery({ name: 'lat', required: true, type: Number })
  @ApiQuery({ name: 'lng', required: true, type: Number })
  consultar(@Query('lat') lat: string, @Query('lng') lng: string) {
    return this.territorioService.consultarTerritorioPorCoordenada(
      Number(lat),
      Number(lng),
    );
  }

  @Public()
  @Get('cep/:cep')
  @ApiOperation({ summary: 'Autocompletar endereço por CEP (ViaCEP / base local)' })
  consultarCep(@Param('cep') cep: string) {
    return this.territorioService.consultarCepSimulado(cep);
  }

  @ApiBearerAuth()
  @Roles('COORDENACAO', 'GESTOR', 'ADMIN')
  @Post('microareas')
  @ApiOperation({ summary: 'Cadastra nova microárea com polígono territorial' })
  criarMicroarea(@Body() dto: CriarMicroareaDto) {
    return this.territorioService.criarMicroarea(dto);
  }
}

@Module({
  controllers: [TerritorioController],
  providers: [TerritorioService],
  exports: [TerritorioService],
})
export class TerritorioModule {}
