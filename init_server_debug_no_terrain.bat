@echo off
setlocal EnableExtensions
pushd "%~dp0" || (pause & exit /b 1)
rem Temporary Surface A/B harness. The normal verified release launcher is untouched.
set "TERRAIN=off"
if /i "%~1"=="--terrain-on" set "TERRAIN=on"
echo.
echo Project Deadworld - Surface benchmark ^(terrain %TERRAIN%^)
echo 1. Full resolution ^(baseline^)
echo 2. 80%% resolution
echo 3. 70%% resolution
echo 4. 80%% resolution + maximum supported foveation
choice /c 1234 /n /m "Choose a preset [1-4]: "
if errorlevel 5 goto failed
if not errorlevel 1 goto failed
set "XR_PRESET=%errorlevel%"
echo Starting the temporary development server on port 8001...
echo Close this window or press Ctrl+C to stop the server.
python tools/terrain/serve-benchmark.py --preset %XR_PRESET% --terrain %TERRAIN%
if errorlevel 1 goto failed
popd
exit /b 0
:failed
echo Benchmark startup failed or cancelled.
pause
popd
exit /b 1
