require('dotenv').config();
const express = require('express');
const { initializeRedisClient, disconnectRedis } = require('./redisClient');
const { initializeMetrics } = require('./services/metricsService');
const { cacheMiddleware } = require('./middleware/cacheMiddleware');
const rateLimitMiddleware = require('./middleware/rateLimitMiddleware');
const metricsRoutes = require('./routes/metrics');

const app = express();
const PORT = process.env.PORT || 8080;

// Middleware
app.use(express.json());

// Health check endpoint
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
  });
});

// Apply rate limiting and caching to metrics endpoints
app.use('/api/v1/metrics/', rateLimitMiddleware);
app.use('/api/v1/metrics/', cacheMiddleware);

// Routes - metrics endpoints at /api/v1/metrics
app.use('/api/v1/metrics', metricsRoutes);

// Cache invalidation route at /api/v1/cache/invalidate
const authMiddleware = require('./middleware/authMiddleware');
const { invalidateCachePattern } = require('./middleware/cacheMiddleware');

app.post('/api/v1/cache/invalidate', authMiddleware, async (req, res) => {
  try {
    const deletedCount = await invalidateCachePattern('cache:*');
    res.json({
      success: true,
      message: 'Cache invalidated successfully',
      keysDeleted: deletedCount,
    });
  } catch (error) {
    console.error('Error invalidating cache:', error);
    res.status(500).json({
      error: 'Internal Server Error',
      message: 'Failed to invalidate cache',
    });
  }
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    error: 'Not Found',
    message: `Endpoint ${req.method} ${req.path} not found`,
  });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error('Global error handler:', err);
  res.status(err.status || 500).json({
    error: err.error || 'Internal Server Error',
    message: err.message || 'An unexpected error occurred',
  });
});

// Initialize application
const startServer = async () => {
  try {
    console.log('Initializing Redis connection...');
    await initializeRedisClient();
    console.log('✓ Redis connected');

    console.log('Initializing mock metrics data...');
    initializeMetrics();
    console.log('✓ Mock data initialized');

    app.listen(PORT, '0.0.0.0', () => {
      console.log(`✓ Server running on http://0.0.0.0:${PORT}`);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
};

// Graceful shutdown
process.on('SIGTERM', async () => {
  console.log('SIGTERM received, shutting down gracefully...');
  await disconnectRedis();
  process.exit(0);
});

process.on('SIGINT', async () => {
  console.log('SIGINT received, shutting down gracefully...');
  await disconnectRedis();
  process.exit(0);
});

// Start the server
startServer();

module.exports = app;
