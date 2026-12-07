import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';
import { UserPublic } from '../../models/user.model.js';
import { toPublicUser, UserRepository } from '../../repositories/user.repository.js';
import { AppError } from '../../utils/app-error.js';

function isUniqueConstraintError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const candidate = err as { code?: string; errno?: number; message?: string };
  return (
    candidate.code === 'ER_DUP_ENTRY' ||
    candidate.errno === 1062 ||
    /UNIQUE constraint failed/i.test(candidate.message ?? '')
  );
}

export class AuthService {
  constructor(private readonly userRepo = new UserRepository()) {}

  async register(input: {
    username: string;
    email: string;
    password: string;
  }): Promise<{ user: UserPublic; token: string }> {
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

    const user = toPublicUser(created);
    const token = this.signAuthToken(user);
    return { user, token };
  }

  async login(input: {
    email: string;
    password: string;
  }): Promise<{ user: UserPublic; token: string }> {
    const row = await this.userRepo.findByEmail(input.email);
    if (!row) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
    }

    const valid = await bcrypt.compare(input.password, row.password_hash);
    if (!valid) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
    }

    const user = toPublicUser(row);
    const token = this.signAuthToken(user);
    return { user, token };
  }

  async getMe(userId: string): Promise<UserPublic> {
    const row = await this.userRepo.findById(userId);
    if (!row) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User account not found.');
    }
    return toPublicUser(row);
  }

  signAuthToken(user: { id: string; username: string; email: string }): string {
    return jwt.sign(
      { id: user.id, username: user.username, email: user.email },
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
