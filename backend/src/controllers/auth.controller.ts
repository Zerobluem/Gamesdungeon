import { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import { AuthService } from '../services/auth/auth.service.js';
import { PlatformIntegrationService } from '../services/platforms/platform-integration.service.js';
import { SteamOpenIdService } from '../services/platforms/steam/steam-openid.service.js';

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export class AuthController {
  constructor(
    private readonly authService = new AuthService(),
    private readonly steamOpenId = new SteamOpenIdService(),
    private readonly platformService = new PlatformIntegrationService()
  ) {}

  register = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.authService.register(req.body);
      res.status(201).json({
        success: true,
        message: 'Account created successfully.',
        data: result,
      });
    } catch (err) {
      next(err);
    }
  };

  login = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.authService.login(req.body);
      res.json({
        success: true,
        message: 'Signed in successfully.',
        data: result,
      });
    } catch (err) {
      next(err);
    }
  };

  logout = (_req: Request, res: Response): void => {
    res.json({
      success: true,
      message: 'Signed out successfully.',
      data: null,
    });
  };

  me = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = await this.authService.getMe(req.user!.id);
      res.json({
        success: true,
        message: 'Authenticated profile retrieved.',
        data: { user },
      });
    } catch (err) {
      next(err);
    }
  };

  initSteamOpenId = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const stateToken = this.authService.issueSteamStateToken(req.user!.id);
      const origin = `${req.protocol}://${req.get('host')}`;
      const url = this.steamOpenId.buildAuthorizationUrl(stateToken, origin);
      res.json({
        success: true,
        message: 'Steam OpenID authorization URL generated.',
        data: { url },
      });
    } catch (err) {
      next(err);
    }
  };

  steamOpenIdCallback = async (req: Request, res: Response): Promise<void> => {
    try {
      const frontendOrigin = this.resolveFrontendOrigin(req);
      const stateParam = typeof req.query.state === 'string' ? req.query.state : '';
      const { userId } = this.authService.verifySteamStateToken(stateParam);
      const steamId = await this.steamOpenId.verifyCallback(req.query as Record<string, unknown>);
      await this.platformService.completeSteamLink(userId, steamId);

      const safePayload = JSON.stringify({ type: 'STEAM_AUTH_SUCCESS', steamId });
      res.status(200).send(`<!doctype html>
<html>
  <head><title>Steam Connected — GameVault</title></head>
  <body style="background:#090B10;color:#F1F5F9;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;">
    <div style="text-align:center;">
      <h2>Steam Account Linked</h2>
      <p>Returning to GameVault...</p>
    </div>
    <script>
      (function() {
        var payload = ${safePayload};
        if (window.opener) {
          window.opener.postMessage(payload, ${JSON.stringify(frontendOrigin)});
          window.close();
        } else {
          window.location.href = ${JSON.stringify(frontendOrigin + '/platforms?steam=connected')};
        }
      })();
    </script>
  </body>
</html>`);
    } catch (err) {
      const msg = escapeHtml(err instanceof Error ? err.message : 'Steam authentication failed.');
      const safeError = JSON.stringify({ type: 'STEAM_AUTH_ERROR', message: msg });
      const frontendOrigin = this.resolveFrontendOrigin(req);
      res.status(400).send(`<!doctype html>
<html>
  <head><title>Steam Link Failed — GameVault</title></head>
  <body style="background:#090B10;color:#F1F5F9;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;">
    <div style="text-align:center;max-width:420px;padding:24px;">
      <h2 style="color:#EF4444;">Steam Connection Failed</h2>
      <p>${msg}</p>
      <button onclick="window.close()" style="padding:10px 18px;background:#8B5CF6;color:#fff;border:none;border-radius:6px;cursor:pointer;">Close Window</button>
    </div>
    <script>
      if (window.opener) {
        window.opener.postMessage(${safeError}, ${JSON.stringify(frontendOrigin)});
      }
    </script>
  </body>
</html>`);
    }
  };

  private resolveFrontendOrigin(req: Request): string {
    const requestOrigin = `${req.protocol}://${req.get('host')}`;
    if (env.NODE_ENV === 'production') {
      return env.APP_URL || requestOrigin;
    }
    return env.FRONTEND_URL || requestOrigin;
  }
}
