import multer from "multer";
import { AppError } from "./errorHandler.js";

const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

const MAX_IMAGE_SIZE_BYTES = 2 * 1024 * 1024; // 2MB

const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_SIZE_BYTES,
  },
  fileFilter: (_req, file, callback) => {
    if (!ALLOWED_IMAGE_TYPES.has(file.mimetype)) {
      callback(new AppError("Only JPG, PNG, and WebP images are allowed", 400));
      return;
    }
    callback(null, true);
  },
});

export function uploadSingleImage(fieldName: string) {
  return imageUpload.single(fieldName);
}
