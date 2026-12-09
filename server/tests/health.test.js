// Load Supertest to send HTTP requests directly to the Express app without binding a real port.
const request = require('supertest');

// Import the unstarted Express app so Jest can test its routes cleanly and exit without open handles.
const app = require('../app');

// Group health-check endpoint tests to verify the walking skeleton responds as expected.
describe('GET /api/health', () => {
  // Confirm the health route returns HTTP 200 and the expected JSON payload.
  it('returns status ok', async () => {
    const response = await request(app).get('/api/health');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });
});
