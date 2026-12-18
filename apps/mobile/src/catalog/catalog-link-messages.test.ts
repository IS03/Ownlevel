import { describe, expect, it } from '@jest/globals';

import type { MobileTrainingExercise } from '@/api/exercises';
import type { CatalogLinkWriteResult, CreateFromCatalogResult } from './catalog-link-actions';
import { createNotice, linkWriteNotice } from './catalog-link-messages';
import { UNKNOWN_CATALOG_LINKS } from './catalog-link-state';

const state = UNKNOWN_CATALOG_LINKS;
const current = { link: null, linkVersion: 2 };

describe('avisos de vínculos (F4.2)', () => {
  it('confirma vincular y desvincular con el nombre del ejercicio propio', () => {
    expect(linkWriteNotice({ kind: 'done', state, current }, 'link', 'Press plano')).toEqual({ message: 'Press plano quedó vinculado', error: false });
    expect(linkWriteNotice({ kind: 'done', state, current }, 'unlink', 'Press plano')).toEqual({ message: 'Press plano quedó desvinculado', error: false });
  });

  it('explica cada falla sin códigos internos ni culpa, y 401/403 no suma aviso (lo muestra la pantalla)', () => {
    const cases: [CatalogLinkWriteResult, RegExp][] = [
      [{ kind: 'conflict', state, current }, /cambió en otro lado/],
      [{ kind: 'archived', state }, /archivado/],
      [{ kind: 'not_found', state }, /ya no está/],
      [{ kind: 'validation', state, message: 'Referencia inválida.' }, /Referencia inválida/],
      [{ kind: 'needs_read', state }, /leer tus vínculos/],
      [{ kind: 'retired', state }, /ya no se ofrece/],
      [{ kind: 'ambiguous', state }, /No pudimos confirmar/],
    ];
    for (const [result, message] of cases) {
      const notice = linkWriteNotice(result, 'link', 'Press plano');
      expect(notice?.error).toBe(true);
      expect(notice?.message).toMatch(message);
      expect(notice?.message).not.toMatch(/CATALOG_|EXERCISE_|409|[0-9a-f]{8}-/);
      expect(notice?.message).not.toMatch(/!/);
    }
    expect(linkWriteNotice({ kind: 'denied', state }, 'unlink', 'Press plano')).toBeNull();
  });

  it('al agregar: confirma, avisa el nombre ocupado, el catálogo faltante y la respuesta ambigua sin duplicar', () => {
    const exercise = { id: 'x', name: 'Press de banca con barra' } as MobileTrainingExercise;
    const link = { exerciseId: 'x', catalogRef: 'ol:a', catalogVersion: 1, linkVersion: 1, linkedAt: '2026-12-18T10:00:00.000Z' };
    expect(createNotice({ kind: 'created', state, exercise, link })).toEqual({ message: 'Press de banca con barra está en tus ejercicios', error: false });
    expect(createNotice({ kind: 'created', state, exercise, link, warning: 'Se creó, pero el vínculo quedó pendiente.' })?.message).toBe('Se creó, pero el vínculo quedó pendiente.');
    const cases: [CreateFromCatalogResult, RegExp][] = [
      [{ kind: 'name_taken', state, existingExerciseId: null }, /mismo nombre|ese nombre/],
      [{ kind: 'catalog_missing', state }, /no está disponible/],
      [{ kind: 'retired', state }, /ya no se ofrece/],
      [{ kind: 'validation', state, message: 'Nombre inválido.' }, /Nombre inválido/],
      [{ kind: 'not_found', state, message: 'No existe.' }, /No existe/],
      [{ kind: 'failed', state }, /No pudimos agregarlo/],
      [{ kind: 'ambiguous', state }, /no se duplica/],
    ];
    for (const [result, message] of cases) {
      expect(createNotice(result)?.error).toBe(true);
      expect(createNotice(result)?.message).toMatch(message);
    }
    expect(createNotice({ kind: 'denied', state })).toBeNull();
  });
});
