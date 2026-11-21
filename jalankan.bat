@echo off
setlocal

title Kopdes Merah Putih POS - Auto Setup and Start
color 0A

echo ====================================================
echo    KOPDES MERAH PUTIH POS - AUTO SETUP AND START
echo ====================================================
echo.

cd /d "%~dp0"

echo [1/3] Memeriksa node_modules...
if not exist "node_modules\" (
    echo [INFO] Menjalankan npm install...
    call npm.cmd install
    if errorlevel 1 (
        echo [ERROR] Gagal npm install.
        pause
        exit /b 1
    )
) else (
    echo [OK] Dependensi node_modules siap.
)
echo.

echo [2/3] Memeriksa database...
call node scripts/import-sql.js
call node src/db/migration-units.js
call node src/db/migration-payment.js
call node src/db/migration-order-units.js
call node src/db/migration-fulfillment.js
echo.

echo [3/3] Menjalankan server aplikasi...
echo ----------------------------------------------------
echo Alamat: http://localhost:3000
echo Tekan Ctrl + C untuk mematikan server.
echo ----------------------------------------------------
echo.

call npm.cmd start

pause
