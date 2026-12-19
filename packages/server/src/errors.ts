export type QueryErrorCode =
  | 'INVALID_REQUEST'
  | 'UNKNOWN_FIELD'
  | 'UNSUPPORTED_SORT'
  | 'UNSUPPORTED_FILTER'
  | 'UNSUPPORTED_GROUP'
  | 'UNSUPPORTED_SUMMARY'
  | 'INVALID_VALUE'
  | 'TOO_LARGE';

/** The request cannot be answered: a client error (HTTP 400), never a server fault. */
export class QueryError extends Error {
  override readonly name = 'QueryError';
  readonly status = 400;
  constructor(
    readonly code: QueryErrorCode,
    detail: string,
  ) {
    super(`${code}: ${detail}`);
  }
}
