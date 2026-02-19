# Analytics API - PowerShell Command Reference

## FINAL VERIFICATION - POWERSHELL COMMANDS FOR PROJECT SUBMISSION

---

## Quick Reference - Copy & Paste Commands

### 🚀 START THE PROJECT
```powershell
cd C:\Users\pooji\analytics-api
docker-compose up --build -d
Start-Sleep -Seconds 8
docker-compose ps
```

### 📋 RUN COMPREHENSIVE VERIFICATION
```powershell
.\VERIFICATION_COMMANDS.ps1
```

### 🛑 STOP THE PROJECT
```powershell
docker-compose down
```

---

## Individual Test Commands

### Health Check
```powershell
Invoke-WebRequest -Uri "http://localhost:8080/health" -UseBasicParsing
```

### Get Daily Metrics (First Request - Cache MISS)
```powershell
$response = Invoke-WebRequest -Uri "http://localhost:8080/api/v1/metrics/daily" -UseBasicParsing
Write-Host "Status: $($response.StatusCode)"
Write-Host "Cache: $($response.Headers['X-Cache-Status'])"
Write-Host "Records: $(($response.Content | ConvertFrom-Json).count)"
```

### Get Daily Metrics (Second Request - Cache HIT)
```powershell
$response = Invoke-WebRequest -Uri "http://localhost:8080/api/v1/metrics/daily" -UseBasicParsing
Write-Host "Status: $($response.StatusCode)"
Write-Host "Cache: $($response.Headers['X-Cache-Status'])"
```

### Get Hourly Metrics
```powershell
$response = Invoke-WebRequest -Uri "http://localhost:8080/api/v1/metrics/hourly" -UseBasicParsing
$data = $response.Content | ConvertFrom-Json
Write-Host "Status: $($response.StatusCode)"
Write-Host "Records: $($data.count)"
```

### Test Authentication - Without API Key (Expect 401)
```powershell
try {
    Invoke-WebRequest -Uri "http://localhost:8080/api/v1/cache/invalidate" `
        -Method POST -UseBasicParsing -ErrorAction Stop
} catch {
    Write-Host "Status: $($_.Exception.Response.StatusCode)"
}
```

### Test Authentication - With API Key (Expect 200)
```powershell
$response = Invoke-WebRequest -Uri "http://localhost:8080/api/v1/cache/invalidate" `
    -Method POST `
    -Headers @{"X-API-Key"="your_super_secret_api_key_123"} `
    -UseBasicParsing

$data = $response.Content | ConvertFrom-Json
Write-Host "Status: $($response.StatusCode)"
Write-Host "Message: $($data.message)"
```

### Test Rate Limiting (Send 15 Requests)
```powershell
for ($i = 1; $i -le 15; $i++) {
    try {
        $response = Invoke-WebRequest -Uri "http://localhost:8080/api/v1/metrics/daily" `
            -UseBasicParsing -ErrorAction Stop
        $remaining = $response.Headers['X-RateLimit-Remaining']
        Write-Host "Request $i : Status 200 | Remaining: $remaining"
    } catch {
        if ($_.Exception.Response.StatusCode -eq "TooManyRequests") {
            Write-Host "Request $i : Status 429 - RATE LIMITED"
        }
    }
    Start-Sleep -Milliseconds 50
}
```

### Check Rate Limit Headers
```powershell
$response = Invoke-WebRequest -Uri "http://localhost:8080/api/v1/metrics/daily" -UseBasicParsing
Write-Host "Limit: $($response.Headers['X-RateLimit-Limit']) requests"
Write-Host "Remaining: $($response.Headers['X-RateLimit-Remaining'])"
Write-Host "Window: $($response.Headers['X-RateLimit-Window-Seconds']) seconds"
```

---

## Docker Commands

### Start Services
```powershell
docker-compose up --build -d
```

### Stop Services
```powershell
docker-compose down
```

### View Service Status
```powershell
docker-compose ps
```

### View API Logs
```powershell
docker-compose logs -f analytics-api
```

### View Redis Logs
```powershell
docker-compose logs -f redis
```

### View All Logs
```powershell
docker-compose logs -f
```

### Execute Command in Container
```powershell
docker-compose exec analytics-api npm test
```

### Rebuild Images
```powershell
docker-compose up --build -d
```

### Clean Up Docker Resources
```powershell
docker system prune -f
```

### Remove All Containers and Images
```powershell
docker-compose down -v
docker image rm analytics-api-analytics-api redis:6-alpine
```

---

## Verification Script

### Run Full Verification (Recommended)
```powershell
.\VERIFICATION_COMMANDS.ps1
```

This script:
- Starts all services
- Waits for health checks
- Tests all endpoints
- Verifies caching (HIT/MISS)
- Tests authentication
- Tests rate limiting
- Validates data
- Confirms all files present
- Returns final status

---

## API Endpoint Reference

All endpoints are available at: `http://localhost:8080`

### 1. Health Check
```
GET /health
Response: { "status": "healthy", "timestamp": "2026-02-17T..." }
```

### 2. Daily Metrics
```
GET /api/v1/metrics/daily?start_date=2024-12-15&end_date=2025-02-17
Response: { "count": 109, "data": [...] }
Headers: X-Cache-Status: HIT/MISS
         X-RateLimit-Limit: 10
         X-RateLimit-Remaining: 9
```

### 3. Hourly Metrics
```
GET /api/v1/metrics/hourly?start_date=2025-02-16
Response: { "count": 72, "data": [...] }
```

### 4. Cache Invalidation (Protected)
```
POST /api/v1/cache/invalidate
Header: X-API-Key: your_super_secret_api_key_123
Response: { "success": true, "message": "Cache invalidated successfully", "keysDeleted": 0 }
```

---

## Error Responses

### Unauthorized (401)
```
POST /api/v1/cache/invalidate (without API key)
Response: 401 Unauthorized
```

### Too Many Requests (429)
```
GET /api/v1/metrics/daily (after 10 requests in 60 seconds)
Response: 429 Too Many Requests
Header: Retry-After: 60
```

---

## Configuration

### Environment Variables (in docker-compose.yml)
```
PORT: 8080
REDIS_URL: redis://redis:6379
API_KEY: your_super_secret_api_key_123
CACHE_TTL_SECONDS: 300
RATE_LIMIT_REQUESTS: 10
RATE_LIMIT_WINDOW_SECONDS: 60
```

### Default Redis Port
```
Port: 6379
Connection: redis://localhost:6379
```

### Default API Port
```
Port: 8080
Base URL: http://localhost:8080
```

---

## Troubleshooting Commands

### Check if Port 8080 is in Use
```powershell
Get-NetTCPConnection -LocalPort 8080
```

### Kill Process on Port 8080
```powershell
Get-NetTCPConnection -LocalPort 8080 | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }
```

### Test Redis Connection
```powershell
docker-compose exec -T redis redis-cli ping
```

### Get All Metrics (for inspection)
```powershell
$response = Invoke-WebRequest -Uri "http://localhost:8080/api/v1/metrics/daily" -UseBasicParsing
$data = $response.Content | ConvertFrom-Json
$data.data | Format-Table -AutoSize
```

### Check Docker Images
```powershell
docker images
```

### Check Docker Containers
```powershell
docker ps -a
```

### Inspect Container
```powershell
docker inspect analytics-api-container
```

---

## Performance Testing

### Simple Load Test (50 requests)
```powershell
$results = @()
for ($i = 1; $i -le 50; $i++) {
    $start = Get-Date
    try {
        $response = Invoke-WebRequest -Uri "http://localhost:8080/api/v1/metrics/daily" `
            -UseBasicParsing -ErrorAction Stop
        $time = ((Get-Date) - $start).TotalMilliseconds
        $results += @{ Request = $i; Time = $time; Status = $response.StatusCode }
    } catch {
        $results += @{ Request = $i; Status = "ERROR" }
    }
}
$results | Format-Table -AutoSize
Write-Host "Average Response Time: $(($results.Time | Measure-Object -Average).Average)ms"
```

### Concurrent Requests Test
```powershell
$jobs = @()
for ($i = 1; $i -le 5; $i++) {
    $job = Start-Job -ScriptBlock {
        for ($j = 1; $j -le 10; $j++) {
            Invoke-WebRequest -Uri "http://localhost:8080/api/v1/metrics/daily" `
                -UseBasicParsing -ErrorAction SilentlyContinue > $null
        }
        Write-Host "Job completed"
    }
    $jobs += $job
}
$jobs | Wait-Job
$jobs | Remove-Job
```

---

## Project Files Reference

Essential files for submission:
- `src/app.js` - Express server (84 lines)
- `src/redisClient.js` - Redis connection (43 lines)
- `src/routes/metrics.js` - API routes (60 lines)
- `src/services/metricsService.js` - Data service (112 lines)
- `src/middleware/authMiddleware.js` - Authentication (20 lines)
- `src/middleware/cacheMiddleware.js` - Caching (43 lines)
- `src/middleware/rateLimitMiddleware.js` - Rate limiting (65 lines)
- `tests/metrics.test.js` - Tests (328 lines)
- `Dockerfile` - Container definition
- `docker-compose.yml` - Orchestration
- `package.json` - Dependencies
- `swagger.json` - API specification
- `README.md` - Documentation
- `SUBMISSION_CHECKLIST.md` - Checklist

---

## View Documentation Files

### View README
```powershell
Get-Content README.md | more
```

### View Swagger/OpenAPI Spec
```powershell
Get-Content swagger.json | ConvertFrom-Json | ConvertTo-Json -Depth 10
```

### View Submission Checklist
```powershell
Get-Content SUBMISSION_CHECKLIST.md | more
```

---

## Summary

All commands required for:
1. ✅ Starting the project: `docker-compose up --build -d`
2. ✅ Running verification: `.\VERIFICATION_COMMANDS.ps1`
3. ✅ Testing endpoints: Individual Invoke-WebRequest commands above
4. ✅ Stopping the project: `docker-compose down`

**Project Status**: ✅ READY FOR SUBMISSION

All features verified and working:
- Docker containerization
- API endpoints responding
- Caching (MISS/HIT)
- Rate limiting
- Authentication
- Mock data generation
- Health checks

---
