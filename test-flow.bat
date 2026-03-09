@echo off
echo ========================================
echo  FLUJO COMPLETO - API LAURA UGC
echo ========================================
echo.

echo [1/5] Scrapeando empresas...
curl -X POST http://localhost:3001/api/scraping/meta-ads -H "Content-Type: application/json" -d "{\"keyword\":\"app startup\",\"sector\":\"tecnologia\",\"limit\":5}" > leads.json
echo OK
echo.

timeout /t 2 >nul

echo [2/5] Buscando emails...
curl -X POST http://localhost:3001/api/emails/find-bulk -H "Content-Type: application/json" -d "{\"leads\":[{\"id\":\"1\",\"company_name\":\"TechStartup Madrid\",\"website\":\"techstartup.es\"},{\"id\":\"2\",\"company_name\":\"FitnessFoodApp\",\"website\":\"fitnessfood.es\"}]}" > emails.json
echo OK
echo.

timeout /t 2 >nul

echo [3/5] Procesando todas las empresas...
curl -X POST http://localhost:3001/api/outreach/process-bulk -H "Content-Type: application/json" -d "{\"leads\":[{\"id\":\"1\",\"company_name\":\"TechStartup Madrid\",\"website\":\"https://techstartup.es\",\"email\":\"info@techstartup.es\"},{\"id\":\"2\",\"company_name\":\"FitnessFoodApp\",\"website\":\"https://fitnessfood.es\",\"email\":\"marketing@fitnessfood.es\"}]}" > results.json
echo OK
echo.

echo [4/5] Ver resultados...
type results.json
echo.

echo [5/5] COMPLETADO!
echo.
echo Archivos generados:
echo  - leads.json (empresas encontradas)
echo  - emails.json (emails encontrados)
echo  - results.json (emails personalizados listos)
echo.
pause