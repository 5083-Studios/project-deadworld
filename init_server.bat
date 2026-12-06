@echo off
setlocal EnableExtensions
pushd "%~dp0" || (pause & exit /b 1)
set "DEBUG_ARG="
if /i "%~1"=="--debug" set "DEBUG_ARG=--debug"

echo.
echo Project Deadworld - XR performance presets
echo 1. Full resolution (baseline)
echo 2. 80%% resolution
echo 3. 70%% resolution
echo 4. 80%% resolution + maximum supported foveation
choice /c 1234 /n /m "Choose a preset [1-4]: "
if errorlevel 5 goto cancelled
if not errorlevel 1 goto cancelled
set "XR_PRESET=%errorlevel%"

rem The builder requires a new directory. Keep previous builds intact.
set "RELEASE_DIR=..\deadworld-release"
:choose_dir
if not exist "%RELEASE_DIR%" goto build
set "RELEASE_DIR=..\deadworld-release-%RANDOM%-%RANDOM%"
goto choose_dir

:build
echo Building Project Deadworld in %RELEASE_DIR%...
node tools/build-release.mjs "%RELEASE_DIR%"
if errorlevel 1 goto failed

echo Starting the local server on port 8000...
echo Close this window or press Ctrl+C to stop the server.
python tools/serve-release.py "%RELEASE_DIR%" --port 8000 --open-browser --xr-preset %XR_PRESET% %DEBUG_ARG%
if errorlevel 1 goto failed
popd
exit /b 0

:cancelled
echo Preset selection cancelled.
popd
exit /b 1

:failed
echo.
echo Build or server startup failed. See the error above.
pause
popd
exit /b 1
