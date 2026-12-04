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
      consentimentoLgpdEm: new Date(),
    },
  });

  await prisma.dependente.create({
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
