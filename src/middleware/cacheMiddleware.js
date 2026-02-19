// Cache-Aside Pattern Middleware
const { getRedisClient } = require('../redisClient');

const generateCacheKey = (req) => {
  const { path, query } = req;
  const queryString = JSON.stringify(query);
  return `cache:${path}:${queryString}`;
};

const cacheMiddleware = async (req, res, next) => {
  // Skip caching for non-GET requests
  if (req.method !== 'GET') {
    return next();
  }

  try {
    const redis = getRedisClient();
    const cacheKey = generateCacheKey(req);
    const cachedData = await redis.get(cacheKey);

    if (cachedData) {
      res.set('X-Cache-Status', 'HIT');
      return res.json(JSON.parse(cachedData));
    }

    // Intercept res.json to cache the response
    const originalJson = res.json.bind(res);
    res.json = function (data) {
      // Cache the response with TTL
      const cacheTtl = parseInt(process.env.CACHE_TTL_SECONDS, 10) || 300;
      redis.setEx(cacheKey, cacheTtl, JSON.stringify(data)).catch((err) => {
        console.error('Cache set error:', err);
      });

      res.set('X-Cache-Status', 'MISS');
      return originalJson(data);
    };

    next();
  } catch (error) {
    console.error('Cache middleware error:', error);
    // Continue without caching on error
    next();
  }
};

const invalidateCachePattern = async (pattern) => {
  try {
    const redis = getRedisClient();
    const keys = await redis.keys(pattern);

    if (keys.length > 0) {
      await redis.del(keys);
      return keys.length;
    }
    return 0;
  } catch (error) {
    console.error('Cache invalidation error:', error);
    throw error;
  }
};

module.exports = {
  cacheMiddleware,
  invalidateCachePattern,
  generateCacheKey,
};
