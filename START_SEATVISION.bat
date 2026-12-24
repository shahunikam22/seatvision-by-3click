@echo off
title SeatVision by 3click — Launcher
set "PATH=C:\Program Files\nodejs;%PATH%"
cd /d "%~dp0"

echo ==================================================
echo   SeatVision by 3click — Local Dev Launcher
echo ==================================================
echo.

if not exist "node_modules\.bin\vite.cmd" (
  echo Installing dependencies first ^(one time only^)...
  call npm.cmd install --no-audit --no-fund --prefer-offline
  if errorlevel 1 (
    echo [ERROR] npm install failed. Check internet connection and try again.
    pause
    exit /b 1
  )
)

echo Starting Backend API on http://localhost:5000 ...
start "SeatVision API (Port 5000)" cmd /k "set PATH=C:\Program Files\nodejs;%%PATH%% && cd /d %~dp0 && npm.cmd run dev:server"

echo Starting Frontend App on http://localhost:5173 ...
start "SeatVision Web (Port 5173)" cmd /k "set PATH=C:\Program Files\nodejs;%%PATH%% && cd /d %~dp0 && npm.cmd run dev:client"

timeout /t 4 /nobreak >nul
start "" "http://localhost:5173"

echo.
echo Both windows launched! Keep them open while using SeatVision by 3click.
echo   App:    http://localhost:5173
echo   Movies: http://localhost:5173/movies
echo   Health: http://localhost:5000/api/v1/health
echo.
pause
