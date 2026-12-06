import { NextFunction, Request, Response } from 'express';
import { GameCatalogService } from '../services/games/game-catalog.service.js';
import { LibraryService } from '../services/library/library.service.js';
import { AppError } from '../utils/app-error.js';

export class LibraryController {
  constructor(
    private readonly libraryService = new LibraryService(),
    private readonly catalogService = new GameCatalogService()
  ) {}

  getLibrary = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const data = await this.libraryService.getUnifiedLibrary(req.user!.id, {
        search: typeof req.query.search === 'string' ? req.query.search : undefined,
        platform:
          req.query.platform === 'steam' || req.query.platform === 'epic'
            ? req.query.platform
            : 'all',
        genre: typeof req.query.genre === 'string' ? req.query.genre : undefined,
        ownershipType: typeof req.query.ownershipType === 'string' ? req.query.ownershipType : undefined,
        playedStatus:
          req.query.playedStatus === 'played' || req.query.playedStatus === 'unplayed'
            ? req.query.playedStatus
            : 'all',
        sortBy:
          req.query.sortBy === 'playtime' ||
          req.query.sortBy === 'recent' ||
          req.query.sortBy === 'added'
            ? req.query.sortBy
            : 'title',
        sortDir: req.query.sortDir === 'desc' ? 'desc' : 'asc',
        page: Number(req.query.page || 1),
        pageSize: Number(req.query.pageSize || 24),
      });
      res.json({ success: true, message: 'Library retrieved successfully.', data });
    } catch (err) {
      next(err);
    }
  };

  getLibraryGame = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const data = await this.catalogService.getGameDetailsForUser(req.user!.id, String(req.params.gameId));
      res.json({ success: true, message: 'Library game retrieved.', data });
    } catch (err) {
      next(err);
    }
  };

  importGeneric = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { platform, items } = req.body;
      if ((platform !== 'steam' && platform !== 'epic') || !Array.isArray(items)) {
        throw new AppError(400, 'INVALID_IMPORT_PAYLOAD', 'Platform and items array are required.');
      }
      const data = await this.libraryService.importNormalizedBatch(req.user!.id, platform, items);
      res.status(201).json({ success: true, message: 'Games imported successfully.', data });
    } catch (err) {
      next(err);
    }
  };

  previewEpicImport = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.file) {
        throw new AppError(400, 'FILE_REQUIRED', 'Please upload a CSV or JSON file.');
      }
      const data = await this.libraryService.previewEpicImport(
        req.user!.id,
        req.file.buffer,
        req.file.originalname
      );
      res.json({ success: true, message: 'Epic import file parsed for review.', data });
    } catch (err) {
      next(err);
    }
  };

  confirmEpicImport = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const data = await this.libraryService.confirmEpicImport(req.user!.id, req.body.items);
      res.status(201).json({
        success: true,
        message: 'Epic Games Store library imported successfully.',
        data,
      });
    } catch (err) {
      next(err);
    }
  };

  addManual = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const data = await this.libraryService.addManualGame(req.user!.id, req.body);
      res.status(201).json({ success: true, message: 'Game added to your library.', data });
    } catch (err) {
      next(err);
    }
  };

  updateGame = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const data = await this.libraryService.updateLibraryGame(
        req.user!.id,
        String(req.params.gameId),
        req.body
      );
      res.json({ success: true, message: 'Library entry updated.', data });
    } catch (err) {
      next(err);
    }
  };

  removeGamePlatform = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const platformId = Number(req.params.platformId);
      if (Number.isNaN(platformId)) {
        throw new AppError(400, 'INVALID_PLATFORM_ID', 'Platform ID must be a number.');
      }
      await this.libraryService.removeFromLibrary(req.user!.id, String(req.params.gameId), platformId);
      res.json({ success: true, message: 'Game copy removed from library.', data: null });
    } catch (err) {
      next(err);
    }
  };

  getDuplicates = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const data = await this.libraryService.getDuplicates(req.user!.id);
      res.json({ success: true, message: 'Duplicate analysis retrieved.', data });
    } catch (err) {
      next(err);
    }
  };

  resolveDuplicate = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const data = await this.libraryService.resolveDuplicate(
        req.user!.id,
        req.body.sourceGameId,
        req.body.targetGameId,
        req.body.action
      );
      res.json({ success: true, message: 'Duplicate resolution saved.', data });
    } catch (err) {
      next(err);
    }
  };
}
