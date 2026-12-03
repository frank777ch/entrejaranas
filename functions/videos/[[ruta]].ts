// Pages Function: entrega los videos guardados en Cloudflare R2 (GET /videos/<archivo>).
// Bucket «entrejaranas-videos», conectado como VIDEOS en wrangler.jsonc.
// Subir un video:  herramientas/videos/subir.sh <ruta> <nombre-del-archivo>   (ver README)
//
// Responde por tramos (cabecera Range): el navegador empieza a reproducir sin bajar el archivo
// entero y puede saltar a cualquier minuto. El bucket no tiene acceso público (r2.dev apagado),
// así que solo se llega a los videos por aquí; esta función usa el cupo gratuito de Workers
// (100 000 peticiones al día), que hace de tope natural de lecturas a R2.

interface RangoR2 {
  offset?: number;
  length?: number;
  suffix?: number;
}

interface ObjetoR2 {
  size: number;
  httpEtag: string;
  range?: RangoR2;
  body?: ReadableStream;
  writeHttpMetadata(cabeceras: Headers): void;
}

interface BucketR2 {
  get(clave: string, opciones?: { range?: Headers; onlyIf?: Headers }): Promise<ObjetoR2 | null>;
  head(clave: string): Promise<ObjetoR2 | null>;
}

interface Env {
  VIDEOS?: BucketR2;
}

type Contexto = { request: Request; env: Env; params: { ruta?: string | string[] } };

// Solo nombres simples: letras, números, guiones; sin «..» ni rutas raras
const CLAVE = /^[a-z0-9][a-z0-9-]*(\/[a-z0-9][a-z0-9-]*)*\.(mp4|webm|vtt|mp3)$/i;

const texto = (mensaje: string, status: number, extra: Record<string, string> = {}) =>
  new Response(mensaje, { status, headers: { 'content-type': 'text/plain; charset=utf-8', ...extra } });

const cabecerasDe = (objeto: ObjetoR2) => {
  const cabeceras = new Headers();
  objeto.writeHttpMetadata(cabeceras);
  cabeceras.set('etag', objeto.httpEtag);
  cabeceras.set('accept-ranges', 'bytes');
  return cabeceras;
};

export const onRequest = async ({ request, env, params }: Contexto) => {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return texto('Método no permitido', 405, { allow: 'GET, HEAD' });
  }
  if (!env.VIDEOS) return texto('Falta conectar el bucket de videos (VIDEOS)', 500);

  const ruta = params.ruta ?? [];
  const clave = Array.isArray(ruta) ? ruta.join('/') : ruta;
  if (!CLAVE.test(clave)) return texto('No encontrado', 404);

  if (request.method === 'HEAD') {
    const objeto = await env.VIDEOS.head(clave);
    if (!objeto) return texto('No encontrado', 404);
    const cabeceras = cabecerasDe(objeto);
    cabeceras.set('content-length', String(objeto.size));
    return new Response(null, { headers: cabeceras });
  }

  let objeto: ObjetoR2 | null;
  try {
    objeto = await env.VIDEOS.get(clave, { range: request.headers, onlyIf: request.headers });
  } catch {
    // Rango imposible (más allá del final del archivo)
    const info = await env.VIDEOS.head(clave);
    if (!info) return texto('No encontrado', 404);
    return texto('Rango no válido', 416, { 'content-range': `bytes */${info.size}` });
  }
  if (!objeto) return texto('No encontrado', 404);

  const cabeceras = cabecerasDe(objeto);

  // Sin cuerpo: falló una condición (If-None-Match, If-Match…)
  if (!objeto.body) {
    return new Response(null, { status: request.headers.has('if-none-match') ? 304 : 412, headers: cabeceras });
  }

  if (request.headers.has('range') && objeto.range) {
    const r = objeto.range;
    const inicio = r.suffix !== undefined ? Math.max(objeto.size - r.suffix, 0) : (r.offset ?? 0);
    const largo = r.suffix !== undefined ? objeto.size - inicio : (r.length ?? objeto.size - inicio);
    cabeceras.set('content-range', `bytes ${inicio}-${inicio + largo - 1}/${objeto.size}`);
    cabeceras.set('content-length', String(largo));
    return new Response(objeto.body, { status: 206, headers: cabeceras });
  }

  cabeceras.set('content-length', String(objeto.size));
  return new Response(objeto.body, { headers: cabeceras });
};
