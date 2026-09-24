export function generationErrorResponse(error, preserveRateLimit = false) {
  if (error?.status === 503) {
    return {
      status: 503,
      error: 'AI generation is temporarily unavailable. Please try again later.',
    };
  }

  if (preserveRateLimit && error?.status === 429) {
    return {
      status: 429,
      error: 'Rate limit exceeded. Please try again later.',
    };
  }

  return { status: 500, error: 'An unexpected error occurred' };
}
