import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

export const REQUEST_ID_HEADER = 'X-Request-Id';

/** Accept an incoming id only if it is short and plain, so it can't inject anything into logs. */
const SAFE_ID = /^[\w.:-]{1,128}$/;

/**
 * Used as pino-http's genReqId: reuse the caller's X-Request-Id (e.g. from Nginx or a client)
 * when it is safe, otherwise make one. The id is echoed back so a user can quote it in a bug report
 * and it can be found in the logs.
 */
export function requestId(req: IncomingMessage, res: ServerResponse): string {
  const incoming = req.headers['x-request-id'];
  const id = typeof incoming === 'string' && SAFE_ID.test(incoming) ? incoming : randomUUID();
  res.setHeader(REQUEST_ID_HEADER, id);
  return id;
}
