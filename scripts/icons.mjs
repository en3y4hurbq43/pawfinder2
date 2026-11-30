import { mkdir } from 'node:fs/promises';
import sharp from 'sharp';

await mkdir('public/icons', { recursive: true });
const paw = '<svg width="512" height="512" xmlns="http://www.w3.org/2000/svg"><rect width="512" height="512" fill="#103c31"/><g fill="#dcf176"><ellipse cx="180" cy="220" rx="27" ry="36" transform="rotate(-24 180 220)"/><ellipse cx="227" cy="180" rx="28" ry="37"/><ellipse cx="285" cy="180" rx="28" ry="37"/><ellipse cx="332" cy="220" rx="27" ry="36" transform="rotate(24 332 220)"/><path d="M256 222c31 0 40 27 64 50 43 45 3 90-35 73-21-9-37-9-58 0-38 17-78-28-35-73 24-23 33-50 64-50z"/></g></svg>';
for (const size of [192, 512]) await sharp(Buffer.from(paw)).resize(size).png().toFile('public/icons/paw-' + size + '.png');
