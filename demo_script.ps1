<#
demo_script.ps1

Usage:
  powershell -ExecutionPolicy Bypass -File .\demo_script.ps1
  powershell -ExecutionPolicy Bypass -File .\demo_script.ps1 -ApiKey 'my_key' -RateLimitRequests 12

This script starts services with Docker Compose, waits for the app health endpoint,
runs a set of demo curl requests (shows headers), demonstrates cache MISS→HIT,
shows cache invalidation (with and without API key), triggers rate limiting,
and opens a couple browser pages for a visual demo.
#>

[param(
    [string]$ApiKey = 'your_secret_api_key',
    [int]$RateLimitRequests = 12
)]

# Export API key for the running session
$env:API_KEY = $ApiKey

Write-Host "Starting services via docker-compose (background)..."
docker-compose up --build -d

Write-Host "Waiting for app to become healthy at http://localhost:8080/health..."
$max = 60
$attempt = 0
while ($attempt -lt $max) {
    try {
        $code = & curl.exe --silent --output NUL --write-out "%{http_code}" http://localhost:8080/health
    } catch {
        $code = ''
    }
    if ($code -eq '200') { Write-Host "App is healthy."; break }
    Start-Sleep -Seconds 1
    $attempt++
}
if ($attempt -ge $max) { Write-Host "Timed out waiting for app health. Check logs."; exit 1 }

Write-Host "`n--- Demo Requests (headers shown) ---`n"

Write-Host "Health (headers):"
curl.exe -i http://localhost:8080/health
Write-Host "`n"

Write-Host "Daily metrics (no query):"
curl.exe -i "http://localhost:8080/api/v1/metrics/daily"
Write-Host "`n"

Write-Host "Daily metrics (with dates):"
curl.exe -i "http://localhost:8080/api/v1/metrics/daily?start_date=2024-12-15&end_date=2024-12-20"
Write-Host "`n"

Write-Host "Hourly metrics (with dates):"
curl.exe -i "http://localhost:8080/api/v1/metrics/hourly?start_date=2025-02-15&end_date=2025-02-17"
Write-Host "`n"

Write-Host "Cache MISS → HIT demo"
Write-Host "First request (expect MISS):"
curl.exe -i "http://localhost:8080/api/v1/metrics/daily?start_date=2024-12-15"
Write-Host "`nSecond request (expect HIT):"
curl.exe -i "http://localhost:8080/api/v1/metrics/daily?start_date=2024-12-15"
Write-Host "`n"

Write-Host "Cache invalidate (no API key - expect 401):"
curl.exe -i -X POST http://localhost:8080/api/v1/cache/invalidate
Write-Host "`nCache invalidate (with API key):"
curl.exe -i -X POST http://localhost:8080/api/v1/cache/invalidate -H "X-API-Key: $ApiKey"
Write-Host "`n"

Write-Host "Trigger rate limit with $RateLimitRequests quick requests (watch for 429):"
for ($i = 1; $i -le $RateLimitRequests; $i++) {
    Write-Host "Request $i"
    curl.exe -i "http://localhost:8080/api/v1/metrics/daily"
    Start-Sleep -Milliseconds 250
}
Write-Host "`nOpening browser pages for visual demo..."
Start-Process "http://localhost:8080/health"
Start-Process "http://localhost:8080/api/v1/metrics/daily?start_date=2024-12-15"

Write-Host "`nDemo sequence complete. To stop services: docker-compose down"
