import { ConfigService } from '@nestjs/config';
import { CryptoService } from './crypto.service';

describe('CryptoService (LGPD & Segurança)', () => {
  const config = new ConfigService({
    DATA_ENCRYPTION_KEY:
      '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
    DATA_HASH_KEY:
      'fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210',
  });
  const service = new CryptoService(config);

  it('deve gerar hash de senha seguro e validar corretamente', () => {
    const hash = service.hashPassword('SenhaForte@2026');
    expect(hash).toContain(':');
    expect(service.verifyPassword('SenhaForte@2026', hash)).toBe(true);
    expect(service.verifyPassword('SenhaErrada', hash)).toBe(false);
  });

  it('deve cifrar e decifrar CPF em AES-256-GCM sem vazar texto plano', () => {
    const cpf = '12345678909';
    const cifrado = service.encrypt(cpf);
    expect(cifrado).not.toContain(cpf);
    expect(service.decrypt(cifrado)).toBe(cpf);
    expect(service.maskCpf(cpf)).toBe('***.456.789-**');
  });

  it('deve gerar e validar TOTP de 6 dígitos para 2FA de equipe', () => {
    const secret = service.generateTotpSecret();
    const codigo = service.generateTotpCode(secret);
    expect(codigo).toMatch(/^\d{6}$/);
    expect(service.verifyTotp(secret, codigo)).toBe(true);
    expect(service.verifyTotp(secret, '000000')).toBe(false);
  });
});
