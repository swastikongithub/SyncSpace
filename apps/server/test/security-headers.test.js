import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { readConfig } from '../src/config.js';
import { securityHeaders } from '../src/http/security.js';

const BASE = { NODE_ENV: 'test', MONGODB_URI: 'mongodb://127.0.0.1:1/x', APP_ORIGINS: 'http://localhost:5173' };

async function policy(config) {
  const app = express();
  app.use(securityHeaders({ allowedOrigins: config.allowedOrigins, httpsOnly: false }));
  app.get('/', (req, res) => res.send('ok'));
  const response = await request(app).get('/');
  return Object.fromEntries(
    response.headers['content-security-policy'].split(';').map((directive) => {
      const [name, ...values] = directive.trim().split(/\s+/);
      return [name, values];
    }),
  );
}

describe('content security policy', () => {
  it('allows only this origin, and no WebAssembly compilation', async () => {
    const config = readConfig(BASE);
    const csp = await policy(config);
    expect(csp['script-src']).toEqual(["'self'"]);
    expect(csp['connect-src']).toEqual(["'self'", 'ws://localhost:5173']);
    expect(csp['img-src']).toEqual(["'self'", 'data:', 'blob:']);
    expect(csp['font-src']).toEqual(["'self'"]);
  });
});
