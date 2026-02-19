const redis = require('redis');

let client = null;

const initializeRedisClient = async () => {
  if (client) {
    return client;
  }

  const redisUrl = process.env.REDIS_URL || 'redis://redis:6379';

  try {
    client = redis.createClient({
      url: redisUrl,
      socket: {
        reconnectStrategy: (retries) => {
          if (retries > 10) {
            console.error('Max Redis reconnection attempts reached');
            return new Error('Max retries');
          }
          return retries * 50;
        },
      },
    });

    client.on('error', (err) => {
      console.error('Redis Client Error:', err);
    });

    client.on('connect', () => {
      console.log('✓ Redis client connected');
    });

    await client.connect();
    return client;
  } catch (error) {
    console.error('Failed to initialize Redis client:', error);
    throw error;
  }
};

const getRedisClient = () => {
  if (!client) {
    throw new Error('Redis client not initialized. Call initializeRedisClient() first.');
  }
  return client;
};

const disconnectRedis = async () => {
  if (client) {
    await client.quit();
    client = null;
  }
};

module.exports = {
  initializeRedisClient,
  getRedisClient,
  disconnectRedis,
};
