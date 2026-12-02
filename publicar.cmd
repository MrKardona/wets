@echo off
rem Regenera la tienda (con los precios del panel) y la publica en https://wetssuplementos.web.app
rem Uso: doble clic en este archivo, o escribir  .\publicar.cmd  en la terminal dentro de la carpeta Wets.
cd /d "%~dp0"
node build.mjs || goto :error
call npx.cmd -y firebase-tools@latest deploy --only hosting --project wetssuplementos || goto :error
echo.
echo Listo: https://wetssuplementos.web.app
pause
exit /b 0
:error
echo.
echo Algo fallo. Revisa el mensaje de arriba.
pause
exit /b 1
