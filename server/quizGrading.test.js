import { describe, expect, it } from 'vitest';
import { decodeSelection, encodeOrder, encodeSelection, isAnswerCorrect } from './quizGrading.js';

const single = { options: ['A', 'B', 'C', 'D'], correctIndex: 2 };
const multi = { options: ['A', 'B', 'C', 'D'], correctIndexes: [0, 2] };

describe('isAnswerCorrect', () => {
  it('grades single choice by index', () => {
    expect(isAnswerCorrect(single, [2])).toBe(true);
    expect(isAnswerCorrect(single, [1])).toBe(false);
    expect(isAnswerCorrect(single, [])).toBe(false);
  });

  it('requires an exact set for multi choice', () => {
    expect(isAnswerCorrect(multi, [0, 2])).toBe(true);
    expect(isAnswerCorrect(multi, [2, 0])).toBe(true);
    expect(isAnswerCorrect(multi, [0])).toBe(false);
    expect(isAnswerCorrect(multi, [0, 1, 2])).toBe(false);
  });
});

describe('order questions', () => {
  const order = { options: ['A', 'B', 'C', 'D'], correctOrder: [2, 0, 3, 1] };

  it('requires the exact sequence', () => {
    expect(isAnswerCorrect(order, [2, 0, 3, 1])).toBe(true);
    expect(isAnswerCorrect(order, [0, 2, 3, 1])).toBe(false);
    expect(isAnswerCorrect(order, [2, 0, 3])).toBe(false);
  });

  it('encodes the sequence into a number', () => {
    expect(encodeOrder([2, 0, 3, 1])).toBe(2031);
  });
});

describe('selection encoding', () => {
  it('roundtrips a multi selection', () => {
    const mask = encodeSelection([0, 2]);
    expect(decodeSelection(mask)).toEqual([0, 2]);
    expect(encodeSelection([])).toBe(0);
  });
});
