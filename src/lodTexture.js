// Keep the same texture, UV transform, colour space and mipmap settings.
export function reduceTextureSize(texture, limit) {
  const { width, height } = texture.image;
  const scale = limit / Math.max(width, height);
  if (scale >= 1) return;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext('2d');
  if (!context) return;
  context.drawImage(texture.image, 0, 0, canvas.width, canvas.height);
  texture.image = canvas;
  texture.needsUpdate = true;
}
