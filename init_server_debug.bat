@echo off
rem The shared launcher presents the same four XR presets with Debug mode on.
call "%~dp0init_server.bat" --debug
exit /b %errorlevel%
