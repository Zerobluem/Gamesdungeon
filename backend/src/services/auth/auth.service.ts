import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';
import { UserPublic } from '../../models/user.model.js';
import { SessionRepository } from '../../repositories/session.repository.js';
import { toPublicUser, UserRepository } from '../../repositories/user.repository.js';
import { AppError } from '../../utils/app-error.js';

export interface AuthSessionResult {
  user: UserPublic;
  token: string;
  sessionId: string;
  csrfToken: string;
  expiresInMs: number;
}

function isUniqueConstraintError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const candidate = err as { code?: string; errno?: number; message?: string };
  return (
    candidate.code === 'ER_DUP_ENTRY' ||
    candidate.errno === 1062 ||
    /UNIQUE constraint failed/i.test(candidate.message ?? '')
  );
}

export function parseDurationMs(spec: string): number {
  const match = /^(\d+)\s*([smhd])$/.exec(spec.trim());
  if (!match) return 7 * 24 * 60 * 60 * 1000;
  const value = Number(match[1]);
  const unit = match[2];
  const multiplier =
    unit === 's' ? 1000 : unit === 'm' ? 60_000 : unit === 'h' ? 3_600_000 : 86_400_000;
  return value * multiplier;
}

export class AuthService {
  constructor(
    private readonly userRepo = new UserRepository(),
    private readonly sessionRepo = new SessionRepository()
  ) {}

  async register(input: {
    username: string;
    email: string;
    password: string;
  }): Promise<AuthSessionResult> {
    const existingEmail = await this.userRepo.findByEmail(input.email);
    if (existingEmail) {
      throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists.');
    }

    const existingUsername = await this.userRepo.findByUsername(input.username);
    if (existingUsername) {
      throw new AppError(409, 'USERNAME_EXISTS', 'This username is already taken.');
    }

    const passwordHash = await bcrypt.hash(input.password, 12);
    const created = await this.userRepo
      .create({
        username: input.username,
        email: input.email,
        passwordHash,
      })
      .catch((err: unknown) => {
        // The pre-checks above can race with a concurrent registration; the
        // database unique constraints are the source of truth.
        if (isUniqueConstraintError(err)) {
          throw new AppError(
            409,
            'ACCOUNT_EXISTS',
            'An account with this email or username already exists.'
          );
        }
        throw err;
      });

    return this.startSession(toPublicUser(created));
  }

  async login(input: { email: string; password: string }): Promise<AuthSessionResult> {
    const row = await this.userRepo.findByEmail(input.email);
    if (!row) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
    }

    const valid = await bcrypt.compare(input.password, row.password_hash);
    if (!valid) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
    }

    return this.startSession(toPublicUser(row));
  }

  async getMe(userId: string): Promise<UserPublic> {
    const row = await this.userRepo.findById(userId);
    if (!row) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User account not found.');
    }
    return toPublicUser(row);
  }

  async logout(sessionId: string | undefined): Promise<void> {
    if (sessionId) {
      await this.sessionRepo.revoke(sessionId);
    }
  }

  /** Invalidates every other session after a password change. */
  async revokeOtherSessions(userId: string, currentSessionId: string | undefined): Promise<number> {
    return this.sessionRepo.revokeAllForUser(userId, currentSessionId ?? null);
  }

  private async startSession(user: UserPublic): Promise<AuthSessionResult> {
    const expiresInMs = parseDurationMs(env.JWT_EXPIRES_IN);
    const sessionId = await this.sessionRepo.create(user.id, Date.now() + expiresInMs);
    const token = this.signAuthToken(user, sessionId);
    const csrfToken = crypto.randomBytes(32).toString('hex');
    return { user, token, sessionId, csrfToken, expiresInMs };
  }

  signAuthToken(user: { id: string; username: string; email: string }, sessionId: string): string {
    return jwt.sign(
      { id: user.id, username: user.username, email: user.email, sid: sessionId },
      env.JWT_SECRET,
      { expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'] }
    );
  }

  issueSteamStateToken(userId: string): string {
    return jwt.sign(
      {
        purpose: 'steam_openid_link',
        userId,
        nonce: crypto.randomBytes(16).toString('hex'),
      },
      env.JWT_SECRET,
      { expiresIn: '10m' }
    );
  }

  verifySteamStateToken(stateToken: string): { userId: string } {
    try {
      const payload = jwt.verify(stateToken, env.JWT_SECRET) as {
        purpose?: string;
        userId?: string;
      };
      if (payload.purpose !== 'steam_openid_link' || !payload.userId) {
        throw new AppError(400, 'INVALID_OAUTH_STATE', 'Invalid Steam authentication state.');
      }
      return { userId: payload.userId };
    } catch {
      throw new AppError(400, 'INVALID_OAUTH_STATE', 'Steam authentication state expired or invalid.');
    }
  }
}
