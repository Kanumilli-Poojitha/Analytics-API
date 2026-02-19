# Architecture Documentation - Analytics API

## System Design Overview

The Analytics API is built with a modular, layered architecture designed for scalability, maintainability, and production-readiness.

```
┌──────────────────────────────────────────────────────────────────┐
│                         API Clients                               │
└───────────────────────────────┬──────────────────────────────────┘
                               │
┌──────────────────────────────▼──────────────────────────────────┐
│                    Express.js Router                              │
│  (/api/v1/metrics/daily, /api/v1/metrics/hourly, /cache/inv)   │
└───────────────────────────────┬──────────────────────────────────┘
                               │
┌──────────────────────────────▼──────────────────────────────────┐
│              Middleware Stack (Applied in Order)                  │
├──────────────────────────────────────────────────────────────────┤
│ 1. Express.json() - Parse JSON bodies                             │
│ 2. Rate Limiting Middleware - Check & enforce request limits     │
│ 3. Cache Middleware - Check Redis for cached response            │
│ 4. Auth Middleware - Validate X-API-Key (protected endpoints)    │
└───────────────────────────────┬──────────────────────────────────┘
                               │
┌──────────────────────────────▼──────────────────────────────────┐
│               Route Handlers (Handler Functions)                  │
│  - GET /api/v1/metrics/daily                                     │
│  - GET /api/v1/metrics/hourly                                    │
│  - POST /api/v1/cache/invalidate                                 │
│  - GET /health                                                    │
└───────────────────────────────┬──────────────────────────────────┘
                               │
┌──────────────────────────────▼──────────────────────────────────┐
│             Business Logic Layer (Services)                       │
│  - Metrics Service: Filter & aggregate mock data                 │
│  - Cache Service: Key generation & validation                    │
│  - Rate Limit Service: Algorithm implementation                  │
└───────────────────────────────┬──────────────────────────────────┘
                               │
┌──────────────────────────────▼──────────────────────────────────┐
│              Data Access Layer                                    │
├──────────────────────────────────────────────────────────────────┤
│  ┌─────────────────────┐           ┌──────────────────────────┐  │
│  │  Mock Data Service  │           │   Redis Client            │  │
│  │  (In-Memory Data)   │           │   (State Management)      │  │
│  │  - dailyMetrics[]   │           │   - Cache Entries         │  │
│  │  - hourlyMetrics[]  │           │   - Rate Limit Counters  │  │
│  └─────────────────────┘           └──────────────────────────┘  │
└───────────────────────────────┬──────────────────────────────────┘
                               │
┌──────────────────────────────▼──────────────────────────────────┐
│                  External Services                                │
├──────────────────────────────────────────────────────────────────┤
│  ┌──────────────────────────────────────────────────────────┐   │
│  │           Redis (Distributed Cache Store)                │   │
│  │  - In-Memory data store for performance                  │   │
│  │  - Persistence: AOF/RDB                                  │   │
│  │  - TTL-based expiration                                  │   │
│  │  - Support for data structures: Strings, SortedSets      │   │
│  └──────────────────────────────────────────────────────────┘   │
└──────────────────────────────────────────────────────────────────┘
```

---

## Component Architecture

### 1. Express Application (`src/app.js`)

**Responsibility**: HTTP server setup, middleware registration, route binding

**Key Functions**:
- Initialize Express application
- Register middleware in proper order
- Mount route handlers
- Health check endpoint
- Graceful shutdown handling
- Error handling

**Dependencies**:
- `express` - Web framework
- `redisClient` - Cache client
- `metricsService` - Data source
- All middleware modules

**Flow**:
```
app.listen() → Middleware Stack → Route Handler → Response
```

---

### 2. Redis Client (`src/redisClient.js`)

**Responsibility**: Redis connectivity, connection pooling, error handling

**Key Functions**:
- Initialize Redis connection
- Connection pool management
- Retry strategy implementation
- Graceful disconnect

**Exported Methods**:
```javascript
initializeRedisClient()  // Call at startup
getRedisClient()         // Get connected client
disconnectRedis()        // Call at shutdown
```

**Error Recovery**:
- Automatic retry with exponential backoff
- Max 10 retries before failure
- Connection state logging

---

### 3. Metrics Service (`src/services/metricsService.js`)

**Responsibility**: Mock data generation, validation, filtering

**Data Structures**:
```javascript
// Daily Metrics (109 days: 2024-11-01 to 2025-02-17)
[
  { date: "2024-11-01", users_active: 245, page_views: 3421, revenue: 542.75 },
  ...
]

// Hourly Metrics (72 hours: 2025-02-15 to 2025-02-17)
[
  { timestamp: "2025-02-15T00:00:00Z", users_active: 45, page_views: 623, revenue: 92.50 },
  ...
]
```

**Key Functions**:
```javascript
getDailyMetrics(startDate, endDate)      // Get & filter daily metrics
getHourlyMetrics(startDate, endDate)     // Get & filter hourly metrics
validateDate(dateString)                 // Validate YYYY-MM-DD format
initializeMetrics()                      // Lazy init on first call
```

**Validation Logic**:
- Date format: YYYY-MM-DD (regex validation)
- Date value: Valid calendar date
- Range: start_date ≤ end_date

---

### 4. Middleware Stack

#### 4.1 Rate Limiting Middleware (`src/middleware/rateLimitMiddleware.js`)

**Algorithm**: Sliding Window Log

**Data Structure in Redis**:
```
Key: rate_limit:{clientId}
Type: Sorted Set (ZSET)
Members: {score: timestamp, value: timestamp_string}

Example:
rate_limit:my_api_key → {
  1708162200000: "1708162200000",
  1708162205000: "1708162205000",
  1708162210000: "1708162210000"
}
```

**Algorithm Steps**:
1. Get client identifier (API Key or IP)
2. Generate rate limit key
3. Remove timestamps older than window (O(log N))
4. Get current count (O(1))
5. Compare against limit
6. Add current timestamp if allowed (O(log N))
7. Set key expiry

**Time Complexity**: O(log N) per request

**Key Operations**:
```javascript
await redis.zRemRangeByScore(key, '-inf', windowStart)  // Remove old entries
const count = await redis.zCard(key)                     // Get count
await redis.zAdd(key, { score: now, value: now })       // Add entry
await redis.expire(key, rateLimitWindow)                 // Set TTL
```

**Response Headers**:
```
X-RateLimit-Limit: 10
X-RateLimit-Remaining: 7
Retry-After: 45 (only in 429 response)
```

#### 4.2 Cache Middleware (`src/middleware/cacheMiddleware.js`)

**Pattern**: Cache-Aside (Lazy Loading)

**Cache Key Generation**:
```javascript
generateCacheKey(req) {
  const path = req.path              // e.g., "/api/v1/metrics/daily"
  const query = JSON.stringify(req.query)  // e.g., '{"start_date":"2024-12-15"}'
  return `cache:${path}:${query}`    // Deterministic key
}

// Example cache keys:
// cache:/api/v1/metrics/daily:{}
// cache:/api/v1/metrics/daily:{"start_date":"2024-12-15"}
// cache:/api/v1/metrics/daily:{"start_date":"2024-12-15","end_date":"2024-12-20"}
```

**Flow Diagram**:
```
GET Request
    ↓
Calculate Cache Key
    ↓
Check Redis: redis.get(cacheKey)
    ├→ EXISTS (HIT)
    │   ├→ Parse JSON
    │   ├→ Add X-Cache-Status: HIT header
    │   └→ Return Cached Response
    │
    └→ NOT EXISTS (MISS)
        ├→ Continue to Handler
        ├→ Intercept res.json()
        ├→ Store Response: redis.setEx(key, ttl, data)
        ├→ Add X-Cache-Status: MISS header
        └→ Return Response
```

**TTL Management**:
- Default TTL: 300 seconds (5 minutes)
- Minimum TTL: 60 seconds
- Configurable via `CACHE_TTL_SECONDS`
- Redis automatically removes expired keys

#### 4.3 Authentication Middleware (`src/middleware/authMiddleware.js`)

**Security Method**: API Key validation

**Header Validation**:
```javascript
const apiKey = req.headers['x-api-key']
const validApiKey = process.env.API_KEY

if (!apiKey) → 401 Unauthorized: "Missing X-API-Key header"
if (apiKey !== validApiKey) → 401 Unauthorized: "Invalid API key"
```

**Applied To**:
- POST /api/v1/cache/invalidate (protected endpoint)

**Client Identification**:
- Sets `req.client_id` for use by rate limiter
- Used as part of rate limit key

---

### 5. Route Handlers (`src/routes/metrics.js`)

#### GET /api/v1/metrics/daily

**Parameters**:
| Name | Type | Required | Format | Example |
|------|------|----------|--------|---------|
| start_date | string | No | YYYY-MM-DD | 2024-12-15 |
| end_date | string | No | YYYY-MM-DD | 2024-12-20 |

**Handler Logic**:
```
1. Extract query parameters
2. Call metricsService.getDailyMetrics(start_date, end_date)
3. Return JSON response with count and metadata
4. Catch validation errors → 400 Bad Request
```

**Response Structure**:
```json
{
  "success": true,
  "data": [...],
  "count": 50,
  "startDate": "2024-12-15",
  "endDate": "2024-12-20"
}
```

#### GET /api/v1/metrics/hourly

**Same as daily metrics but for hourly data**

#### POST /api/v1/cache/invalidate

**Authentication**: Required (authMiddleware)

**Handler Logic**:
```
1. Validate API key (authMiddleware)
2. Call invalidateCachePattern('cache:*')
3. Redis: Get all keys matching pattern
4. Redis: Delete matched keys
5. Return count of deleted keys
```

**Response Structure**:
```json
{
  "success": true,
  "message": "Cache invalidated successfully",
  "keysDeleted": 5
}
```

---

## Data Flow Examples

### Example 1: First Request (Cache MISS)

```
Client Request: GET /api/v1/metrics/daily?start_date=2024-12-15

1. Express Router → Route matches

2. Rate Limit Middleware
   - Get client ID (IP: 192.168.1.1)
   - Check rate_limit:192.168.1.1 in Redis
   - Count = 0 (first request)
   - Add timestamp to ZSET
   - Continue (within limit)

3. Cache Middleware
   - Generate key: cache:/api/v1/metrics/daily:{"start_date":"2024-12-15"}
   - Check Redis: NOT FOUND
   - Cache MISS
   - Continue to handler

4. Route Handler: GET /api/v1/metrics/daily
   - Extract: start_date = "2024-12-15"
   - Call: metricsService.getDailyMetrics("2024-12-15")
   - Filter metrics from 2024-12-15 onwards
   - Return data

5. Cache Middleware (post-response)
   - Intercept res.json()
   - Store in Redis: setEx(cache_key, 300, JSON stringified data)

6. Response to Client
   - X-Cache-Status: MISS
   - X-RateLimit-Limit: 10
   - X-RateLimit-Remaining: 9
   - Response time: ~50-100ms
```

### Example 2: Second Request (Cache HIT)

```
Client Request: GET /api/v1/metrics/daily?start_date=2024-12-15

1. Rate Limit Middleware (same as before)
   - Remaining: 8 requests

2. Cache Middleware
   - Generate key (deterministic): cache:/api/v1/metrics/daily:{"start_date":"2024-12-15"}
   - Check Redis: FOUND
   - Parse cached JSON
   - Return immediately

3. Response to Client (no handler called)
   - X-Cache-Status: HIT
   - X-RateLimit-Limit: 10
   - X-RateLimit-Remaining: 8
   - Response time: ~5-15ms (5-10x faster!)
```

### Example 3: Rate Limit Exceeded

```
Client Request #11 (within same client, within 60 seconds)

1. Rate Limit Middleware
   - Get client ID (same IP/key)
   - Check rate_limit:{clientId}
   - Remove old timestamps (none outside 60s window)
   - Count = 10 (limit reached)

2. Rate Limit Enforcement
   - Request count (10) >= Limit (10)
   - Calculate Retry-After (remaining time)
   - Return 429 response immediately
   - Response headers:
     - X-RateLimit-Limit: 10
     - X-RateLimit-Remaining: 0
     - Retry-After: 45

3. Response
   {
     "error": "Too Many Requests",
     "message": "Rate limit exceeded: 10 requests per 60 seconds",
     "retryAfter": 45
   }
```

---

## Performance Characteristics

### Request Processing Time

```
Cache HIT Path:
  Express Parse (0.5ms)
  → Rate Limit Check (1ms)
  → Cache Key Generation (0.1ms)
  → Redis Lookup (2ms)
  → Response Send (1ms)
  ──────────────────
  Total: ~5-15ms

Cache MISS Path:
  Express Parse (0.5ms)
  → Rate Limit Check (1ms)
  → Cache Key Generation (0.1ms)
  → Redis Lookup (2ms)
  → Route Handler (20-30ms)
    - Mock Data Service (15-25ms)
    - JSON Generation (5-10ms)
  → Cache Storage (1ms)
  → Response Send (1ms)
  ──────────────────
  Total: ~50-100ms

Speedup Factor: 5-10x for cache hits
```

### Redis Operations Complexity

| Operation | Redis Cmd | Complexity | Notes |
|-----------|-----------|-----------|-------|
| Rate Limit: Remove old | ZREMRANGEBYSCORE | O(log N) | Efficient |
| Rate Limit: Get count | ZCARD | O(1) | Constant time |
| Rate Limit: Add request | ZADD | O(log N) | Balanced tree |
| Cache Get | GET | O(1) | Direct lookup |
| Cache Set | SETEX | O(1) | Direct write + TTL |
| Cache Invalidate | DEL (multiple) | O(N) | Linear in key count |

---

## Scalability Architecture

### Single Instance (Development)

```
┌─────────────────────────┐
│    API Instance 1       │
│  Port 8080              │
│  Rate Limit Key: IP     │
└────────┬────────────────┘
         │
         ▼
    Redis Instance
    (Shared State)
```

### Multiple Instances (Production)

```
┌──────────────────────────────────────────────────┐
│          Load Balancer                           │
│  (Round-robin or Sticky Session)                 │
└───┬─────────────────┬──────────────────┬────────┘
    │                 │                  │
    ▼                 ▼                  ▼
┌──────────┐    ┌──────────┐    ┌──────────┐
│ API Inst │    │ API Inst │    │ API Inst │
│    1     │    │    2     │    │    3     │
│ :8080    │    │ :8081    │    │ :8082    │
└────┬─────┘    └────┬─────┘    └────┬─────┘
     │               │              │
     └───────────────┼──────────────┘
                     │
                     ▼
              ┌─────────────────┐
              │ Shared Redis    │
              │ :6379           │
              │ (Cluster/Sentinel|
              │  options)       │
              └─────────────────┘
```

**Benefits**:
- **Distributed Rate Limiting**: All instances check same Redis state
- **Unified Caching**: Shared cache across instances
- **Horizontal Scaling**: Add instances without changes
- **No State on Instances**: All state in Redis

---

## Deployment Architecture

### Docker Compose (Development/Testing)

```yaml
services:
  analytics-api:
    build: .
    ports: 8080:8080
    depends_on:
      redis:
        condition: service_healthy
    healthcheck: /health endpoint
    networks: analytics-network

  redis:
    image: redis:6-alpine
    ports: 6379:6379
    healthcheck: redis-cli ping
    networks: analytics-network
```

### Production Deployment Options

#### Option 1: Kubernetes

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: analytics-api
spec:
  replicas: 3
  selector:
    matchLabels:
      app: analytics-api
  template:
    metadata:
      labels:
        app: analytics-api
    spec:
      containers:
      - name: api
        image: analytics-api:latest
        ports:
        - containerPort: 8080
        env:
        - name: REDIS_URL
          value: redis://redis-cluster:6379
```

#### Option 2: AWS ECS

```json
{
  "family": "analytics-api",
  "containers": [
    {
      "name": "analytics-api",
      "image": "analytics-api:latest",
      "portMappings": [{"containerPort": 8080}],
      "environment": [
        {"name": "REDIS_URL", "value": "redis://elasticache:6379"}
      ]
    }
  ]
}
```

---

## Security Architecture

### Authentication Flow

```
Request with X-API-Key
    ↓
Protected Endpoint? (e.g., POST /cache/invalidate)
    ├→ YES: authMiddleware
    │   ├→ Extract X-API-Key
    │   ├→ Compare with process.env.API_KEY
    │   ├→ Valid? → Continue
    │   └→ Invalid? → 401 Unauthorized
    │
    └→ NO: Continue to handler
```

### Rate Limiting as Security

```
DDoS/Abuse Attack
    ↓
Rate Limit Middleware
    ├→ Get attacker identifier
    ├→ Increment counter
    ├→ Limit exceeded? → 429 Too Many Requests
    └→ Stop processing (save resources)
```

### Input Validation

```
User Input (dates)
    ↓
Format Validation (YYYY-MM-DD)
    ├→ Valid? → Continue
    └→ Invalid? → 400 Bad Request

Date Value Validation
    ├→ Valid calendar date? → Continue
    └→ Invalid? → 400 Bad Request

Range Validation
    ├→ start_date ≤ end_date? → Continue
    └→ Invalid? → 400 Bad Request
```

---

## Error Handling Strategy

### Error Propagation

```
Handler (Route)
    │
    ├→ Validation Error (syncronous)
    │   └→ catch → 400 Bad Request
    │
    ├→ Service Error (async)
    │   └→ catch → 500 Internal Server Error
    │
    └→ Rate Limit Error (async)
        └→ throw → 429 Too Many Requests
```

### Error Response Format

```json
{
  "error": "Error Type",
  "message": "Human-readable description",
  "retryAfter": 45  // Only in 429 responses
}
```

### No Error Leakage

- No stack traces in responses
- No internal implementation details
- No sensitive information
- Generic messages for security

---

## Monitoring and Observability

### Key Metrics to Monitor

1. **Cache Metrics**
   - Cache hit rate (percentage)
   - Average response time (cached vs uncached)
   - TTL effectiveness

2. **Rate Limiting Metrics**
   - Requests denied (429 count)
   - Limit hits per client
   - Rate limit window utilization

3. **Performance Metrics**
   - Request latency percentiles (p50, p95, p99)
   - Throughput (requests/sec)
   - Error rate percentage

4. **Redis Metrics**
   - Connection count
   - Memory usage
   - Operations per second
   - Eviction rate

---

## Conclusion

The Analytics API architecture is designed for:

✅ **Scalability**: Horizontal scaling with shared Redis state  
✅ **Performance**: Cache-aside pattern with 5-10x speedup  
✅ **Security**: API key auth, rate limiting, input validation  
✅ **Reliability**: Health checks, error handling, graceful degradation  
✅ **Maintainability**: Modular components, clean separation of concerns  
✅ **Observability**: Clear logging and monitoring points  

The system can handle production workloads while remaining operationally simple and cost-effective.