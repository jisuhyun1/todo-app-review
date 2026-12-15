// Supabase 연결은 백엔드(server/)에서만 합니다. 화면 코드는 /api 만 호출합니다.
// - 쓰는 키: publishable(anon) 키 하나. RLS 를 우회하는 secret(service_role) 키는 쓰지 않습니다.
// - DB 호출은 항상 "로그인한 사용자의 토큰"을 붙여서 하므로 Supabase 의 RLS 가 그대로 적용됩니다.
import { createClient } from '@supabase/supabase-js';

const NO_SESSION = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };

function decodeJwtPayload(token) {
  try {
    return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

export function checkKey(key) {
  if (!key) return '.env 에 SUPABASE_PUBLISHABLE_KEY 를 넣어 주세요.';
  if (key.startsWith('sb_secret_')) return 'secret 키는 RLS 를 우회하므로 쓰지 않아요. publishable 키(sb_publishable_...)를 넣어 주세요.';
  if (key.startsWith('eyJ') && decodeJwtPayload(key)?.role === 'service_role')
    return 'service_role 키는 RLS 를 우회하므로 쓰지 않아요. anon 키 또는 publishable 키를 넣어 주세요.';
  return null;
}

export function createSupabase({ url, key }) {
  // 로그인·회원가입·토큰 갱신용 (사용자 데이터 표는 이 클라이언트로 읽지 않음)
  const authClient = createClient(url, key, { auth: NO_SESSION });

  // 로그인한 사용자의 토큰으로 DB 를 부르는 클라이언트 → RLS 적용
  const forUser = (accessToken) =>
    createClient(url, key, {
      auth: NO_SESSION,
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
    });

  // 토큰 확인 결과를 잠깐 기억해 매 요청마다 Supabase 에 묻지 않도록 함
  const verified = new Map();
  async function verify(accessToken) {
    const hit = verified.get(accessToken);
    if (hit && hit.until > Date.now()) return hit.user;
    const { data, error } = await authClient.auth.getUser(accessToken);
    if (error || !data?.user) return null;
    if (verified.size > 500) verified.clear();
    verified.set(accessToken, { user: data.user, until: Date.now() + 60_000 });
    return data.user;
  }

  // 같은 refresh 토큰으로 동시에 여러 번 갱신하지 않도록 묶음
  const refreshing = new Map();
  function refresh(refreshToken) {
    if (!refreshing.has(refreshToken)) {
      const p = authClient.auth
        .refreshSession({ refresh_token: refreshToken })
        .then(({ data, error }) => (error || !data?.session ? null : data.session))
        .finally(() => setTimeout(() => refreshing.delete(refreshToken), 10_000));
      refreshing.set(refreshToken, p);
    }
    return refreshing.get(refreshToken);
  }

  const expiresSoon = (accessToken) => {
    const exp = decodeJwtPayload(accessToken)?.exp;
    return !exp || exp * 1000 < Date.now() + 60_000;
  };

  return { authClient, forUser, verify, refresh, expiresSoon };
}
