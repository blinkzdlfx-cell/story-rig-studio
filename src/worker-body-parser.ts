type Next = (error?: unknown) => void;
type Middleware = (request: unknown, response: unknown, next: Next) => void;

const passThrough = (): Middleware => (_request, _response, next) => next();

// Express's body-parser convenience exports pull in raw-body/iconv-lite's
// Node stream helpers. StoryRig parses JSON in its own Workers-safe middleware,
// so these adapters intentionally pass through without consuming the stream.
export const json = passThrough;
export const urlencoded = passThrough;
export const raw = passThrough;
export const text = passThrough;

export default { json, urlencoded, raw, text };
