import { describe, expect, it } from 'vitest';
import { validateMigrations } from './migrations.js';

describe('validateMigrations', () => {
  it('sorts migrations by version', () => {
    const result = validateMigrations([
      { version: 3, name: 'third', statements: ['SELECT 3'] },
      { version: 2, name: 'second', statements: ['SELECT 2'] },
    ]);
    expect(result.map((item) => item.version)).toEqual([2, 3]);
  });

  it('rejects baseline, duplicate, and malformed definitions', () => {
    expect(() =>
      validateMigrations([{ version: 1, name: 'baseline', statements: ['SELECT 1'] }])
    ).toThrow();
    expect(() =>
      validateMigrations([
        { version: 2, name: 'a', statements: ['SELECT 1'] },
        { version: 2, name: 'b', statements: ['SELECT 2'] },
      ])
    ).toThrow();
    expect(() => validateMigrations([{ version: 2, name: 'empty', statements: [] }])).toThrow();
  });
});

it('accepts a versioned up() migration', () => {
  const result = validateMigrations([{ version: 2, name: 'heartbeat', up: async () => undefined }]);
  expect(result.map((item) => item.version)).toEqual([2]);
});
