import { Router } from 'express';
import { LibraryController } from '../controllers/library.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { epicUploadMiddleware } from '../middleware/upload.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import {
  epicConfirmImportSchema,
  genericImportSchema,
  manualGameSchema,
  resolveDuplicateSchema,
  updateLibraryGameSchema,
} from '../validators/library.validator.js';

const router = Router();
const controller = new LibraryController();

router.use(authMiddleware);

router.get('/', controller.getLibrary);
router.get('/duplicates', controller.getDuplicates);
router.post('/duplicates/resolve', validateBody(resolveDuplicateSchema), controller.resolveDuplicate);

router.post('/import', validateBody(genericImportSchema), controller.importGeneric);
router.post('/import/epic/preview', epicUploadMiddleware.single('file'), controller.previewEpicImport);
router.post('/import/epic', validateBody(epicConfirmImportSchema), controller.confirmEpicImport);
router.post('/manual', validateBody(manualGameSchema), controller.addManual);

router.get('/:gameId', controller.getLibraryGame);
router.put('/:gameId', validateBody(updateLibraryGameSchema), controller.updateGame);
router.delete('/:gameId/:platformId', controller.removeGamePlatform);

export default router;
