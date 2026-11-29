import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { socketCorsOrigin } from '../websocket.js';

// Unitario (sin BD): el WebSocket usa el mismo criterio de CORS que la API REST.
describe('CORS del WebSocket', () => {
  const saved = { NODE_ENV: process.env.NODE_ENV, CLIENT_URL: process.env.CLIENT_URL };
  afterEach(() => {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  it('en desarrollo sin CLIENT_URL solo permite el Vite local', () => {
    delete process.env.NODE_ENV;
    delete process.env.CLIENT_URL;
    assert.deepEqual(socketCorsOrigin(), ['http://localhost:5173', 'http://127.0.0.1:5173']);
  });

  it('en producción sin CLIENT_URL no permite orígenes cruzados', () => {
    process.env.NODE_ENV = 'production';
    delete process.env.CLIENT_URL;
    assert.equal(socketCorsOrigin(), false);
  });

  it('usa CLIENT_URL cuando está definida', () => {
    process.env.NODE_ENV = 'production';
    process.env.CLIENT_URL = 'https://codementor.example';
    assert.equal(socketCorsOrigin(), 'https://codementor.example');
  });
});
