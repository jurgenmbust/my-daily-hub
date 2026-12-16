# Diagnóstico del conector local de postulaciones

El conector sigue exponiendo únicamente `create_job_application`, con la clave de intake existente. No permite leer registros, seleccionar usuarios ni registrar envíos.

## Arranque sin variables

Algunas instancias de chat de escritorio ejecutan el comando configurado sin transmitir las variables `HUB_URL` y `HUB_JOB_INTAKE_TOKEN`. El adaptador 1.1.0 consulta como respaldo exclusivamente la entrada `mcp_servers.my-daily-hub-jobs` del archivo local `~/.codex/config.toml`, y solo si sus argumentos apuntan al mismo archivo de adaptador que se está ejecutando.

Las variables explícitas siempre prevalecen, incluso si están vacías. Una entrada ausente, malformada o que apunta a otro adaptador no autoriza recuperar otra clave. No se escriben claves en el repositorio ni en mensajes, respuestas de herramientas o logs. La clave mantiene su propietario y alcance; no se cambian permisos ni se crean credenciales. Requiere Python 3.11 o posterior (tomllib).

La versión 1.1.1 también resuelve la carpeta del usuario desde el sistema operativo cuando el cliente omite HOME/USERPROFILE/HOMEDRIVE/HOMEPATH. En Windows consulta CSIDL_PROFILE del usuario actual; en Unix consulta su registro passwd. No adivina nombres ni utiliza otro perfil. Un fallo de resolución se maneja sin terminar el transporte MCP.

Después de actualizar el adaptador, reiniciar la aplicación cliente o reconectar su servidor MCP para iniciar un proceso nuevo. Cambiar un archivo no recarga módulos que ya están en memoria. La solución se aplica en el PC donde corre el conector; no necesita desplegar la web ni la API del servidor Ubuntu.

## Errores seguros

- `CONFIG_KEY` / `CONFIG_URL`: el adaptador no recibió una configuración válida.
- `INVALID_JSON` / `INVALID_SCHEMA` / `INVALID_FIELD`: formato o campo rechazado antes de llamar al servidor.
- `INVALID_LINK`: URL inválida; `sourceConversation` admite URL absoluta http/https o cadena vacía, no un título de chat.
- `HTTP_400/...`: el servidor rechazó la validación. Solo se traduce una lista fija de códigos conocidos; no se muestra su cuerpo arbitrario.
- `HTTP_401/AUTHENTICATION`: clave inválida, caducada o revocada.
- `HTTP_409/DUPLICATE`: mismo externalId con contenido diferente. No cambiar el identificador para eludir el conflicto.
- `CONNECTION`: no se alcanza el servidor desde el proceso del conector.

Un error no confirma guardado. Tras un timeout podría haber un resultado incierto; cualquier reintento debe conservar tanto externalId como contenido. No utilizar vacantes reales como sondas de conectividad sin autorización explícita de guardado.

## Verificación local

```sh
python3 scripts/test_job_bridge.py
```

Las siete pruebas no usan producción: cubren framing MCP, ausencia de clave y carpeta de usuario, URLs privadas/HTTPS y redirecciones, recuperación del mismo adaptador configurado, precedencia de variables, validación de campos y mensajes HTTP sin filtración de secretos.
