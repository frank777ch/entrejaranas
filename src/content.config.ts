import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const enlace = () => z.url({ protocol: /^https?$/ });
// Video: enlace de YouTube o Vimeo, o uno propio guardado en R2 (/videos/<archivo>.mp4, ver README)
const video = () => z.union([enlace(), z.string().regex(/^\/videos\/[a-z0-9][a-z0-9-]*\.(mp4|webm)$/)]);

// Cada colección es una carpeta dentro de src/content/.
// Para agregar contenido basta con crear un archivo nuevo en la carpeta.

const noticias = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/noticias' }),
  schema: ({ image }) =>
    z.object({
      titulo: z.string(),
      fecha: z.coerce.date(),
      resumen: z.string(),
      // Enlace a la nota completa (medio de prensa, post en redes, etc.).
      // Sin enlace, si el archivo tiene texto debajo del encabezado, se publica en /noticias/<archivo>
      enlace: enlace().optional(),
      imagen: image().optional(),
      imagenAlt: z.string().optional(),
      // Etiqueta sobre el título en la página de la nota (Crónica, Entrevista, etc.)
      tipo: z.string().default('Nota de prensa'),
    }),
});

const documentales = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/documentales' }),
  schema: ({ image }) =>
    z.object({
      titulo: z.string(),
      subtitulo: z.string().optional(),
      descripcion: z.string(),
      // Portada; se muestra mientras no haya video
      imagen: image().optional(),
      video: video().optional(),
      orden: z.number().default(0),
    }),
});

const talleres = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/talleres' }),
  schema: ({ image }) =>
    z.object({
      // A qué minitaller pertenece el módulo (cada uno se muestra en su bloque, ver Talleres.astro)
      taller: z.enum(['festejo', 'cajon']).default('festejo'),
      titulo: z.string(),
      descripcion: z.string(),
      // Portada; se muestra antes de dar play (o en lugar del video si todavía no hay)
      imagen: image().optional(),
      video: video().optional(),
      // Orden dentro de su taller: 1, 2, 3…
      orden: z.number().default(0),
    }),
});

const promesas = defineCollection({
  loader: glob({ pattern: '**/*.json', base: './src/content/promesas' }),
  schema: ({ image }) =>
    z.object({
      nombre: z.string(),
      // Uno o varios distritos separados por " · "
      distrito: z.string(),
      descripcion: z.string(),
      foto: image().optional(),
      // Coordenadas del chinche en el mapa (clic derecho en Google Maps → copiar coordenadas)
      lat: z.number(),
      lng: z.number(),
      spotify: enlace().optional(),
      instagram: enlace().optional(),
      facebook: enlace().optional(),
      tiktok: enlace().optional(),
      youtube: enlace().optional(),
    }),
});

export const collections = { noticias, documentales, talleres, promesas };
