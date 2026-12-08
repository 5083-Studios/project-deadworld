@echo off
rem Start Python in its own console and leave this batch before Ctrl+C.
where python >nul 2>&1 || (echo Python was not found on PATH. & pause & exit /b 1)
start "Project Deadworld" python "%~dp0tools\init-server.py" --debug
exit /b %errorlevel%
