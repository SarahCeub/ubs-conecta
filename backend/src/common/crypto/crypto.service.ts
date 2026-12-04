import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';

@Injectable()
export class CryptoService {
  private readonly encryptionKey: Buffer;
  private readonly hashKey: Buffer;

  constructor(private readonly configService: ConfigService) {
    const encHex =
      this.configService.get<string>('DATA_ENCRYPTION_KEY') ??
      '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
    const hashHex =
      this.configService.get<string>('DATA_HASH_KEY') ??
      'fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210';

    this.encryptionKey = crypto.createHash('sha256').update(encHex).digest();
    this.hashKey = crypto.createHash('sha256').update(hashHex).digest();
  }

  hashPassword(password: string): string {
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(password, salt, 64).toString('hex');
    return `${salt}:${derived}`;
  }

  verifyPassword(password: string, storedHash: string): boolean {
    const [salt, expectedHex] = storedHash.split(':');
    if (!salt || !expectedHex) return false;
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  }

  hashLookup(value: string): string {
    const normalized = value.replace(/\D/g, '') || value;
    return crypto
      .createHmac('sha256', this.hashKey)
      .update(normalized)
      .digest('hex');
  }

  hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  encrypt(plaintext: string): string {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.encryptionKey, iv);
    const encrypted = Buffer.concat([
      cipher.update(plaintext, 'utf8'),
      cipher.final(),
    ]);
    const tag = cipher.getAuthTag();
    return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
  }

  decrypt(ciphertext: string): string {
    const [ivHex, tagHex, dataHex] = ciphertext.split(':');
    if (!ivHex || !tagHex || !dataHex) return '';
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      this.encryptionKey,
      Buffer.from(ivHex, 'hex'),
    );
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataHex, 'hex')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  }

  maskCpf(cpf: string): string {
    const digits = cpf.replace(/\D/g, '');
    if (digits.length !== 11) return '***.***.***-**';
    return `***.${digits.slice(3, 6)}.${digits.slice(6, 9)}-**`;
  }

  generateTotpSecret(): string {
    return crypto.randomBytes(20).toString('hex');
  }

  generateTotpCode(secretHex: string, timestampMs = Date.now()): string {
    const step = Math.floor(timestampMs / 30000);
    const counter = Buffer.alloc(8);
    counter.writeBigUInt64BE(BigInt(step));
    const hmac = crypto
      .createHmac('sha1', Buffer.from(secretHex, 'hex'))
      .update(counter)
      .digest();
    const offset = hmac[hmac.length - 1] & 0x0f;
    const code =
      ((hmac[offset] & 0x7f) << 24) |
      ((hmac[offset + 1] & 0xff) << 16) |
      ((hmac[offset + 2] & 0xff) << 8) |
      (hmac[offset + 3] & 0xff);
    return (code % 1_000_000).toString().padStart(6, '0');
  }

  verifyTotp(secretHex: string, token: string): boolean {
    const clean = token.trim();
    if (!/^\d{6}$/.test(clean)) return false;
    const now = Date.now();
    // Aceita janela de +/- 1 passo de 30s para tolerar deriva de relógio
    return [-30000, 0, 30000].some((delta) => {
      const expected = this.generateTotpCode(secretHex, now + delta);
      return crypto.timingSafeEqual(
        Buffer.from(clean),
        Buffer.from(expected),
      );
    });
  }
}
