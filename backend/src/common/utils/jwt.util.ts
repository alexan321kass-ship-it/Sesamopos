import * as crypto from 'crypto';

export interface JwtPayload {
  sub: string;
  email: string;
  role: string;
  iat?: number;
  exp?: number;
}

const getJwtSecret = (): string => {
  return process.env.JWT_SECRET || 'sesamo-pos-jwt-secret-key-2026';
};

const base64UrlEncode = (input: string | Buffer): string => {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
};

const base64UrlDecode = (input: string): string => {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64').toString('utf8');
};

export const signJwt = (payload: Omit<JwtPayload, 'iat' | 'exp'>, expiresInSeconds = 86400): string => {
  const now = Math.floor(Date.now() / 1000);
  const fullPayload: JwtPayload = {
    ...payload,
    iat: now,
    exp: now + expiresInSeconds,
  };

  const headerPart = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payloadPart = base64UrlEncode(JSON.stringify(fullPayload));
  const data = `${headerPart}.${payloadPart}`;
  const signature = crypto
    .createHmac('sha256', getJwtSecret())
    .update(data)
    .digest();
  const signaturePart = base64UrlEncode(signature);

  return `${data}.${signaturePart}`;
};

export const verifyJwt = (token: string): JwtPayload | null => {
  try {
    if (!token || typeof token !== 'string') return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;

    const [headerPart, payloadPart, signaturePart] = parts;
    const data = `${headerPart}.${payloadPart}`;
    const expectedSig = base64UrlEncode(
      crypto.createHmac('sha256', getJwtSecret()).update(data).digest(),
    );

    const sigBuf = Buffer.from(signaturePart);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }

    const payload = JSON.parse(base64UrlDecode(payloadPart)) as JwtPayload;
    if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
};

export const extractBearerToken = (authHeader?: string): string | null => {
  if (!authHeader || typeof authHeader !== 'string') return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
};

export const resolveActorRole = (authHeader?: string, fallbackRole?: string): string | undefined => {
  const token = extractBearerToken(authHeader);
  if (token) {
    const verified = verifyJwt(token);
    if (verified?.role) return verified.role;
  }
  return fallbackRole;
};
