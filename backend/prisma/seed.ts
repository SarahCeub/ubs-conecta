import { PrismaClient } from '@prisma/client';
import * as crypto from 'crypto';

const prisma = new PrismaClient();

const encHex =
  process.env.DATA_ENCRYPTION_KEY ??
  '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
const hashHex =
  process.env.DATA_HASH_KEY ??
  'fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210';

const encKey = crypto.createHash('sha256').update(encHex).digest();
const hashKey = crypto.createHash('sha256').update(hashHex).digest();

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function hashLookup(value: string): string {
  const normalized = value.replace(/\D/g, '') || value;
  return crypto.createHmac('sha256', hashKey).update(normalized).digest('hex');
}

function encrypt(plaintext: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', encKey, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

async function main() {
  console.log('Iniciando seed UBS Conecta...');

  const existingUbs = await prisma.ubs.count();
  if (existingUbs > 0) {
    console.log('Base já populada. Seed ignorado.');
    return;
  }

  // 1. UBSs (Asa Norte & Asa Sul — Brasília/DF para demonstração territorial realista)
  const ubsAsaNorte = await prisma.ubs.create({
    data: {
      cnes: '2649527',
      nome: 'UBS 01 Asa Norte',
      cep: '70730510',
      logradouro: 'EQN 104/105 Área Especial',
      numero: 'S/N',
      bairro: 'Asa Norte',
      cidade: 'Brasília',
      uf: 'DF',
      latitude: -15.7715,
      longitude: -47.8885,
      telefone: '(61) 3340-1001',
      horarioAbertura: '07:00',
      horarioFechamento: '19:00',
      diasFuncionamento: JSON.stringify(['SEG', 'TER', 'QUA', 'QUI', 'SEX']),
      especialidades: JSON.stringify([
        'Medicina de Família',
        'Enfermagem',
        'Pediatria',
        'Ginecologia',
        'Odontologia',
      ]),
      consultorios: 8,
    },
  });

  const ubsAsaSul = await prisma.ubs.create({
    data: {
      cnes: '2649535',
      nome: 'UBS 02 Asa Sul',
      cep: '70345510',
      logradouro: 'EQS 106/107 Área Especial',
      numero: 'S/N',
      bairro: 'Asa Sul',
      cidade: 'Brasília',
      uf: 'DF',
      latitude: -15.8095,
      longitude: -47.8965,
      telefone: '(61) 3340-2002',
      horarioAbertura: '07:00',
      horarioFechamento: '18:00',
      diasFuncionamento: JSON.stringify(['SEG', 'TER', 'QUA', 'QUI', 'SEX']),
      especialidades: JSON.stringify([
        'Medicina de Família',
        'Enfermagem',
        'Odontologia',
      ]),
      consultorios: 6,
    },
  });

  // 2. Equipe da UBS e Gestor
  const acsNorte = await prisma.usuario.create({
    data: {
      email: 'acs.norte@ubsconecta.gov.br',
      cpfHash: hashLookup('11122233344'),
      cpfEncrypted: encrypt('11122233344'),
      senhaHash: hashPassword('UbsEquipe@2026'),
      nomeCompleto: 'Carlos Eduardo (ACS Microárea 01)',
      perfil: 'ACS',
      nivelGovBr: 'OURO',
      ubsId: ubsAsaNorte.id,
    },
  });

  await prisma.usuario.create({
    data: {
      email: 'coordenacao.norte@ubsconecta.gov.br',
      cpfHash: hashLookup('22233344455'),
      cpfEncrypted: encrypt('22233344455'),
      senhaHash: hashPassword('UbsEquipe@2026'),
      nomeCompleto: 'Dra. Helena Martins (Coordenação UBS)',
      perfil: 'COORDENACAO',
      nivelGovBr: 'OURO',
      ubsId: ubsAsaNorte.id,
    },
  });

  await prisma.usuario.create({
    data: {
      email: 'gestor@saude.gov.br',
      cpfHash: hashLookup('33344455566'),
      cpfEncrypted: encrypt('33344455566'),
      senhaHash: hashPassword('UbsEquipe@2026'),
      nomeCompleto: 'Roberto Alencar (Gestor Secretaria)',
      perfil: 'GESTOR',
      nivelGovBr: 'OURO',
    },
  });

  // 3. Microáreas GeoJSON (polígonos reais ao redor das coordenadas das UBSs)
  const ma01 = await prisma.microarea.create({
    data: {
      ubsId: ubsAsaNorte.id,
      codigo: 'MA-01',
      nome: 'Microárea 01 — SQN 104/105',
      acsUsuarioId: acsNorte.id,
      poligonoGeoJson: JSON.stringify([
        [-47.898, -15.778],
        [-47.882, -15.778],
        [-47.882, -15.762],
        [-47.898, -15.762],
        [-47.898, -15.778],
      ]),
    },
  });

  await prisma.usuario.update({
    where: { id: acsNorte.id },
    data: { microareaId: ma01.id },
  });

  await prisma.microarea.create({
    data: {
      ubsId: ubsAsaNorte.id,
      codigo: 'MA-02',
      nome: 'Microárea 02 — SQN 206/208',
      acsUsuarioId: acsNorte.id,
      poligonoGeoJson: JSON.stringify([
        [-47.882, -15.778],
        [-47.870, -15.778],
        [-47.870, -15.758],
        [-47.882, -15.758],
        [-47.882, -15.778],
      ]),
    },
  });

  await prisma.microarea.create({
    data: {
      ubsId: ubsAsaSul.id,
      codigo: 'MA-S01',
      nome: 'Microárea Sul 01 — SQS 106/107',
      poligonoGeoJson: JSON.stringify([
        [-47.905, -15.818],
        [-47.888, -15.818],
        [-47.888, -15.800],
        [-47.905, -15.800],
        [-47.905, -15.818],
      ]),
    },
  });

  // 4. Profissionais de Saúde & Escalas (Seg a Sex)
  const medUser = await prisma.usuario.create({
    data: {
      email: 'dra.camila@ubsconecta.gov.br',
      cpfHash: hashLookup('44455566677'),
      cpfEncrypted: encrypt('44455566677'),
      senhaHash: hashPassword('UbsEquipe@2026'),
      nomeCompleto: 'Dra. Camila Ferraz',
      perfil: 'PROFISSIONAL',
      nivelGovBr: 'OURO',
      ubsId: ubsAsaNorte.id,
    },
  });

  const enfUser = await prisma.usuario.create({
    data: {
      email: 'enf.bruno@ubsconecta.gov.br',
      cpfHash: hashLookup('55566677788'),
      cpfEncrypted: encrypt('55566677788'),
      senhaHash: hashPassword('UbsEquipe@2026'),
      nomeCompleto: 'Enf. Bruno Tavares',
      perfil: 'PROFISSIONAL',
      nivelGovBr: 'OURO',
      ubsId: ubsAsaNorte.id,
    },
  });

  const profMed = await prisma.profissional.create({
    data: {
      usuarioId: medUser.id,
      ubsId: ubsAsaNorte.id,
      nomeCompleto: 'Dra. Camila Ferraz',
      conselho: 'CRM',
      registroConselho: 'DF-18492',
      especialidade: 'Medicina de Família',
    },
  });

  const profEnf = await prisma.profissional.create({
    data: {
      usuarioId: enfUser.id,
      ubsId: ubsAsaNorte.id,
      nomeCompleto: 'Enf. Bruno Tavares',
      conselho: 'COREN',
      registroConselho: 'DF-40219',
      especialidade: 'Enfermagem',
    },
  });

  for (const dia of [1, 2, 3, 4, 5]) {
    await prisma.escalaAgenda.create({
      data: {
        profissionalId: profMed.id,
        ubsId: ubsAsaNorte.id,
        diaSemana: dia,
        horaInicio: '08:00',
        horaFim: '12:00',
        duracaoMinutos: 30,
        tipoAtendimento: 'CONSULTA_PROGRAMADA',
      },
    });
    await prisma.escalaAgenda.create({
      data: {
        profissionalId: profEnf.id,
        ubsId: ubsAsaNorte.id,
        diaSemana: dia,
        horaInicio: '14:00',
        horaFim: '17:00',
        duracaoMinutos: 30,
        tipoAtendimento: 'ACOLHIMENTO_ENFERMAGEM',
      },
    });
  }

  // 5. Cidadão de demonstração já vinculado + solicitação exemplo
  const cidadaoUser = await prisma.usuario.create({
    data: {
      email: 'maria.cidada@exemplo.com',
      cpfHash: hashLookup('12345678909'),
      cpfEncrypted: encrypt('12345678909'),
      senhaHash: hashPassword('Cidadao@2026'),
      nomeCompleto: 'Maria da Silva Souza',
      perfil: 'CIDADAO',
      nivelGovBr: 'PRATA',
    },
  });

  const cidadao = await prisma.cidadao.create({
    data: {
      usuarioId: cidadaoUser.id,
      cnsEncrypted: encrypt('701234567890123'),
      cnsHash: hashLookup('701234567890123'),
      telefoneEncrypted: encrypt('61999990001'),
      dataNascimento: '1989-04-12',
      nomeMae: 'Josefa da Silva',
      cep: '70730510',
      logradouro: 'SQN 104 Bloco A',
      numero: '204',
      bairro: 'Asa Norte',
      cidade: 'Brasília',
      uf: 'DF',
      latitude: -15.771,
      longitude: -47.889,
      sexo: 'FEMININO',
      alergias: 'Dipirona',
      condicoesCronicas: 'Asma leve intermitente',
      medicamentosEmUso: 'Salbutamol spray 100 mcg, se necessário',
      observacoesClinicas:
        'Acompanhamento de asma. Última crise há 4 meses. Vacinação em dia.',
      consentimentoLgpdEm: new Date(),
    },
  });

  const pedro = await prisma.dependente.create({
    data: {
      cidadaoResponsavelId: cidadao.id,
      nomeCompleto: 'Pedro Henrique Souza',
      dataNascimento: '2019-08-22',
      parentesco: 'FILHO',
    },
  });

  await prisma.vinculo.create({
    data: {
      cidadaoId: cidadao.id,
      ubsId: ubsAsaNorte.id,
      microareaId: ma01.id,
      status: 'ATIVO',
    },
  });

  await prisma.solicitacaoValidacao.create({
    data: {
      protocolo: 'UBS-2026-100001',
      tipo: 'VINCULO_INICIAL',
      cidadaoId: cidadao.id,
      ubsDestinoId: ubsAsaNorte.id,
      microareaSugeridaId: ma01.id,
      status: 'APROVADA',
      cepInformado: '70730510',
      enderecoInformado: 'SQN 104 Bloco A, 204 - Asa Norte',
      latitude: -15.771,
      longitude: -47.889,
      comprovanteNome: 'conta_caesb_out2026.pdf',
      comprovanteUrl: 'https://storage.local/comprovantes/conta_caesb_out2026.pdf',
      distanciaGeocodificadaM: 0,
      dentroDoTerritorio: true,
      alertaCoordenacao: false,
      justificativaParecer: 'Endereço confirmado dentro da Microárea 01.',
      analisadoPorId: acsNorte.id,
    },
  });

  // 6. Segundo cidadão com solicitação pendente de análise para o Painel da UBS
  const joaoUser = await prisma.usuario.create({
    data: {
      email: 'joao.santos@exemplo.com',
      cpfHash: hashLookup('98765432100'),
      cpfEncrypted: encrypt('98765432100'),
      senhaHash: hashPassword('Cidadao@2026'),
      nomeCompleto: 'João Pereira dos Santos',
      perfil: 'CIDADAO',
      nivelGovBr: 'BRONZE',
    },
  });

  const joaoCidadao = await prisma.cidadao.create({
    data: {
      usuarioId: joaoUser.id,
      telefoneEncrypted: encrypt('61988887777'),
      cep: '70730510',
      logradouro: 'SQN 105 Bloco C',
      numero: '108',
      bairro: 'Asa Norte',
      cidade: 'Brasília',
      uf: 'DF',
      latitude: -15.768,
      longitude: -47.886,
      consentimentoLgpdEm: new Date(),
    },
  });

  await prisma.solicitacaoValidacao.create({
    data: {
      protocolo: 'UBS-2026-100002',
      tipo: 'VINCULO_INICIAL',
      cidadaoId: joaoCidadao.id,
      ubsDestinoId: ubsAsaNorte.id,
      microareaSugeridaId: ma01.id,
      status: 'EM_ANALISE',
      cepInformado: '70730510',
      enderecoInformado: 'SQN 105 Bloco C, 108 - Asa Norte',
      latitude: -15.768,
      longitude: -47.886,
      comprovanteNome: 'fatura_energia_nov2026.pdf',
      comprovanteUrl: 'https://storage.local/comprovantes/fatura_energia_nov2026.pdf',
      documentoFotoUrl: 'https://storage.local/docs/cnh_joao.jpg',
      distanciaGeocodificadaM: 420,
      dentroDoTerritorio: true,
      alertaCoordenacao: false,
    },
  });

  // 7. Pacientes da Dra. Camila (com resumo clínico) e agenda médica de demonstração
  const pacientesDemo = [
    {
      email: 'antonio.lima@exemplo.com', cpf: '23456789012', nome: 'Antônio Carlos Lima',
      nascimento: '1956-02-03', sexo: 'MASCULINO', telefone: '61991110002', cns: '702345678901234',
      endereco: 'SQN 104 Bloco F, 101', lat: -15.772, lng: -47.892,
      alergias: null,
      condicoes: 'Hipertensão arterial; Diabetes mellitus tipo 2',
      medicamentos: 'Losartana 50 mg 2x/dia; Metformina 850 mg 2x/dia',
      obs: 'Glicemia de jejum 148 mg/dL no último exame. Reforçar dieta e atividade física.',
    },
    {
      email: 'fernanda.rocha@exemplo.com', cpf: '34567890123', nome: 'Fernanda Rocha Alves',
      nascimento: '1997-09-18', sexo: 'FEMININO', telefone: '61992220003', cns: '703456789012345',
      endereco: 'SQN 105 Bloco B, 302', lat: -15.769, lng: -47.887,
      alergias: 'Penicilina',
      condicoes: 'Gestante — 24 semanas (pré-natal de risco habitual)',
      medicamentos: 'Sulfato ferroso 40 mg/dia; Ácido fólico 5 mg/dia',
      obs: 'G1P0. Ultrassom morfológico sem alterações. Próximo exame: TOTG.',
    },
    {
      email: 'jose.nascimento@exemplo.com', cpf: '45678901234', nome: 'José Ribamar Nascimento',
      nascimento: '1948-11-27', sexo: 'MASCULINO', telefone: '61993330004', cns: '704567890123456',
      endereco: 'SQN 104 Bloco C, 506', lat: -15.774, lng: -47.890,
      alergias: 'AAS; Frutos do mar',
      condicoes: 'DPOC; Insuficiência cardíaca leve',
      medicamentos: 'Formoterol + budesonida inalatório; Furosemida 40 mg/dia',
      obs: 'Ex-tabagista (40 maços-ano). Usa oxigênio domiciliar à noite.',
    },
    {
      email: 'luciana.prado@exemplo.com', cpf: '56789012345', nome: 'Luciana Prado Mendes',
      nascimento: '1979-06-09', sexo: 'FEMININO', telefone: '61994440005', cns: '705678901234567',
      endereco: 'SQN 105 Bloco H, 210', lat: -15.767, lng: -47.885,
      alergias: null,
      condicoes: 'Hipotireoidismo; Ansiedade',
      medicamentos: 'Levotiroxina 75 mcg em jejum; Sertralina 50 mg/dia',
      obs: 'TSH controlado no último exame. Acompanhamento conjunto com o CAPS.',
    },
    {
      email: 'rafael.costa@exemplo.com', cpf: '67890123456', nome: 'Rafael Costa Ribeiro',
      nascimento: '2004-01-30', sexo: 'MASCULINO', telefone: '61995550006', cns: '706789012345678',
      endereco: 'SQN 104 Bloco J, 403', lat: -15.770, lng: -47.893,
      alergias: 'Látex',
      condicoes: null,
      medicamentos: null,
      obs: 'Sem doenças crônicas. Pratica futebol 3x por semana.',
    },
    {
      email: 'teresa.gomes@exemplo.com', cpf: '78901234567', nome: 'Teresa Gomes da Cruz',
      nascimento: '1963-04-15', sexo: 'FEMININO', telefone: '61996660007', cns: '707890123456789',
      endereco: 'SQN 105 Bloco E, 104', lat: -15.766, lng: -47.888,
      alergias: 'Sulfa',
      condicoes: 'Osteoartrose de joelhos; Dislipidemia',
      medicamentos: 'Sinvastatina 20 mg/noite; Paracetamol 750 mg se dor',
      obs: 'Encaminhada para fisioterapia. Mamografia de rastreamento pendente.',
    },
  ];

  const pacientesIds: string[] = [];
  for (const p of pacientesDemo) {
    const u = await prisma.usuario.create({
      data: {
        email: p.email,
        cpfHash: hashLookup(p.cpf),
        cpfEncrypted: encrypt(p.cpf),
        senhaHash: hashPassword('Cidadao@2026'),
        nomeCompleto: p.nome,
        perfil: 'CIDADAO',
        nivelGovBr: 'PRATA',
      },
    });
    const c = await prisma.cidadao.create({
      data: {
        usuarioId: u.id,
        cnsEncrypted: encrypt(p.cns),
        cnsHash: hashLookup(p.cns),
        telefoneEncrypted: encrypt(p.telefone),
        dataNascimento: p.nascimento,
        sexo: p.sexo,
        cep: '70730510',
        logradouro: p.endereco,
        bairro: 'Asa Norte',
        cidade: 'Brasília',
        uf: 'DF',
        latitude: p.lat,
        longitude: p.lng,
        alergias: p.alergias,
        condicoesCronicas: p.condicoes,
        medicamentosEmUso: p.medicamentos,
        observacoesClinicas: p.obs,
        consentimentoLgpdEm: new Date(),
      },
    });
    await prisma.vinculo.create({
      data: { cidadaoId: c.id, ubsId: ubsAsaNorte.id, microareaId: ma01.id, status: 'ATIVO' },
    });
    pacientesIds.push(c.id);
  }

  // Datas no padrão do sistema: horário local de Brasília gravado como UTC "de parede"
  const hojeBrasilia = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
  }).format(new Date());
  const base = new Date(`${hojeBrasilia}T00:00:00.000Z`);
  const diaIso = (offset: number) =>
    new Date(base.getTime() + offset * 86400000).toISOString().slice(0, 10);

  const motivos = [
    'Retorno — avaliação de exames laboratoriais',
    'Renovação de receita de uso contínuo',
    'Consulta de pré-natal',
    'Dor lombar há 2 semanas',
    'Tosse e falta de ar há 5 dias',
    'Acompanhamento de hipertensão',
    'Check-up anual',
    'Dor no joelho ao subir escadas',
    'Avaliação de resultado de TSH',
  ];
  const motivoPorPaciente: Record<number, number[]> = {
    0: [0, 1, 5], 1: [2], 2: [4, 1], 3: [8, 1], 4: [6, 3], 5: [7, 0],
  };
  const anotacoesPassadas = [
    'PA 138/86 mmHg. Mantida medicação. Solicitados exames de rotina. Retorno em 30 dias.',
    'Paciente estável, sem queixas novas. Receita renovada por 90 dias.',
    'Exame físico sem alterações. Orientações gerais e retorno conforme necessidade.',
  ];
  const horarios = ['08:00', '08:30', '09:00', '09:30', '10:00', '10:30', '11:00', '11:30'];

  let contador = 0;
  for (let offset = -14; offset <= 60; offset++) {
    const dia = diaIso(offset);
    const diaSemana = new Date(`${dia}T00:00:00.000Z`).getUTCDay();
    if (diaSemana === 0 || diaSemana === 6) continue;

    // 5 consultas por manhã (3 horários ficam livres para agendamento pelo cidadão)
    const usados = horarios.filter((_, i) => (i + offset) % 8 !== 3 && (i + offset) % 8 !== 6 && (i + offset) % 8 !== 7);
    for (const [i, hora] of usados.slice(0, 5).entries()) {
      const idx = (contador + i) % pacientesIds.length;
      const opcoes = motivoPorPaciente[idx];
      const inicio = new Date(`${dia}T${hora}:00.000Z`);
      const passado = offset < 0;
      const status = passado ? ((contador + i) % 9 === 4 ? 'FALTA' : 'REALIZADA') : 'CONFIRMADA';
      await prisma.agendamento.create({
        data: {
          cidadaoId: pacientesIds[idx],
          ubsId: ubsAsaNorte.id,
          profissionalId: profMed.id,
          especialidade: profMed.especialidade,
          dataHoraInicio: inicio,
          dataHoraFim: new Date(inicio.getTime() + 30 * 60000),
          slotTrava: `${profMed.id}_${inicio.toISOString()}`,
          status,
          observacoes: motivos[opcoes[(offset + 20) % opcoes.length]],
          anotacaoAtendimento:
            status === 'REALIZADA' ? anotacoesPassadas[(contador + i) % anotacoesPassadas.length] : null,
          atendidoEm: status === 'REALIZADA' ? new Date(inicio.getTime() + 25 * 60000) : null,
          criadoPorId: cidadaoUser.id,
        },
      });
    }
    contador += 5;
  }

  // Maria e o filho Pedro também estão na agenda do próximo dia útil (a partir de hoje)
  let offsetMaria = 0;
  while ([0, 6].includes(new Date(`${diaIso(offsetMaria)}T00:00:00.000Z`).getUTCDay())) offsetMaria++;
  const diaMaria = diaIso(offsetMaria);
  const livres = horarios.filter((_, i) => [3, 6, 7].includes((i + offsetMaria) % 8));
  for (const [i, extra] of [
    { dependenteId: null, motivo: 'Crise de asma leve no fim de semana; avaliar ajuste do tratamento' },
    { dependenteId: pedro.id, motivo: 'Febre baixa e dor de garganta há 2 dias' },
  ].entries()) {
    const inicio = new Date(`${diaMaria}T${livres[i]}:00.000Z`);
    await prisma.agendamento.create({
      data: {
        cidadaoId: cidadao.id,
        dependenteId: extra.dependenteId,
        ubsId: ubsAsaNorte.id,
        profissionalId: profMed.id,
        especialidade: profMed.especialidade,
        dataHoraInicio: inicio,
        dataHoraFim: new Date(inicio.getTime() + 30 * 60000),
        slotTrava: `${profMed.id}_${inicio.toISOString()}`,
        status: 'CONFIRMADA',
        observacoes: extra.motivo,
        criadoPorId: cidadaoUser.id,
      },
    });
  }

  console.log('Seed concluído com sucesso!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
