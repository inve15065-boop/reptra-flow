// Cloudinary Upload Utility
// Cloud: dqzsjbl9q | Preset: Reptra (unsigned)

const CLOUD_NAME = 'dqzsjbl9q';
const UPLOAD_PRESET = 'Reptra';

/**
 * Upload an image to Cloudinary with auto quality + compression for speed
 */
export async function uploadToCloudinary(file, folder = 'gymflow') {
  // Resize/compress client-side before uploading for faster uploads
  const compressed = await compressImage(file, 1200, 0.82);

  const formData = new FormData();
  formData.append('file', compressed);
  formData.append('upload_preset', UPLOAD_PRESET);
  formData.append('folder', folder);
  formData.append('quality', 'auto');
  formData.append('fetch_format', 'auto');

  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`,
    { method: 'POST', body: formData }
  );

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error?.message || 'Upload failed');
  }
  const data = await res.json();
  return data.secure_url;
}

/**
 * Upload any file (image or PDF/raw)
 */
export async function uploadFileToCloudinary(file, folder = 'gymflow') {
  const isImage = file.type.startsWith('image/');
  let uploadFile = file;

  // Compress images before upload
  if (isImage) {
    uploadFile = await compressImage(file, 1600, 0.85);
  }

  const formData = new FormData();
  formData.append('file', uploadFile);
  formData.append('upload_preset', UPLOAD_PRESET);
  formData.append('folder', folder);

  const endpoint = `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/${isImage ? 'image' : 'raw'}/upload`;
  const res = await fetch(endpoint, { method: 'POST', body: formData });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error?.message || 'Upload failed');
  }
  const data = await res.json();
  return data.secure_url;
}

/**
 * Client-side image compression using Canvas
 * Reduces file size significantly before uploading = faster uploads
 */
async function compressImage(file, maxDim = 1200, quality = 0.82) {
  return new Promise((resolve) => {
    // Skip non-images or small files (< 300KB) — not worth compressing
    if (!file.type.startsWith('image/') || file.size < 300 * 1024) {
      return resolve(file);
    }

    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      let { width, height } = img;

      // Scale down if larger than maxDim
      if (width > maxDim || height > maxDim) {
        if (width > height) { height = Math.round(height * maxDim / width); width = maxDim; }
        else { width = Math.round(width * maxDim / height); height = maxDim; }
      }

      const canvas = document.createElement('canvas');
      canvas.width = width; canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, width, height);

      canvas.toBlob(
        blob => resolve(blob || file),
        'image/jpeg',
        quality
      );
    };
    img.onerror = () => resolve(file);
    img.src = url;
  });
}
