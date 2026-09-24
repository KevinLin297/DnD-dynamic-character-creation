import multer from 'multer';
import { imageMimeExtensions, LIMITS } from './schemas.js';

function uint32be(buffer, offset) {
  return buffer.readUInt32BE(offset);
}

function isJpeg(buffer) {
  return buffer.length >= 6
    && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff
    && buffer[buffer.length - 2] === 0xff && buffer[buffer.length - 1] === 0xd9;
}

function isPng(buffer) {
  const signature = '89504e470d0a1a0a';
  return buffer.length >= 45
    && buffer.subarray(0, 8).toString('hex') === signature
    && uint32be(buffer, 8) === 13
    && buffer.subarray(12, 16).toString('ascii') === 'IHDR'
    && uint32be(buffer, 16) > 0 && uint32be(buffer, 20) > 0
    && uint32be(buffer, buffer.length - 12) === 0
    && buffer.subarray(buffer.length - 8, buffer.length - 4).toString('ascii') === 'IEND';
}

function isGif(buffer) {
  const header = buffer.subarray(0, 6).toString('ascii');
  return buffer.length >= 14
    && (header === 'GIF87a' || header === 'GIF89a')
    && buffer.readUInt16LE(6) > 0 && buffer.readUInt16LE(8) > 0
    && buffer[buffer.length - 1] === 0x3b;
}

function isWebp(buffer) {
  if (buffer.length < 20 || buffer.subarray(0, 4).toString('ascii') !== 'RIFF' || buffer.subarray(8, 12).toString('ascii') !== 'WEBP') return false;
  const declaredLength = buffer.readUInt32LE(4) + 8;
  const chunk = buffer.subarray(12, 16).toString('ascii');
  return declaredLength === buffer.length && ['VP8 ', 'VP8L', 'VP8X'].includes(chunk);
}

function detectedImageMime(buffer) {
  if (isJpeg(buffer)) return 'image/jpeg';
  if (isPng(buffer)) return 'image/png';
  if (isGif(buffer)) return 'image/gif';
  if (isWebp(buffer)) return 'image/webp';
  return null;
}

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

export function validateImage(req, res, next) {
  const file = req.file;
  if (!file || !Buffer.isBuffer(file.buffer) || file.buffer.length === 0) {
    return res.status(400).json({ error: 'Invalid request input', details: [{ field: 'image', message: 'An image file is required' }] });
  }
  const detectedMime = detectedImageMime(file.buffer);
  if (file.size > LIMITS.imageBytes || !imageMimeExtensions[file.mimetype] || detectedMime !== file.mimetype) {
    return res.status(400).json({ error: 'Invalid request input', details: [{ field: 'image', message: 'Image must be a JPEG, PNG, GIF, or WebP file no larger than 5 MiB' }] });
  }
  req.validated = { ...(req.validated || {}), file: { buffer: file.buffer, mimeType: file.mimetype, extension: imageMimeExtensions[file.mimetype] } };
  return next();
}

export function validationErrorHandler(error, _req, res, next) {
  if (error instanceof multer.MulterError) {
    return res.status(400).json({ error: 'Invalid request input', details: [{ field: 'image', message: error.code === 'LIMIT_FILE_SIZE' ? 'Image must be no larger than 5 MiB' : error.message }] });
  }
  return next(error);
}
