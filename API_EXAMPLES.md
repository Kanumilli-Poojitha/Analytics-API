# API Examples and Testing Guide

This document provides practical examples of how to test and use the Analytics API.

## Prerequisites

- API running on `http://localhost:8080`
- curl or Postman installed
- API Key: `your_super_secret_api_key_123` (from `.env.example`)

---

## 1. Health Check

### Test API Health

```bash
curl -X GET http://localhost:8080/health
```

**Response:**
```json
{
  "status": "healthy",
  "timestamp": "2025-02-17T10:30:45.123Z"
}
```

---

## 2. Get Daily Metrics

### Get All Daily Metrics

```bash
curl -X GET http://localhost:8080/api/v1/metrics/daily
```

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "date": "2024-11-01",
      "users_active": 245,
      "page_views": 3421,
      "revenue": 542.75
    },
    {
      "date": "2024-11-02",
      "users_active": 312,
      "page_views": 4156,
      "revenue": 623.50
    }
    // ... more entries
  ],
  "count": 109,
  "startDate": null,
  "endDate": null
}
```

### Get Daily Metrics for Specific Date Range

```bash
curl -X GET "http://localhost:8080/api/v1/metrics/daily?start_date=2024-12-01&end_date=2024-12-10"
```

### Get Daily Metrics Starting from a Date

```bash
curl -X GET "http://localhost:8080/api/v1/metrics/daily?start_date=2025-02-01"
```

### Get Daily Metrics Until a Date

```bash
curl -X GET "http://localhost:8080/api/v1/metrics/daily?end_date=2024-12-31"
```

### With Verbose Output (see headers)

```bash
curl -v -X GET http://localhost:8080/api/v1/metrics/daily
```

**Response Headers:**
```
< HTTP/1.1 200 OK
< X-Cache-Status: HIT
< X-RateLimit-Limit: 10
< X-RateLimit-Remaining: 9
```

---

## 3. Get Hourly Metrics

### Get All Hourly Metrics

```bash
curl -X GET http://localhost:8080/api/v1/metrics/hourly
```

### Get Hourly Metrics for Date Range

```bash
curl -X GET "http://localhost:8080/api/v1/metrics/hourly?start_date=2025-02-16&end_date=2025-02-17"
```

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "timestamp": "2025-02-16T00:00:00.000Z",
      "users_active": 45,
      "page_views": 623,
      "revenue": 92.50
    },
    {
      "timestamp": "2025-02-16T01:00:00.000Z",
      "users_active": 52,
      "page_views": 714,
      "revenue": 105.75
    }
  ],
  "count": 48,
  "startDate": "2025-02-16",
  "endDate": "2025-02-17"
}
```

---

## 4. Caching Behavior

### First Request (Cache MISS)

```bash
curl -v -X GET http://localhost:8080/api/v1/metrics/daily?start_date=2024-12-15
```

**Headers:**
```
< X-Cache-Status: MISS
```

**Note**: Slower response (50-100ms) as data is computed and stored in Redis.

### Second Request (Cache HIT)

```bash
curl -v -X GET http://localhost:8080/api/v1/metrics/daily?start_date=2024-12-15
```

**Headers:**
```
< X-Cache-Status: HIT
```

**Note**: Faster response (5-15ms) as data is served from Redis cache.

### Invalidate Cache

```bash
curl -X POST http://localhost:8080/api/v1/cache/invalidate \
  -H "X-API-Key: your_super_secret_api_key_123"
```

**Response:**
```json
{
  "success": true,
  "message": "Cache invalidated successfully",
  "keysDeleted": 3
}
```

### After Invalidation (Cache MISS Again)

```bash
curl -v -X GET http://localhost:8080/api/v1/metrics/daily?start_date=2024-12-15
```

**Headers:**
```
< X-Cache-Status: MISS
```

---

## 5. Rate Limiting

### Normal Requests (Within Limit)

```bash
# Request 1-10 (all succeed)
for i in {1..10}; do
  curl -X GET http://localhost:8080/api/v1/metrics/daily?req=$i
done
```

**Response (200 OK):**
```
X-RateLimit-Limit: 10
X-RateLimit-Remaining: 9
X-RateLimit-Remaining: 8
X-RateLimit-Remaining: 7
...
X-RateLimit-Remaining: 0
```

### Exceeding Rate Limit

```bash
curl -v -X GET http://localhost:8080/api/v1/metrics/daily?req=11
```

**Response (429 Too Many Requests):**
```json
{
  "error": "Too Many Requests",
  "message": "Rate limit exceeded: 10 requests per 60 seconds",
  "retryAfter": 45
}
```

**Response Headers:**
```
< HTTP/1.1 429 Too Many Requests
< X-RateLimit-Limit: 10
< X-RateLimit-Remaining: 0
< Retry-After: 45
```

### Multiple Clients (Different IP)

Each client has their own rate limit:

```bash
# Client 1 (curl from terminal)
curl http://localhost:8080/api/v1/metrics/daily

# Client 2 (curl from script with different IP)
docker exec -it analytics-api-container curl http://localhost:8080/api/v1/metrics/daily
```

Both clients have independent rate limits.

### Authenticated Client (Using API Key)

```bash
# Without API Key (IP-based limits)
for i in {1..10}; do
  curl -X GET "http://localhost:8080/api/v1/metrics/daily?req=$i"
done

# With API Key (API Key-based limits, separate from IP limits)
for i in {1..10}; do
  curl -X GET "http://localhost:8080/api/v1/metrics/daily?req=$i" \
    -H "X-API-Key: your_super_secret_api_key_123"
done
```

---

## 6. Authentication

### Valid API Key

```bash
curl -X POST http://localhost:8080/api/v1/cache/invalidate \
  -H "X-API-Key: your_super_secret_api_key_123"
```

**Response (200 OK):**
```json
{
  "success": true,
  "message": "Cache invalidated successfully",
  "keysDeleted": 5
}
```

### Missing API Key

```bash
curl -X POST http://localhost:8080/api/v1/cache/invalidate
```

**Response (401 Unauthorized):**
```json
{
  "error": "Unauthorized",
  "message": "Missing X-API-Key header"
}
```

### Invalid API Key

```bash
curl -X POST http://localhost:8080/api/v1/cache/invalidate \
  -H "X-API-Key: wrong_api_key"
```

**Response (401 Unauthorized):**
```json
{
  "error": "Unauthorized",
  "message": "Invalid API key"
}
```

---

## 7. Input Validation

### Invalid Date Format

```bash
curl -X GET "http://localhost:8080/api/v1/metrics/daily?start_date=2024/12/15"
```

**Response (400 Bad Request):**
```json
{
  "error": "Internal Server Error",
  "message": "Invalid date format: 2024/12/15. Expected YYYY-MM-DD"
}
```

### Invalid Date Value

```bash
curl -X GET "http://localhost:8080/api/v1/metrics/daily?start_date=2024-13-40"
```

**Response (400 Bad Request):**
```json
{
  "error": "Internal Server Error",
  "message": "Invalid date: 2024-13-40"
}
```

### Start Date After End Date

```bash
curl -X GET "http://localhost:8080/api/v1/metrics/daily?start_date=2024-12-20&end_date=2024-12-15"
```

**Response (400 Bad Request):**
```json
{
  "error": "Internal Server Error",
  "message": "start_date must not be after end_date"
}
```

---

## 8. Error Handling

### Not Found Endpoint

```bash
curl -v -X GET http://localhost:8080/api/v1/nonexistent
```

**Response (404 Not Found):**
```json
{
  "error": "Not Found",
  "message": "Endpoint GET /api/v1/nonexistent not found"
}
```

---

## 9. Performance Testing Script

### Bash Script to Test Caching Performance

```bash
#!/bin/bash

echo "=== Performance Test: Caching Impact ==="

# Test 1: First request (Cache MISS)
echo -e "\n1. First Request (Cache MISS):"
time curl -s -X GET "http://localhost:8080/api/v1/metrics/daily?start_date=2024-12-15" > /dev/null

# Test 2: Second request (Cache HIT)
echo -e "\n2. Second Request (Cache HIT):"
time curl -s -X GET "http://localhost:8080/api/v1/metrics/daily?start_date=2024-12-15" > /dev/null

# Test 3: Invalidate cache
echo -e "\n3. Invalidate Cache:"
curl -s -X POST http://localhost:8080/api/v1/cache/invalidate \
  -H "X-API-Key: your_super_secret_api_key_123" | jq '.'

# Test 4: After invalidation (Cache MISS again)
echo -e "\n4. After Invalidation (Cache MISS again):"
time curl -s -X GET "http://localhost:8080/api/v1/metrics/daily?start_date=2024-12-15" > /dev/null

echo -e "\n✓ Performance test complete"
```

### Rate Limiting Test Script

```bash
#!/bin/bash

echo "=== Rate Limiting Test ==="

# Make 15 requests
for i in {1..15}; do
  response=$(curl -s -w "\nHTTP_STATUS:%{http_code}" -X GET "http://localhost:8080/api/v1/metrics/daily?req=$i")
  status=$(echo "$response" | grep "HTTP_STATUS" | cut -d':' -f2)
  remaining=$(echo "$response" | grep -o '"X-RateLimit-Remaining":[0-9]*' || echo "0")
  
  echo "Request $i: HTTP $status | Remaining: $remaining"
  
  if [ "$status" -eq 429 ]; then
    echo "✓ Rate limit hit at request $i"
    break
  fi
done
```

---

## 10. Postman Collection

### Import as JSON

```json
{
  "info": {
    "name": "Analytics API",
    "schema": "https://schema.getpostman.com/json/collection/v2.1.0/collection.json"
  },
  "item": [
    {
      "name": "Health Check",
      "request": {
        "method": "GET",
        "url": "http://localhost:8080/health"
      }
    },
    {
      "name": "Get Daily Metrics",
      "request": {
        "method": "GET",
        "url": "http://localhost:8080/api/v1/metrics/daily",
        "params": [
          {"key": "start_date", "value": "2024-12-15"},
          {"key": "end_date", "value": "2024-12-20"}
        ]
      }
    },
    {
      "name": "Get Hourly Metrics",
      "request": {
        "method": "GET",
        "url": "http://localhost:8080/api/v1/metrics/hourly"
      }
    },
    {
      "name": "Invalidate Cache",
      "request": {
        "method": "POST",
        "url": "http://localhost:8080/api/v1/cache/invalidate",
        "header": [
          {"key": "X-API-Key", "value": "your_super_secret_api_key_123"}
        ]
      }
    }
  ]
}
```

---

## 11. Docker Testing

### Test Inside Container

```bash
# Execute tests in running container
docker-compose exec analytics-api npm test

# View logs while testing
docker-compose logs -f analytics-api

# Test specific endpoint
docker-compose exec analytics-api curl http://localhost:8080/api/v1/metrics/daily
```

---

## 12. Monitoring Commands

### Check Service Health

```bash
# View all services
docker-compose ps

# Check specific service
docker-compose ps analytics-api

# Check logs
docker-compose logs analytics-api
docker-compose logs redis
```

### Redis Monitoring

```bash
# Monitor Redis commands in real-time
docker-compose exec redis redis-cli MONITOR

# Check cache keys
docker-compose exec redis redis-cli keys "cache:*"

# Check rate limit keys
docker-compose exec redis redis-cli keys "rate_limit:*"

# Get key info
docker-compose exec redis redis-cli INFO
```

### Performance Metrics

```bash
# Measure response time
time curl -s http://localhost:8080/api/v1/metrics/daily > /dev/null

# Benchmark with Apache Bench
ab -n 100 -c 10 http://localhost:8080/api/v1/metrics/daily

# Load test with hey
hey -n 1000 -c 50 http://localhost:8080/api/v1/metrics/daily
```

---

## 13. Common Testing Scenarios

### Scenario 1: Cache Effectiveness

```bash
# 1. Make initial request
curl -v http://localhost:8080/api/v1/metrics/daily

# 2. Make identical request (should be cached)
curl -v http://localhost:8080/api/v1/metrics/daily

# 3. Different query params (different cache)
curl -v "http://localhost:8080/api/v1/metrics/daily?start_date=2024-12-15"

# 4. Invalidate all
curl -X POST http://localhost:8080/api/v1/cache/invalidate \
  -H "X-API-Key: your_super_secret_api_key_123"

# 5. Request again (cache miss)
curl -v http://localhost:8080/api/v1/metrics/daily
```

### Scenario 2: Rate Limiting

```bash
# 1. Make 10 rapid requests
for i in {1..10}; do
  curl -s http://localhost:8080/api/v1/metrics/daily?req=$i
done

# 2. 11th request gets rate limited
curl -v http://localhost:8080/api/v1/metrics/daily?req=11

# 3. Wait and retry
sleep 65
curl -v http://localhost:8080/api/v1/metrics/daily?req=11
```

### Scenario 3: Authentication

```bash
# 1. Try without key
curl -X POST http://localhost:8080/api/v1/cache/invalidate

# 2. Try with wrong key
curl -X POST http://localhost:8080/api/v1/cache/invalidate \
  -H "X-API-Key: wrong"

# 3. Try with correct key
curl -X POST http://localhost:8080/api/v1/cache/invalidate \
  -H "X-API-Key: your_super_secret_api_key_123"
```

---

## Summary

This guide provides comprehensive examples for testing all aspects of the Analytics API:

- ✅ Health checks
- ✅ Data retrieval endpoints
- ✅ Caching behavior
- ✅ Rate limiting
- ✅ Authentication
- ✅ Input validation
- ✅ Error handling
- ✅ Performance monitoring

All examples are production-ready and can be used for manual testing, integration testing, or performance benchmarking.
