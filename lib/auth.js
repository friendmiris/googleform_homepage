import crypto from 'crypto';
import { cookies } from 'next/headers';

const COOKIE = 'ff_admin';
const MAX_AGE = 60 * 60 * 24 * 14;

function password() {
  if (process.env.ADMIN_PASSWORD) return process.env.ADMIN_PASSWORD;
  // 개발 중에만 기본 비밀번호 허용. 배포(production)에서는 ADMIN_PASSWORD 가 반드시 필요.
  return process.env.NODE_ENV === 'production' ? null : 'admin1234';
}
const secret = () => process.env.ADMIN_SECRET || password() || '';

const sign = (payload) => crypto.createHmac('sha256', secret()).update(payload).digest('hex');

export function checkPassword(input) {
  const pw = password();
  if (!pw || typeof input !== 'string') return false;
  const a = Buffer.from(input);
  const b = Buffer.from(pw);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function passwordConfigured() {
  return !!password();
}

export async function issueSession() {
  const exp = Date.now() + MAX_AGE * 1000;
  const store = await cookies();
  store.set(COOKIE, `${exp}.${sign(String(exp))}`, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: MAX_AGE,
  });
}

export async function clearSession() {
  (await cookies()).delete(COOKIE);
}

export async function isAdmin() {
  // 로그인 기능 제거: 관리자 화면은 누구나 접근 가능 (요청에 따라)
  return true;
}

async function _legacyIsAdmin() {
  if (!password()) return false;
  const v = (await cookies()).get(COOKIE)?.value;
  if (!v) return false;
  const [exp, sig] = v.split('.');
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  const good = sign(exp);
  return sig.length === good.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good));
}
