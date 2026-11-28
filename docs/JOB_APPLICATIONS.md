# Postulaciones laborales

## Qué guarda

El módulo se encuentra en **Postulaciones** para todos los usuarios. Cada cuenta
solo puede consultar sus vacantes, recomendaciones, claves y envíos; ser administrador
no permite leer postulaciones ajenas. No se fija ni se suplanta el usuario `jurgen`:
inicia sesión como jurgen para guardar sus postulaciones.

Una vacante contiene puesto, empresa, enlace, ubicación/modalidad, descripción
completa, estado, fecha de seguimiento, notas y enlace de la conversación de origen.
Cada mejora del CV conserva sección, texto anterior, texto sugerido, motivo y una
marca explícita de si el usuario realmente aplicó ese cambio. Analizar una oferta
no equivale a postularse ni a haber modificado el CV.

**Registrar un envío** conserva fecha, versión/nombre del CV, texto exacto y/o archivo
PDF/DOCX (máximo 2 MiB), carta/mensaje, canal y notas. También toma una copia de la
vacante y las mejoras en ese instante. Los envíos son inalterables: editar después
la vacante no cambia lo que se envió. Un segundo envío crea otra entrada. El archivo
original puede descargarse solo con la sesión de su dueño; no se renderiza como HTML.
El nombre de una versión sin texto ni archivo no cuenta como copia del CV enviado.

Estados: saved, preparing, applied, interview, offer, rejected, withdrawn. Se crea
como saved/preparing; para marcar applied u otra etapa posterior primero se registra
el envío real. Hay búsqueda por puesto/empresa, filtro de estado y archivo recuperable.
La fecha de seguimiento es un dato visible; no envía recordatorios automáticos.

## Conversación «Comparacion de CV - ATS System»

El módulo incluye instrucciones copiables y una plantilla JSON. La conversación
puede generar un documento `schemaVersion: 1` con `application`, siguiendo
`examples/job-application-v1.json`. El usuario lo importa, revisa y confirma.
La vista previa no escribe y confirmar vuelve a validar en el servidor. Se limita a
96 KiB, incluso sin Content-Length. `externalId` identifica de forma estable esa
vacante dentro del usuario. Repetir exactamente la misma importación devuelve el
registro existente; contenido diferente devuelve 409 y nunca sobrescribe una vacante.

Para guardar directamente, hace falta **configurar una herramienta en la superficie
donde se utiliza esa conversación**. El nombre de la conversación no concede acceso
a esta app. No se ha conectado ni modificado automáticamente la conversación.

Opciones preparadas:

- `scripts/push-job.py archivo.json`: cliente local Python sin dependencias,
  con `HUB_URL` y `HUB_JOB_INTAKE_TOKEN` definidos en su entorno. Usa la API, no SQL.
- `scripts/job-intake-mcp.py`: servidor MCP local por stdio, con una única herramienta
  `create_job_application`. Configúralo en un cliente compatible con stdio usando
  Python y la ruta absoluta del script, con las mismas variables de entorno. Una
  conversación de ChatGPT en la nube no puede ejecutar este proceso local por sí sola.
- `docs/job-intake.openapi.json`: contrato para un GPT personalizado con Actions.
  Requiere configurar un host HTTPS alcanzable desde el servicio, cambiar
  `https://YOUR-HTTPS-HOST` y autenticar con Bearer API key. La IP privada
  `192.168.100.29` y el DNS local no bastan para un servicio externo. Este cambio no
  publica tu servidor en Internet ni instala túneles. Configurar un GPT nuevo tampoco
  conecta automáticamente una conversación anterior.

Las claves se generan en **Postulaciones → Conectar conversación**, dentro de la
cuenta de su propietario. Se muestran una vez, se almacenan únicamente como hash
SHA-256, vencen en 90 días y pueden revocarse. Solo autorizan `POST /api/job-intake`
para crear borradores del dueño; no permiten leer vacantes/CV, registrar envíos,
modificar/borrar datos, elegir usuario ni ejecutar SQL. No pongas claves en prompts,
archivos JSON, GitHub o URLs. Configúralas como credenciales de la integración.
El cliente local bloquea redirecciones y proxies de entorno para no reenviar claves.

Referencias: [GPT Actions](https://developers.openai.com/api/docs/actions/introduction),
[autenticación de Actions](https://developers.openai.com/api/docs/actions/getting-started),
[MCP stdio](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/main/docs/specification/2025-06-18/basic/transports.mdx).

## API

Las rutas `/api/jobs` requieren la sesión existente y `X-Hub-Request: 1` al escribir.

- GET `/api/jobs?q=&status=&archived=false&page=1`: páginas de 30 y conteos del dueño.
- GET `/api/jobs/{id}`: detalles y metadatos/texto de envíos, sin bytes de archivos.
- POST `/api/jobs`: nueva vacante; PUT `/{id}`: edición con revision optimista.
- POST `/api/jobs/{id}/archive`: `{revision,archived}`; no destruye historial.
- POST `/api/jobs/import/preview`: documento v1; POST `/api/jobs/import`: confirmar.
- POST `/api/jobs/{id}/submissions`: revision, submittedOn, resumeLabel, resumeText,
  coverLetter, channel, notes, fileName/fileBase64 opcionales. Fecha no futura.
- GET `/api/jobs/{id}/submissions/{submissionId}/file`: descarga privada.
- GET/POST `/api/jobs/keys`, DELETE `/api/jobs/keys/{id}` (revoca).
- POST `/api/job-intake`: documento v1, con `Authorization: Bearer hub_jobs_...`.
  Este endpoint nunca toma el dueño de la cookie ni de un userId del JSON. Se limita
  la frecuencia de llamadas; las claves no autorizan ninguna otra ruta.

Los textos se muestran escapados por React. No se obtienen URLs desde el servidor.
Los archivos se validan como PDF o paquete DOCX sin macros VBA y se descargan como
adjuntos. Nunca se descomprimen en el sistema de archivos. La ruta de envíos admite
3 MiB de JSON para el base64; el resto del API conserva su límite nginx de 128 KiB.

## Migración y comprobaciones

`20261128170032_JobApplicationsAndSubmissions` añade JobApplications, JobSubmissions
y JobIntakeKeys, con propiedad por usuario y claves compuestas para impedir asociar
un envío a la vacante de otro dueño. No elimina ni modifica tablas de tareas/Fitness.
El backend existente aplica migraciones al arrancar. No ejecutes Down en producción:
elimina las nuevas tablas. No restaura automáticamente la base de datos ante fallos.

Pruebas: `dotnet test tests/Hub.Tests.csproj`, `npm test` y `npm run build` desde
frontend, `python3 scripts/test_job_bridge.py`. CI arranca PostgreSQL 17 aislado,
aplica las migraciones y ejecuta `scripts/jobs-smoke.py` después del smoke de Fitness.
Cubre propiedad (incluyendo admin), archivos, revisiones obsoletas, historial
inalterable, vista previa sin escrituras, duplicados, validación, claves y revocación.

## Despliegue inicial en Ubuntu

Este módulo requiere backend, migración y nueva configuración nginx. El workflow
actual solo actualiza archivos estáticos, por eso se coordina un despliegue completo.
Pausa **Deploy website to home server** mientras se realiza la actualización.
Elige una revisión que haya pasado CI. Para desplegar una rama revisada antes del
merge (evitando publicar una interfaz antes del API), como jurgen:

```bash
cd /home/jurgen/my-daily-hub
git -c core.sshCommand="ssh -i /home/jurgen/.ssh/my_daily_hub_deploy -o IdentitiesOnly=yes" fetch origin codex/job-applications
git switch --create codex/job-applications --track origin/codex/job-applications
bash scripts/deploy-jobs.sh
sudo bash deploy/home/refresh-web-base.sh
curl --fail http://192.168.100.29:8080/api/health
```

Si la rama ya existe localmente, usa `git switch codex/job-applications` y un pull
`--ff-only` con la misma llave en lugar de volver a crearla. No descartes cambios
locales para forzar el cambio de rama.

El script construye ambas imágenes antes del corte, conserva las anteriores con
etiquetas fechadas, detiene escritores, respalda PostgreSQL y comprueba el archivo,
arranca el API y espera su salud antes de arrancar la web. La base de datos sigue
en su volumen. Si falla tras detener escritores, para y muestra instrucciones; no
restaura un backup automáticamente ni elimina volúmenes. Puede haber un breve corte.

La actualización de baseline, ejecutada por el propietario, es necesaria para que
los próximos deploys estáticos conserven el nuevo límite de archivos en nginx.
Verifica imagen web saludable, usa el mismo bloqueo del helper y actualiza su
referencia aprobada. No cambia el helper ni las reglas sudo ni los grupos del runner.
`hub-runner` conserva exactamente su permiso de despliegue web sin argumentos.

Verifica en la app como jurgen que Postulaciones abre y permite crear/importar,
guardar una mejora y registrar/descargar un CV. Prueba otra cuenta para comprobar
aislamiento. Después puede hacerse el merge, volver al main actualizado en el
checkout del servidor y habilitar el workflow. No añadas una clave real en pruebas CI.
