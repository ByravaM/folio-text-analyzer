const str = { type: 'string' };
const obj = properties => ({ type: 'object', properties, required: Object.keys(properties) });
const json = schema => ({ 'application/json': { schema } });
const reply = (description, schema) => ({ description, content: json(schema) });
const failure = description => reply(description, obj({ error: str }));
const id = { type: 'string', format: 'uuid' };
const analysis = { type: 'string', description: 'Combined analysis of up to 100 words.' };
const item = obj({ id, created_at: { type: 'string', format: 'date-time' }, analysis,
  passages: { type: 'array', items: obj({ position: { type: 'integer' }, body: str }) } });
const credentials = { required: true, content: json(obj({ email: { type: 'string', format: 'email' }, password: { type: 'string', format: 'password' } })) };

export function GET() {
  const paths = {
    '/api/submissions': {
      get: { summary: 'Read your submission history', parameters: [{ in: 'query', name: 'page', schema: { type: 'integer', minimum: 0, default: 0 } }],
        responses: { 200: reply('Up to ten submissions, newest first', obj({ items: { type: 'array', items: item }, hasMore: { type: 'boolean' } })),
          400: failure('Invalid page'), 401: failure('Sign in required'), 503: failure('Database unavailable') } },
      post: { summary: 'Analyze ten passages', description: 'Sign in to save your analysis, or initialize a browser cookie at /api/guest-trial to run one free analysis.',
        security: [{ bearer: [] }, {}], requestBody: { required: true, content: json(obj({ passages: { type: 'array', minItems: 10, maxItems: 10, items: { type: 'string', maxLength: 20000, description: '150–250 whitespace-separated words.' } } })) },
        responses: { 200: reply('Free guest analysis', obj({ analysis })), 201: reply('Analysis saved', obj({ id, analysis })), 400: failure('Invalid input'), 401: failure('Sign in or initialize free trial'),
          409: failure('Free analysis already in progress'),
          429: failure('AI quota reached'), 502: failure('AI unavailable'), 503: failure('Database or configuration unavailable') } }
    },
    '/api/guest-trial': { get: { summary: 'Initialize or check the free browser trial', security: [],
      responses: { 200: reply('Trial availability', obj({ available: { type: 'boolean' } })), 503: failure('Trial service unavailable') } } },
    '/api/openapi': { get: { summary: 'Read this OpenAPI document', security: [], responses: { 200: { description: 'OpenAPI 3 specification' } } } }
  };
  const authUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (authUrl) {
    for (const [endpoint, summary] of [['signup','Create an account'], ['token','Sign in with email and password'], ['logout','End the session']]) {
      const signout = endpoint === 'logout';
      paths['/auth/v1/' + endpoint] = { servers: [{ url: authUrl }], post: { summary, tags: ['Supabase Auth'],
        security: signout ? [{ bearer: [], publishableKey: [] }] : [{ publishableKey: [] }],
        ...(signout ? {} : { requestBody: credentials }),
        ...(endpoint === 'token' ? { parameters: [{ in: 'query', name: 'grant_type', required: true, schema: { type: 'string', enum: ['password'], default: 'password' } }] } : {}),
        responses: { [signout ? 204 : 200]: { description: signout ? 'Signed out' : 'User or session returned' }, default: { description: 'Authentication service error' } } } };
    }
  }
  return Response.json({ openapi: '3.0.3', info: { title: 'Folio API', version: '1.0.0', description: 'Sign in on the workspace to access saved history here, use Authorize with a Supabase access token, or initialize a free browser trial.' },
    components: { securitySchemes: { bearer: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' }, publishableKey: { type: 'apiKey', in: 'header', name: 'apikey' } } },
    security: [{ bearer: [] }], paths });
}
