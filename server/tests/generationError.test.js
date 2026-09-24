import { describe, expect, it } from 'vitest';
import { generationErrorResponse } from '../services/generationError.js';

describe('generationErrorResponse', () => {
  it('preserves an upstream service-unavailable status for every generation endpoint', () => {
    expect(generationErrorResponse({ status: 503 }, true)).toEqual({
      status: 503,
      error: 'AI generation is temporarily unavailable. Please try again later.',
    });
    expect(generationErrorResponse({ status: 503 })).toEqual({
      status: 503,
      error: 'AI generation is temporarily unavailable. Please try again later.',
    });
  });

  it('retains the existing background and stats rate-limit behavior', () => {
    expect(generationErrorResponse({ status: 429 }, true)).toEqual({
      status: 429,
      error: 'Rate limit exceeded. Please try again later.',
    });
  });

  it('retains the existing default error behavior', () => {
    expect(generationErrorResponse({ status: 429 })).toEqual({
      status: 500,
      error: 'An unexpected error occurred',
    });
    expect(generationErrorResponse(new Error('bad response'), true)).toEqual({
      status: 500,
      error: 'An unexpected error occurred',
    });
  });
});
