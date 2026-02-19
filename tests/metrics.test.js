const request = require('supertest');
const metricsService = require('../src/services/metricsService');
const { getDailyMetrics, getHourlyMetrics } = metricsService;

// Mock app for testing (we need to create a test version)
let app;

// Setup before all tests
beforeAll(async () => {
  process.env.REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';
  process.env.API_KEY = 'test_api_key_123';
  process.env.CACHE_TTL_SECONDS = '300';
  process.env.RATE_LIMIT_REQUESTS = '10';
  process.env.RATE_LIMIT_WINDOW_SECONDS = '60';

  // Import and create app after env is set
  app = require('../src/app');
});

describe('Metrics Service Unit Tests', () => {
  describe('getDailyMetrics', () => {
    test('should return all daily metrics when no filters provided', () => {
      const metrics = getDailyMetrics();
      expect(Array.isArray(metrics)).toBe(true);
      expect(metrics.length).toBeGreaterThan(0);
      expect(metrics[0]).toHaveProperty('date');
      expect(metrics[0]).toHaveProperty('users_active');
      expect(metrics[0]).toHaveProperty('page_views');
      expect(metrics[0]).toHaveProperty('revenue');
    });

    test('should filter metrics by start_date', () => {
      const startDate = '2024-12-15';
      const metrics = getDailyMetrics(startDate);
      const allMetrics = getDailyMetrics();

      expect(metrics.length).toBeLessThanOrEqual(allMetrics.length);
      metrics.forEach((metric) => {
        expect(metric.date).toGreaterThanOrEqual(startDate);
      });
    });

    test('should filter metrics by end_date', () => {
      const endDate = '2024-12-20';
      const metrics = getDailyMetrics(null, endDate);

      metrics.forEach((metric) => {
        expect(metric.date).toBeLessThanOrEqual(endDate);
      });
    });

    test('should filter metrics by both start_date and end_date', () => {
      const startDate = '2024-12-15';
      const endDate = '2024-12-20';
      const metrics = getDailyMetrics(startDate, endDate);

      metrics.forEach((metric) => {
        expect(metric.date).toBeGreaterThanOrEqual(startDate);
        expect(metric.date).toBeLessThanOrEqual(endDate);
      });
    });

    test('should throw error for invalid date format', () => {
      expect(() => {
        getDailyMetrics('2024/12/15');
      }).toThrow('Invalid date format');
    });

    test('should throw error when start_date is after end_date', () => {
      expect(() => {
        getDailyMetrics('2024-12-20', '2024-12-15');
      }).toThrow('start_date must not be after end_date');
    });
  });

  describe('getHourlyMetrics', () => {
    test('should return all hourly metrics when no filters provided', () => {
      const metrics = getHourlyMetrics();
      expect(Array.isArray(metrics)).toBe(true);
      expect(metrics.length).toBeGreaterThan(0);
      expect(metrics[0]).toHaveProperty('timestamp');
      expect(metrics[0]).toHaveProperty('users_active');
      expect(metrics[0]).toHaveProperty('page_views');
      expect(metrics[0]).toHaveProperty('revenue');
    });

    test('should filter hourly metrics by date range', () => {
      const startDate = '2025-02-16';
      const endDate = '2025-02-17';
      const metrics = getHourlyMetrics(startDate, endDate);

      metrics.forEach((metric) => {
        const metricDate = metric.timestamp.split('T')[0];
        expect(metricDate).toBeGreaterThanOrEqual(startDate);
        expect(metricDate).toBeLessThanOrEqual(endDate);
      });
    });
  });
});

describe('API Integration Tests', () => {
  describe('GET /api/v1/metrics/daily', () => {
    test('should return 200 and daily metrics', async () => {
      const response = await request(app).get('/api/v1/metrics/daily');

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('data');
      expect(Array.isArray(response.body.data)).toBe(true);
      expect(response.body).toHaveProperty('count');
    });

    test('should return metrics with cache status header', async () => {
      const response = await request(app).get('/api/v1/metrics/daily');

      expect(response.headers).toHaveProperty('x-cache-status');
      expect(['HIT', 'MISS']).toContain(response.headers['x-cache-status']);
    });

    test('should filter metrics by start_date query parameter', async () => {
      const response = await request(app)
        .get('/api/v1/metrics/daily')
        .query({ start_date: '2024-12-15' });

      expect(response.status).toBe(200);
      expect(response.body.startDate).toBe('2024-12-15');
      response.body.data.forEach((metric) => {
        expect(metric.date).toBeGreaterThanOrEqual('2024-12-15');
      });
    });

    test('should filter metrics by end_date query parameter', async () => {
      const response = await request(app)
        .get('/api/v1/metrics/daily')
        .query({ end_date: '2024-12-20' });

      expect(response.status).toBe(200);
      expect(response.body.endDate).toBe('2024-12-20');
      response.body.data.forEach((metric) => {
        expect(metric.date).toBeLessThanOrEqual('2024-12-20');
      });
    });

    test('should return 400 for invalid date format', async () => {
      const response = await request(app)
        .get('/api/v1/metrics/daily')
        .query({ start_date: 'invalid-date' });

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('error');
      expect(response.body).toHaveProperty('message');
    });

    test('should demonstrate caching with faster response on second request', async () => {
      // First request
      const start1 = Date.now();
      const response1 = await request(app).get('/api/v1/metrics/daily');
      const time1 = Date.now() - start1;

      // Second request (should be cached)
      const start2 = Date.now();
      const response2 = await request(app).get('/api/v1/metrics/daily');
      const time2 = Date.now() - start2;

      expect(response1.headers['x-cache-status']).toBe('MISS');
      expect(response2.headers['x-cache-status']).toBe('HIT');
      // Cached response should generally be faster
      expect(time2).toBeLessThanOrEqual(time1 + 100); // Allow some variance
    });
  });

  describe('GET /api/v1/metrics/hourly', () => {
    test('should return 200 and hourly metrics', async () => {
      const response = await request(app).get('/api/v1/metrics/hourly');

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('data');
      expect(Array.isArray(response.body.data)).toBe(true);
    });

    test('should include rate limit headers', async () => {
      const response = await request(app).get('/api/v1/metrics/hourly');

      expect(response.headers).toHaveProperty('x-ratelimit-limit');
      expect(response.headers).toHaveProperty('x-ratelimit-remaining');
    });

    test('should accept start_date and end_date filters', async () => {
      const response = await request(app)
        .get('/api/v1/metrics/hourly')
        .query({ start_date: '2025-02-16', end_date: '2025-02-17' });

      expect(response.status).toBe(200);
      response.body.data.forEach((metric) => {
        const metricDate = metric.timestamp.split('T')[0];
        expect(metricDate).toBeGreaterThanOrEqual('2025-02-16');
        expect(metricDate).toBeLessThanOrEqual('2025-02-17');
      });
    });
  });

  describe('POST /api/v1/cache/invalidate', () => {
    test('should return 401 without API key', async () => {
      const response = await request(app)
        .post('/api/v1/cache/invalidate');

      expect(response.status).toBe(401);
      expect(response.body).toHaveProperty('error');
    });

    test('should return 401 with invalid API key', async () => {
      const response = await request(app)
        .post('/api/v1/cache/invalidate')
        .set('X-API-Key', 'invalid_key');

      expect(response.status).toBe(401);
    });

    test('should return 200 with valid API key', async () => {
      const response = await request(app)
        .post('/api/v1/cache/invalidate')
        .set('X-API-Key', process.env.API_KEY);

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('message');
    });

    test('should invalidate cache', async () => {
      // Get metrics to populate cache
      const res1 = await request(app).get('/api/v1/metrics/daily');
      expect(res1.headers['x-cache-status']).toBe('MISS');

      // Second request should be cached
      const res2 = await request(app).get('/api/v1/metrics/daily');
      expect(res2.headers['x-cache-status']).toBe('HIT');

      // Invalidate cache
      await request(app)
        .post('/api/v1/cache/invalidate')
        .set('X-API-Key', process.env.API_KEY);

      // Next request should be a cache miss again
      const res3 = await request(app).get('/api/v1/metrics/daily');
      expect(res3.headers['x-cache-status']).toBe('MISS');
    });
  });

  describe('Rate Limiting Tests', () => {
    test('should allow requests within limit', async () => {
      const limit = parseInt(process.env.RATE_LIMIT_REQUESTS, 10);
      const responses = [];

      for (let i = 0; i < limit; i++) {
        const response = await request(app)
          .get('/api/v1/metrics/daily')
          .query({ test: `${i}` });
        responses.push(response);
      }

      responses.forEach((response, index) => {
        expect(response.status).toBe(200);
        expect(response.headers).toHaveProperty('x-ratelimit-limit');
        expect(response.headers).toHaveProperty('x-ratelimit-remaining');
      });
    });

    test('should return 429 when rate limit exceeded', async () => {
      const limit = parseInt(process.env.RATE_LIMIT_REQUESTS, 10);

      // Make requests to exceed limit
      for (let i = 0; i < limit + 2; i++) {
        await request(app)
          .get('/api/v1/metrics/daily')
          .query({ test: `limit_${i}` });
      }

      // Next request should be rate limited
      const response = await request(app)
        .get('/api/v1/metrics/daily')
        .query({ test: 'over_limit' });

      expect(response.status).toBe(429);
      expect(response.body).toHaveProperty('error', 'Too Many Requests');
    });

    test('should include rate limit headers in 429 response', async () => {
      const limit = parseInt(process.env.RATE_LIMIT_REQUESTS, 10);

      // Exceed rate limit
      for (let i = 0; i < limit + 1; i++) {
        await request(app)
          .get('/api/v1/metrics/hourly')
          .query({ test: `header_${i}` });
      }

      const response = await request(app)
        .get('/api/v1/metrics/hourly')
        .query({ test: 'header_check' });

      expect(response.status).toBe(429);
      expect(response.headers).toHaveProperty('x-ratelimit-limit');
      expect(response.headers['x-ratelimit-remaining']).toBe('0');
      expect(response.headers).toHaveProperty('retry-after');
    });
  });

  describe('Health Check', () => {
    test('should return 200 for health check', async () => {
      const response = await request(app).get('/health');

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('status', 'healthy');
      expect(response.body).toHaveProperty('timestamp');
    });
  });

  describe('404 Handling', () => {
    test('should return 404 for non-existent endpoint', async () => {
      const response = await request(app).get('/api/v1/nonexistent');

      expect(response.status).toBe(404);
      expect(response.body).toHaveProperty('error', 'Not Found');
    });
  });
});
