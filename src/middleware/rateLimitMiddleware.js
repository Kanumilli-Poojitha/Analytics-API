// Rate Limiting Middleware - Sliding Window Log Algorithm
const { getRedisClient } = require('../redisClient');

const getClientIdentifier = (req) => {
  // Use API Key if available, otherwise fall back to IP address
  return req.client_id || req.ip || req.connection.remoteAddress;
};

const rateLimitMiddleware = async (req, res, next) => {
  try {
    const redis = getRedisClient();
    const clientId = getClientIdentifier(req);
    const rateLimitKey = `rate_limit:${clientId}`;
    const rateLimit = parseInt(process.env.RATE_LIMIT_REQUESTS, 10) || 10;
    const rateLimitWindow = parseInt(process.env.RATE_LIMIT_WINDOW_SECONDS, 10) || 60;
    const now = Date.now();
    const windowStart = now - rateLimitWindow * 1000;

    // Remove old timestamps outside the sliding window
    await redis.zRemRangeByScore(rateLimitKey, '-inf', windowStart);

    // Get current request count
    const requestCount = await redis.zCard(rateLimitKey);

    // Check if limit exceeded
    if (requestCount >= rateLimit) {
      // Get the oldest timestamp to calculate retry-after
      const oldestTimestamp = await redis.zRange(rateLimitKey, 0, 0);
      let retryAfter = rateLimitWindow;

      if (oldestTimestamp && oldestTimestamp.length > 0) {
        const oldestTime = parseInt(oldestTimestamp[0], 10);
        retryAfter = Math.ceil((oldestTime + rateLimitWindow * 1000 - now) / 1000);
      }

      res.set('X-RateLimit-Limit', rateLimit.toString());
      res.set('X-RateLimit-Remaining', '0');
      res.set('Retry-After', Math.max(1, retryAfter).toString());

      return res.status(429).json({
        error: 'Too Many Requests',
        message: `Rate limit exceeded: ${rateLimit} requests per ${rateLimitWindow} seconds`,
        retryAfter: Math.max(1, retryAfter),
      });
    }

    // Add current request timestamp
    await redis.zAdd(rateLimitKey, { score: now, value: now.toString() });
    // Set expiry on the key
    await redis.expire(rateLimitKey, rateLimitWindow);

    // Set rate limit headers for successful requests
    res.set('X-RateLimit-Limit', rateLimit.toString());
    res.set('X-RateLimit-Remaining', (rateLimit - requestCount - 1).toString());

    next();
  } catch (error) {
    console.error('Rate limit middleware error:', error);
    // Continue without rate limiting on error to avoid breaking the service
    next();
  }
};

module.exports = rateLimitMiddleware;
