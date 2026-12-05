'use client';
import Script from 'next/script';
import { createClient } from '@supabase/supabase-js';

export default function Docs() {
  async function initialize() {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    const db = url && key ? createClient(url, key) : null;
    window.SwaggerUIBundle({
      url: '/api/openapi', dom_id: '#swagger', validatorUrl: null,
      requestInterceptor: async request => {
        const target = new URL(request.url, location.origin);
        if (db && target.origin === location.origin && target.pathname === '/api/submissions' && !request.headers.Authorization) {
          const { data } = await db.auth.getSession();
          if (data.session) request.headers.Authorization = 'Bearer ' + data.session.access_token;
        }
        if (db && target.origin === new URL(url).origin && target.pathname.startsWith('/auth/v1/')) request.headers.apikey = key;
        return request;
      }
    });
  }
  return <><link rel="stylesheet" href="/swagger/swagger-ui.css"/><main className="docs"><p><a href="/">← Back to Folio</a></p><div id="swagger"/></main>
    <Script src="/swagger/swagger-ui-bundle.js" onReady={initialize}/></>;
}

