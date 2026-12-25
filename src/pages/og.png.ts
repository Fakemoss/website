import sharp from 'sharp';
import svg from '../assets/og.svg?raw';

// Image affichée quand le site est partagé sur les réseaux.
export const GET = async () => new Response(new Uint8Array(await sharp(Buffer.from(svg)).resize(1200, 630).png().toBuffer()));
