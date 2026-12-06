import axios from 'axios';
import { env } from '../../config/env.js';
import { RequestThrottler } from '../../utils/throttle.js';

export interface RawgGameMetadata {
  rawgId: number;
  title: string;
  description: string | null;
  coverImage: string | null;
  backgroundImage: string | null;
  releaseDate: string | null;
  developer: string | null;
  publisher: string | null;
  genres: string[];
  metacriticScore: number | null;
}

export class RawgClient {
  private readonly throttler = new RequestThrottler(300);
  private readonly baseUrl = 'https://api.rawg.io/api';

  isConfigured(): boolean {
    return Boolean(env.RAWG_API_KEY);
  }

  async searchGames(query: string, pageSize = 8): Promise<RawgGameMetadata[]> {
    if (!env.RAWG_API_KEY || !query.trim()) return [];
    try {
      const res = await this.throttler.schedule(() =>
        axios.get(`${this.baseUrl}/games`, {
          params: {
            key: env.RAWG_API_KEY,
            search: query.trim(),
            page_size: pageSize,
          },
          timeout: 8000,
        })
      );
      const results = Array.isArray(res.data?.results) ? res.data.results : [];
      return results.map((g: Record<string, unknown>) => ({
        rawgId: Number(g.id),
        title: String(g.name || ''),
        description: null,
        coverImage: typeof g.background_image === 'string' ? g.background_image : null,
        backgroundImage: typeof g.background_image === 'string' ? g.background_image : null,
        releaseDate: typeof g.released === 'string' ? g.released : null,
        developer: null,
        publisher: null,
        genres: Array.isArray(g.genres)
          ? g.genres.map((x: { name?: string }) => x.name).filter((n): n is string => Boolean(n))
          : [],
        metacriticScore: typeof g.metacritic === 'number' ? g.metacritic : null,
      }));
    } catch {
      return [];
    }
  }

  async fetchBestMatchDetails(title: string): Promise<RawgGameMetadata | null> {
    if (!env.RAWG_API_KEY || !title.trim()) return null;
    try {
      const candidates = await this.searchGames(title, 3);
      if (candidates.length === 0) return null;
      const top = candidates[0];

      const detailRes = await this.throttler.schedule(() =>
        axios.get(`${this.baseUrl}/games/${top.rawgId}`, {
          params: { key: env.RAWG_API_KEY },
          timeout: 8000,
        })
      );
      const d = detailRes.data as Record<string, unknown>;
      const developers = Array.isArray(d.developers)
        ? d.developers.map((x: { name?: string }) => x.name).filter(Boolean).join(', ')
        : null;
      const publishers = Array.isArray(d.publishers)
        ? d.publishers.map((x: { name?: string }) => x.name).filter(Boolean).join(', ')
        : null;
      const genres = Array.isArray(d.genres)
        ? d.genres.map((x: { name?: string }) => x.name).filter((n): n is string => Boolean(n))
        : top.genres;

      const rawDesc = typeof d.description_raw === 'string' ? d.description_raw : null;

      return {
        rawgId: top.rawgId,
        title: String(d.name || top.title),
        description: rawDesc ? rawDesc.slice(0, 4000) : null,
        coverImage:
          (typeof d.background_image === 'string' ? d.background_image : null) || top.coverImage,
        backgroundImage:
          (typeof d.background_image_additional === 'string'
            ? d.background_image_additional
            : null) ||
          (typeof d.background_image === 'string' ? d.background_image : null),
        releaseDate: typeof d.released === 'string' ? d.released : top.releaseDate,
        developer: developers || null,
        publisher: publishers || null,
        genres,
        metacriticScore: typeof d.metacritic === 'number' ? d.metacritic : top.metacriticScore,
      };
    } catch {
      return null;
    }
  }
}
