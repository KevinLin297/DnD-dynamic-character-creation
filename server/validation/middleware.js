import sharp from 'sharp';
import multer from 'multer';
import { imageMimeExtensions, LIMITS } from './schemas.js';

function errors(error) {
  return error.issues.flatMap((issue) => issue.code === 'unrecognized_keys'
    ? issue.keys.map((key) => ({ field: key, message: 'Unknown or server-owned field' }))
    : [{ field: issue.path.join('.') || 'request', message: issue.message }]);
}

export function validate(contract) {
  return (req, res, next) => {
    const params = contract.params.safeParse(req.params || {});
    const body = contract.body.safeParse(req.body === undefined ? {} : req.body);
    if (!params.success || !body.success) {
      return res.status(400).json({
        error: 'Invalid request input',
        details: [...(params.success ? [] : errors(params.error)), ...(body.success ? [] : errors(body.error))],
      });
    }
    req.validated = { ...(req.validated || {}), params: params.data, body: body.data };
    return next();
  };
}

export async function validateImage(req, res, next) {
  const file = req.file;
  if (!file || !Buffer.isBuffer(file.buffer) || file.buffer.length === 0) {
    return res.status(400).json({ error: 'Invalid request input', details: [{ field: 'image', message: 'An image file is required' }] });
  }
  try {
    const extension = imageMimeExtensions[file.mimetype];
    if (!extension || file.buffer.length > LIMITS.imageBytes) throw new Error();
    const image = sharp(file.buffer, { animated: true, limitInputPixels: 16_000_000, failOn: 'warning' });
    const meta = await image.metadata();
    if ('image/' + meta.format !== file.mimetype || meta.width > 8192 ||
        (meta.pageHeight || meta.height) > 8192 || meta.pages > 120) throw new Error();
    // Decode every frame, discard metadata and trailing data, and preserve the format.
    const buffer = await image.autoOrient().toBuffer();
    if (buffer.length > LIMITS.imageBytes) throw new Error();
    req.validated = { ...req.validated, file: { buffer, mimeType: file.mimetype, extension } };
  } catch {
    return res.status(400).json({ error: 'Invalid request input', details: [{ field: 'image', message: 'Use a valid JPEG, PNG, GIF or WebP up to 5 MiB and 16 megapixels total.' }] });
  }
  return next();
}

export function validationErrorHandler(error, _req, res, next) {
  if (error instanceof multer.MulterError) {
    return res.status(400).json({ error: 'Invalid request input', details: [{ field: 'image', message: error.code === 'LIMIT_FILE_SIZE' ? 'Image must be no larger than 5 MiB' : error.message }] });
  }
  return next(error);
}
