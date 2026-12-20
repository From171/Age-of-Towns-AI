@echo off
setlocal
cd /d "%~dp0"
set "DOTNET_ROOT=D:\Dev\TownEconomy\dotnet"
set "PATH=%DOTNET_ROOT%;%PATH%"
set "DOTNET_CLI_HOME=D:\Dev\TownEconomy\cli"
set "NUGET_PACKAGES=D:\Dev\TownEconomy\packages"
set "DOTNET_CLI_TELEMETRY_OPTOUT=1"
set "DOTNET_GENERATE_ASPNET_CERTIFICATE=false"
set "ArtifactsPath=D:\Dev\TownEconomy\artifacts\Age-of-Towns-AI"
if /i "%~1"=="--check" (
    set "ArtifactsPath=D:\Dev\TownEconomy\artifacts\Age-of-Towns-AI-Checks"
    goto compile
)
curl.exe -fsS --max-time 1 http://127.0.0.1:5198/result >nul 2>nul
if not errorlevel 1 (
    if /i not "%~1"=="--serve" start "" "http://127.0.0.1:5198/"
    exit /b 0
)
:compile
dotnet build TownAI.csproj -c Release --nologo
if errorlevel 1 goto fail
set "APP=%ArtifactsPath%\bin\TownAI\release\TownAI.dll"
if /i "%~1"=="--check" (
    dotnet "%APP%" --check
    if errorlevel 1 exit /b 1
    exit /b 0
)
if /i not "%~1"=="--serve" start "" /b powershell.exe -NoProfile -WindowStyle Hidden -Command "for($i=0;$i -lt 40;$i++){try{Invoke-WebRequest 'http://127.0.0.1:5198/result' -UseBasicParsing -TimeoutSec 1 | Out-Null; Start-Process 'http://127.0.0.1:5198/'; break}catch{Start-Sleep -Milliseconds 250}}"
dotnet "%APP%"
if not errorlevel 1 exit /b 0
:fail
if "%~1"=="" pause
exit /b 1
