import {
  Body,
  Controller,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Patch,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { IsArray, IsInt, IsOptional, IsString, Min } from 'class-validator';
import { Public, Roles } from '../../common/decorators/auth.decorators';
import { RolesGuard } from '../../common/guards/roles.guard';
import { PrismaService } from '../../prisma/prisma.service';

export class AtualizarUbsDto {
  @ApiPropertyOptional({ example: '07:00' })
  @IsOptional()
  @IsString()
  horarioAbertura?: string;

  @ApiPropertyOptional({ example: '19:00' })
  @IsOptional()
  @IsString()
  horarioFechamento?: string;

  @ApiPropertyOptional({ example: ['Medicina de Família', 'Enfermagem', 'Pediatria'] })
  @IsOptional()
  @IsArray()
  especialidades?: string[];

  @ApiPropertyOptional({ example: 6 })
  @IsOptional()
  @IsInt()
  @Min(1)
  consultorios?: number;
}

@Injectable()
export class UnidadesService {
  constructor(private readonly prisma: PrismaService) {}

  async listar() {
    const unidades = await this.prisma.ubs.findMany({
      where: { ativo: true },
      orderBy: { nome: 'asc' },
    });
    return unidades.map((u) => ({
      ...u,
      diasFuncionamento: JSON.parse(u.diasFuncionamento) as string[],
      especialidades: JSON.parse(u.especialidades) as string[],
    }));
  }

  async buscarPorId(id: string) {
    const ubs = await this.prisma.ubs.findUnique({
      where: { id },
      include: {
        microareas: { select: { id: true, codigo: true, nome: true } },
        profissionais: { where: { ativo: true } },
      },
    });
    if (!ubs) throw new NotFoundException('UBS não encontrada.');
    return {
      ...ubs,
      diasFuncionamento: JSON.parse(ubs.diasFuncionamento) as string[],
      especialidades: JSON.parse(ubs.especialidades) as string[],
    };
  }

  async atualizar(id: string, dto: AtualizarUbsDto) {
    await this.buscarPorId(id);
    const updated = await this.prisma.ubs.update({
      where: { id },
      data: {
        horarioAbertura: dto.horarioAbertura,
        horarioFechamento: dto.horarioFechamento,
        especialidades: dto.especialidades
          ? JSON.stringify(dto.especialidades)
          : undefined,
        consultorios: dto.consultorios,
      },
    });
    return {
      ...updated,
      diasFuncionamento: JSON.parse(updated.diasFuncionamento) as string[],
      especialidades: JSON.parse(updated.especialidades) as string[],
    };
  }
}

@ApiTags('Unidades e Funcionamento')
@Controller('unidades')
@UseGuards(RolesGuard)
export class UnidadesController {
  constructor(private readonly unidadesService: UnidadesService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Lista todas as UBS ativas e suas especialidades' })
  listar() {
    return this.unidadesService.listar();
  }

  @Public()
  @Get(':id')
  @ApiOperation({ summary: 'Detalhes da UBS, horários, microáreas e profissionais' })
  detalhes(@Param('id') id: string) {
    return this.unidadesService.buscarPorId(id);
  }

  @ApiBearerAuth()
  @Roles('COORDENACAO', 'GESTOR', 'ADMIN')
  @Patch(':id')
  @ApiOperation({ summary: 'Atualiza horário de funcionamento e especialidades da UBS' })
  atualizar(@Param('id') id: string, @Body() dto: AtualizarUbsDto) {
    return this.unidadesService.atualizar(id, dto);
  }
}

@Module({
  controllers: [UnidadesController],
  providers: [UnidadesService],
  exports: [UnidadesService],
})
export class UnidadesModule {}
