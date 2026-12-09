// Error types shared by the access helper, workflows and API routes. No server-only or Next.js imports,
// so check scripts can use them too. apiError() in lib/access.ts turns them into JSON responses.

/** 401 not signed in, 403 not allowed, 404 not found, 429 too many requests (Ops reports). */
export class AccessError extends Error {
  constructor(
    public status: 401 | 403 | 404 | 429,
    message: string,
  ) {
    super(message);
  }
}

/** 409: the record changed since the screen loaded, or the action doesn't fit its status (Task 11). */
export class ConflictError extends Error {}
