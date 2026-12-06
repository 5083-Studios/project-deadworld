@echo off
call "%~dp0init_server.bat" --debug
exit /b %errorlevel%
