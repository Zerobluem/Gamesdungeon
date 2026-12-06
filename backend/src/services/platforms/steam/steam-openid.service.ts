import axios from 'axios';
import { env } from '../../../config/env.js';
import { AppError } from '../../../utils/app-error.js';

const STEAM_OPENID_ENDPOINT = 'https://steamcommunity.com/openid/login';
const STEAM_CLAIMED_ID_REGEX = /^https?:\/\/steamcommunity\.com\/openid\/id\/(\d{17})$/;

export class SteamOpenIdService {
  getReturnUrl(stateToken: string, requestOrigin?: string): string {
    const base =
      env.STEAM_OPENID_RETURN_URL ||
      `${env.APP_URL || requestOrigin || `http://localhost:${env.PORT}`}/api/auth/steam/callback`;
    const url = new URL(base);
    url.searchParams.set('state', stateToken);
    return url.toString();
  }

  getRealm(requestOrigin?: string): string {
    if (env.STEAM_OPENID_RETURN_URL) {
      return new URL(env.STEAM_OPENID_RETURN_URL).origin;
    }
    return env.APP_URL || requestOrigin || `http://localhost:${env.PORT}`;
  }

  buildAuthorizationUrl(stateToken: string, requestOrigin?: string): string {
    const returnTo = this.getReturnUrl(stateToken, requestOrigin);
    const realm = this.getRealm(requestOrigin);

    const params = new URLSearchParams({
      'openid.ns': 'http://specs.openid.net/auth/2.0',
      'openid.mode': 'checkid_setup',
      'openid.return_to': returnTo,
      'openid.realm': realm,
      'openid.identity': 'http://specs.openid.net/auth/2.0/identifier_select',
      'openid.claimed_id': 'http://specs.openid.net/auth/2.0/identifier_select',
    });

    return `${STEAM_OPENID_ENDPOINT}?${params.toString()}`;
  }

  async verifyCallback(query: Record<string, unknown>): Promise<string> {
    if (query['openid.mode'] === 'cancel') {
      throw new AppError(400, 'STEAM_AUTH_CANCELLED', 'Steam sign-in was cancelled by the user.');
    }

    if (query['openid.mode'] !== 'id_res') {
      throw new AppError(400, 'INVALID_OPENID_RESPONSE', 'Invalid Steam OpenID mode received.');
    }

    const verifyParams = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (key.startsWith('openid.') && typeof value === 'string') {
        verifyParams.set(key, value);
      }
    }
    verifyParams.set('openid.mode', 'check_authentication');

    let responseText = '';
    try {
      const response = await axios.post<string>(STEAM_OPENID_ENDPOINT, verifyParams.toString(), {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        timeout: 10000,
      });
      responseText = response.data;
    } catch {
      throw new AppError(
        502,
        'STEAM_OPENID_UNAVAILABLE',
        'Unable to verify Steam OpenID assertion with Steam servers.'
      );
    }

    const isValid = /is_valid\s*:\s*true/i.test(responseText);
    if (!isValid) {
      throw new AppError(401, 'STEAM_OPENID_INVALID', 'Steam OpenID verification failed.');
    }

    const claimedId = typeof query['openid.claimed_id'] === 'string' ? query['openid.claimed_id'] : '';
    const match = claimedId.match(STEAM_CLAIMED_ID_REGEX);
    if (!match) {
      throw new AppError(400, 'STEAM_ID_NOT_FOUND', 'Valid SteamID64 could not be extracted.');
    }

    return match[1];
  }
}
