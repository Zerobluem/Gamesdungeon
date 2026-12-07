import bcrypt from 'bcryptjs';
import { UserPublic } from '../../models/user.model.js';
import { LibraryRepository } from '../../repositories/library.repository.js';
import { PlatformRepository } from '../../repositories/platform.repository.js';
import { SessionRepository } from '../../repositories/session.repository.js';
import { toPublicUser, UserRepository } from '../../repositories/user.repository.js';
import { WishlistRepository } from '../../repositories/wishlist.repository.js';
import { AppError } from '../../utils/app-error.js';

export class UserService {
  constructor(
    private readonly userRepo = new UserRepository(),
    private readonly libraryRepo = new LibraryRepository(),
    private readonly platformRepo = new PlatformRepository(),
    private readonly wishlistRepo = new WishlistRepository(),
    private readonly sessionRepo = new SessionRepository()
  ) {}

  async getProfile(userId: string): Promise<UserPublic> {
    const user = await this.userRepo.findById(userId);
    if (!user) throw new AppError(404, 'USER_NOT_FOUND', 'User profile not found.');
    return toPublicUser(user);
  }

  async updateProfile(
    userId: string,
    updates: {
      username?: string;
      avatarUrl?: string | null;
      preferredCurrency?: string;
      profileVisibility?: 'private' | 'public';
    }
  ): Promise<UserPublic> {
    if (updates.username) {
      const existing = await this.userRepo.findByUsername(updates.username);
      if (existing && existing.id !== userId) {
        throw new AppError(409, 'USERNAME_EXISTS', 'Username is already taken.');
      }
    }

    const updated = await this.userRepo.updateProfile(userId, updates);
    if (!updated) throw new AppError(404, 'USER_NOT_FOUND', 'User profile not found.');
    return toPublicUser(updated);
  }

  async deleteAccount(userId: string): Promise<void> {
    const affected = await this.userRepo.deleteById(userId);
    if (affected === 0) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User account not found.');
    }
  }

  async changePassword(
    userId: string,
    currentSessionId: string | undefined,
    input: { currentPassword: string; newPassword: string }
  ): Promise<void> {
    const user = await this.userRepo.findById(userId);
    if (!user) throw new AppError(404, 'USER_NOT_FOUND', 'User account not found.');

    const valid = await bcrypt.compare(input.currentPassword, user.password_hash);
    if (!valid) {
      throw new AppError(401, 'INVALID_CURRENT_PASSWORD', 'The current password is incorrect.');
    }
    if (input.currentPassword === input.newPassword) {
      throw new AppError(400, 'PASSWORD_UNCHANGED', 'The new password must be different.');
    }

    const hash = await bcrypt.hash(input.newPassword, 12);
    const affected = await this.userRepo.updatePasswordHash(userId, hash);
    if (affected === 0) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User account not found.');
    }

    // Keep the session that performed the change, revoke every other one.
    await this.sessionRepo.revokeAllForUser(userId, currentSessionId ?? null);
  }

  async getStatistics(userId: string) {
    const rows = await this.libraryRepo.getAllUserLibraryRows(userId);
    const linked = await this.platformRepo.findLinkedAccountsByUser(userId);
    const wishlist = await this.wishlistRepo.findByUser(userId);

    const uniqueGameIds = new Set(rows.map((r) => r.game_id));
    const totalPlaytimeMinutes = rows.reduce((sum, r) => sum + (r.playtime_minutes ?? 0), 0);
    const gamesById = new Map<string, number>();
    for (const r of rows) {
      gamesById.set(r.game_id, (gamesById.get(r.game_id) ?? 0) + 1);
    }
    const duplicateGamesCount = [...gamesById.values()].filter((c) => c > 1).length;

    const topGames = [...rows]
      .filter((r) => (r.playtime_minutes ?? 0) > 0)
      .sort((a, b) => (b.playtime_minutes ?? 0) - (a.playtime_minutes ?? 0))
      .slice(0, 5)
      .map((r) => ({
        gameId: r.game_id,
        title: r.title,
        coverImage: r.cover_image,
        platform: r.platform_slug,
        playtimeMinutes: r.playtime_minutes ?? 0,
      }));

    return {
      uniqueGames: uniqueGameIds.size,
      totalCopies: rows.length,
      totalPlaytimeMinutes,
      duplicateGamesCount,
      wishlistCount: wishlist.length,
      connectedPlatformsCount: linked.filter(
        (l) => l.connection_status === 'connected' || l.connection_status === 'imported'
      ).length,
      favoriteGames: topGames,
    };
  }
}
