import type { APIRoute } from 'astro';
import { readingIndex } from '../utils/reading-index';

export const GET: APIRoute = async ({ site }) => Response.json(await readingIndex(site));
