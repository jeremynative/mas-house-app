import sharp from 'sharp';
const logo = process.argv[2], out = process.argv[3];
const meta = await sharp(logo).metadata(); console.log(meta.width, meta.height, meta.hasAlpha);
const make = async (size, inner, file, bg) => {
  const l = await sharp(logo).resize(inner, inner, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 0 } }).toBuffer();
  await sharp({ create: { width: size, height: size, channels: 4, background: bg } }).composite([{ input: l, gravity: 'center' }]).png().toFile(`${out}/${file}`);
};
await make(1024, 820, 'icon.png', { r: 255, g: 255, b: 255, alpha: 1 });
await make(1024, 560, 'android-icon-foreground.png', { r: 0, g: 0, b: 0, alpha: 0 });
await make(1024, 620, 'splash-icon.png', { r: 0, g: 0, b: 0, alpha: 0 });
