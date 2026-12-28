@echo off
rem Measures how this computer handles one of your own match videos.
rem The video stays on this computer: nothing is uploaded, copied or changed.
setlocal
set "HERE=%~dp0"
set "VIDEO=%~1"
if "%VIDEO%"=="" (
  echo Drag a match video onto this file, or paste its full path below.
  set /p "VIDEO=Video path: "
)
set "VIDEO=%VIDEO:"=%"
if not exist "%VIDEO%" (
  echo Video not found: %VIDEO%
  pause
  exit /b 1
)
for %%F in ("%VIDEO%") do set "NAME=%%~nF"
set "OUT=%HERE%TeamCore-Video-Benchmark-%NAME%.json"
echo Measuring "%VIDEO%" (a few minutes; the computer may be busy)...
"%HERE%TeamCore-Video-Benchmark.exe" "%VIDEO%" "%HERE%ffmpeg.exe" "%HERE%ffprobe.exe" > "%OUT%"
if errorlevel 1 (
  echo The benchmark could not finish. Please send a photo of this window.
  pause
  exit /b 1
)
echo Report saved: %OUT%
start "" notepad "%OUT%"
pause
