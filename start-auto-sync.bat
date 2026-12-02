@echo off
echo Starting Auto-Sync Scheduler...
curl -X POST http://localhost:3000/api/admin/monday/auto-sync/status -H "Content-Type: application/json" -d "{\"action\":\"start\"}"
echo.
echo Checking Status...
curl http://localhost:3000/api/admin/monday/auto-sync/status
pause