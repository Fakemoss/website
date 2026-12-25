// Image de partage d'une œuvre : la photo entière, sur le fond du site.
import type { APIRoute } from 'astro';
import sharp from 'sharp';
import { getSite, photoPath, type Image } from '../../lib/content';

export const getStaticPaths = async () =>
  (await getSite()).works.flatMap(({ slug, image }) => (image ? [{ params: { slug }, props: { image } }] : []));

export const GET: APIRoute<{ image: Image }> = async ({ props }) =>
  new Response(new Uint8Array(await sharp(photoPath(props.image)).resize(1200, 630, { fit: 'contain', background: '#d0dbc4' }).jpeg({ quality: 85 }).toBuffer()));
