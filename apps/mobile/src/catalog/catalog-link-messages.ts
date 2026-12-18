/**
 * F4.2 · Qué se le dice a la persona después de cada escritura de vínculo o de «agregar a mis ejercicios». Puro y
 * testeado. Tono de la marca: corto, voseo, sin culpa; sin códigos internos ni UUID (Dirección, 17/12).
 */
import type { CatalogLinkWriteResult, CreateFromCatalogResult } from './catalog-link-actions';

export type CatalogNotice = { message: string; error: boolean };

const AMBIGUOUS = 'No pudimos confirmar el cambio. Revisá la conexión y volvé a intentarlo.';

export function linkWriteNotice(result: CatalogLinkWriteResult, action: 'link' | 'unlink', name: string): CatalogNotice | null {
  switch (result.kind) {
    case 'done':
      return { message: action === 'link' ? `${name} quedó vinculado` : `${name} quedó desvinculado`, error: false };
    case 'conflict':
      return { message: 'El vínculo cambió en otro lado. Mostramos cómo quedó; elegí de nuevo si hace falta.', error: true };
    case 'archived':
      return { message: `${name} está archivado. Restauralo para vincularlo.`, error: true };
    case 'not_found':
      return { message: 'Ese ejercicio ya no está en tu biblioteca.', error: true };
    case 'validation':
      return { message: result.message, error: true };
    case 'needs_read':
      return { message: 'Todavía no pudimos leer tus vínculos. Actualizá y volvé a intentarlo.', error: true };
    case 'retired':
      return { message: 'Esta referencia ya no se ofrece para vínculos nuevos.', error: true };
    case 'denied':
      // La pantalla muestra el estado de sesión vencida (patrón de Diseño 2.0); no hace falta un aviso aparte.
      return null;
    case 'ambiguous':
    default:
      return { message: AMBIGUOUS, error: true };
  }
}

export function createNotice(result: CreateFromCatalogResult): CatalogNotice | null {
  switch (result.kind) {
    case 'created':
      return { message: result.warning ?? `${result.exercise.name} está en tus ejercicios`, error: false };
    case 'name_taken':
      return { message: 'Ya tenés un ejercicio con ese nombre. Vinculalo o cambiale el nombre al tuyo.', error: true };
    case 'catalog_missing':
      return { message: 'El catálogo no está disponible en esta versión.', error: true };
    case 'retired':
      return { message: 'Esta referencia ya no se ofrece para agregar.', error: true };
    case 'validation':
    case 'not_found':
      return { message: result.message, error: true };
    case 'failed':
      return { message: 'No pudimos agregarlo. Probá de nuevo en un rato.', error: true };
    case 'denied':
      return null;
    case 'ambiguous':
    default:
      return { message: 'No pudimos confirmar si se agregó. Volvé a intentarlo: no se duplica.', error: true };
  }
}
