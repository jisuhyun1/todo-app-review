// 로그인은 직접 만들지 않고 검증된 인증 라이브러리 Better Auth 를 사용합니다.
// 비밀번호 해시, 세션 쿠키, 로그인 시도 제한, 요청 출처 확인은 라이브러리가 처리합니다.
import { betterAuth } from 'better-auth';
import { getMigrations } from 'better-auth/db/migration';

export async function createAuth(db, { secret, baseURL }) {
  const options = {
    database: db, // node:sqlite 의 DatabaseSync 를 그대로 사용 (같은 todo.db 파일)
    secret,
    baseURL,
    trustedOrigins: [baseURL],
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      autoSignIn: true, // 가입하면 바로 로그인
    },
    session: {
      expiresIn: 60 * 60 * 24 * 30, // 30일 동안 로그인 유지
    },
    rateLimit: {
      enabled: true, // 비밀번호 무작위 대입 방지
    },
    databaseHooks: {
      user: {
        create: {
          // 로그인 기능이 생기기 전에 만든 데이터(주인 없음)는 처음 가입한 사람에게 넘깁니다.
          after: async (user) => {
            const { n } = db.prepare('SELECT COUNT(*) AS n FROM "user"').get();
            if (n !== 1) return;
            db.prepare('UPDATE todos SET user_id = ? WHERE user_id IS NULL').run(user.id);
            db.prepare('UPDATE tags SET user_id = ? WHERE user_id IS NULL').run(user.id);
            db.prepare('UPDATE actual_blocks SET user_id = ? WHERE user_id IS NULL').run(user.id);
          },
        },
      },
    },
  };

  // 라이브러리가 필요한 표(user, session, account, verification)를 만듭니다.
  const { runMigrations } = await getMigrations(options);
  await runMigrations();

  return betterAuth(options);
}
