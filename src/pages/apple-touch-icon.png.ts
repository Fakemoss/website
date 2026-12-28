import { readFile } from 'node:fs/promises';
import sharp from 'sharp';

export const GET = async () => new Response(new Uint8Array(await sharp(await readFile('public/favicon.png')).resize(180, 180).png().toBuffer()));
