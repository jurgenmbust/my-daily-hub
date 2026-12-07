# Roadmap profesional

Integrado en My Daily Hub (React/TypeScript, ASP.NET Core, EF Core y PostgreSQL). Reutiliza las cookies, protección de escrituras, zona horaria, temas y cuentas existentes. No necesita servicios externos, agentes, colas ni suscripciones.

## Uso

Abrir **Roadmap**. El catálogo común está disponible inmediatamente; **Preparar mi perfil** registra de forma idempotente las dos certificaciones declaradas únicamente si la cuenta es `jurgen`. Ningún nivel de conocimiento se infiere del perfil ni de una certificación. Otras cuentas no heredan datos personales.

1. Evaluar un tema: objetivos, nivel opcional 0–5, tipo de experiencia, notas y evidencia independientes.
2. Ajustar Configuración y generar un día o una semana. Consultar Sesiones para el reloj y registro manual.
3. Registrar hitos de proyectos, fechas y resultados de certificaciones, repasos y respuestas de entrevista.
4. Vincular requisitos a las postulaciones existentes en Empleo y CV; registrar nuevas vacantes desde Postulaciones.
5. Exportar una copia completa antes de actualizar contenido.

Las vistas Lista, jerarquía, Kanban y Fases comparten los mismos identificadores. La fase no bloquea el acceso: los requisitos se muestran por tema. Los enlaces entre temas y proyectos/certificaciones reutilizan referencias, no copias del progreso. Las implementaciones de un mismo concepto en distintos runtimes conservan objetivos distintos (por ejemplo DI en .NET y Spring).

## Contenido

14 áreas, 43 tecnologías/rutas, 125 módulos, 669 temas, 1338 objetivos, 7 proyectos con 28 hitos y 22 preguntas. Cada tema incluye laboratorio contextualizado, criterios y duración. Los siete ecosistemas principales (.NET, Laravel, Spring Boot, Node.js, Python, Angular y React) están incluidos; Data Engineering es complementario.

`backend/Content/professional-roadmap.json.gz` contiene JSON UTF-8 comprimido (no código ejecutable). Se carga desde el directorio publicado, no desde Internet. `scripts/roadmap-outline.json` contiene el inventario legible y `scripts/build-roadmap.py` reproduce el catálogo y el JSON sin comprimir:

```sh
python3 scripts/build-roadmap.py
```

El generador es determinista y no contiene datos de progreso. El archivo sin comprimir es un artefacto local; el paquete de producción lleva el catálogo comprimido. No hace falta importar para comenzar. Las actividades son referencias de práctica, no certificación de dominio ni un curso completo de cada tecnología. Las duraciones son estimaciones de práctica inicial, no promesas de empleabilidad.

Se comprobaron puntos de entrada oficiales de .NET, Laravel, Spring, React, Angular, Node.js, Python, TypeScript, AWS, Docker, Kubernetes, Terraform, PostgreSQL, Redis, OWASP y GitHub Actions. Son puntos de entrada: cada tema indica que debe localizarse su sección y versión. Los demás recursos están pendientes de verificación. No se inventan cursos, precios ni códigos de examen; los campos inciertos de certificaciones quedan nulos y marcados para confirmar.

## Persistencia y aislamiento

Migración aditiva `20261207210559_ProfessionalLearningRoadmap`:

- `LearningCatalogVersions`: definiciones históricas sin progreso.
- `LearningWorkspaces`: configuración y copia personalizada de contenido por cuenta, con revisión optimista.
- `LearningProgress`: clave cuenta/tema, objetivos, recursos, evaluación, evidencia y repaso.
- `LearningSessions`: bloques planificados y reloj del servidor; índice único filtrado para un reloj activo por usuario.
- `LearningRecords`: proyectos, certificaciones, intentos, repasos, requisitos de vacantes e historial de importaciones con payload validado y revisión.

Se reutilizan Users, Tasks, Completions y JobApplications. Todas las consultas personales incluyen la cuenta autenticada; IDs de usuario en backups no otorgan acceso. Los cambios múltiples se guardan en una transacción de EF. Una revisión obsoleta devuelve 409. El catálogo común no se modifica con un cambio personal.

GET `/api/learning` devuelve la estructura sin criterios de respuesta de entrevistas. Guardar un intento revela los criterios; el export personal completo contiene intencionadamente las respuestas para uso offline. Los intentos previos no se editan.

## Progreso

La finalización es la proporción de **objetivos únicos** marcados dentro de los temas activos. Cada módulo, tecnología y área agrega los objetivos de sus descendientes. Se excluyen áreas/tecnologías/módulos/temas archivados y temas omitidos. Un conjunto vacío muestra 0%, no NaN. Las referencias de proyectos y certificaciones no vuelven a contar objetivos.

Completar una sesión aporta tiempo, no dominio ni objetivos automáticos. Completar objetivos no cambia conocimiento. Preparación de entrevista exige nivel 3+, experiencia declarada y evidencia. El export de habilidades verificadas contiene autoevaluaciones con evidencia, nunca años inventados ni validación de terceros. La preparación de certificaciones se muestra aparte de su obtención.

## Planificador y reloj

Defaults: lunes–viernes, 4 h/día **totales**, enfoque 50 min y descanso 10 min: 200 min diarios enfocados + 40 de descanso; 1000 min enfocados semanales. En modo enfocado, las 4 h son 240 min de enfoque y los descansos se añaden al tiempo total.

La distribución 35/30/15/10/10 suma 100%. Los bloques pueden dividirse en segmentos por categoría (por ejemplo tecnología y proyecto dentro de un bloque de 50 min) para mantener inglés y entrevistas todos los días. El descanso se asigna al completar el bloque de enfoque; no se añade un descanso completo por cada segmento. La capacidad limita también las sesiones manuales; fines de semana son optativos dentro del presupuesto semanal.

Se priorizan repasos vencidos y temas en curso, roles, prioridad y evaluación, respetando requisitos completados. Los proyectos y certificaciones usan inicialmente el primer itinerario del catálogo como referencia; pueden reordenarse mediante el editor. Es una heurística local transparente, no un optimizador ni asesor de contratación.

Generar de nuevo no duplica un día ya generado. Regenerar sustituye solo segmentos automáticos planificados no iniciados; conserva manuales, pausados, activos y cerrados. No se borran sesiones reales. Cada segmento crea una tarea de una sola fecha, visible en el calendario actual. Al reprogramar/completar/omitir desde Roadmap se sincroniza esa tarea. Marcar una tarea desde Hoy no completa automáticamente una sesión: el registro de estudio se controla desde Roadmap.

El servidor registra inicio, pausa, enfoque y descanso. El navegador solo presenta el reloj; recargar no borra el estado. Solo un reloj puede estar activo por cuenta. Cerrar sesión o apagar el dispositivo no pausa el reloj automáticamente: pausar antes de dejar de estudiar. Los tiempos manuales son adicionales y no sobrescriben el tiempo registrado. Los repasos usan intervalos configurables 1/3/7/14/30/90 días. Olvidé reinicia el intervalo; Difícil retrocede; Bien avanza uno; Fácil avanza dos.

## JSON externo

El sobre de importación usa `schemaVersion: "1.0.0"`, `mode: content|progress|complete`, `revision`, `content`, `progress`, `configuration` y `confirm`. La definición de contenido incluye `schemaVersion`, `roadmapId`, `contentVersion`, `name`, `areas`, `projects`, `certifications` y `questions`. Ejemplo en `examples/learning-minimal.json`.

Para pedir una actualización a ChatGPT: exportar Contenido, adjuntarlo y solicitar **conservar todos los IDs existentes**, agregar o editar objetivos medibles, usar URLs verificables y no incluir datos personales ni inventar niveles de conocimiento. Importar el archivo, revisar el resumen y confirmar. La interfaz actualiza la revisión del sobre al previsualizar; una edición concurrente entre preview/confirm produce conflicto.

Importar contenido no modifica progreso. Los temas retirados se conservan archivados para mantener referencias y sesiones; para restaurar, desarchivar también sus padres desde el editor. Cambiar el ID crea un elemento distinto: no se transfiere dominio por semejanza de nombres. No eliminar IDs de objetivos ya evaluados; archivar el tema y crear otro si cambia su significado.

Restaurar progreso combina por ID: actualiza evaluaciones incluidas, conserva las no incluidas, no duplica registros ni sesiones existentes. Las sesiones importadas activas quedan pausadas y usan IDs estables por cuenta; no se importan permisos ni ownership. Los enlaces a vacantes solo se aceptan si pertenecen a la cuenta destino. Un backup de otra cuenta no da acceso a sus vacantes. El export limpia IDs de usuario y enlaces internos a tareas.

Límites: 4 MB UTF-8, profundidad 32, 2000 temas, 30 objetivos/tema, 10000 sesiones y registros por importación. Se rechazan ciclos, IDs duplicados, requisitos inexistentes, URLs ejecutables o con credenciales y valores fuera de rango. JSON es datos, nunca HTML ni código ejecutable. La interfaz no interpreta Markdown/HTML de notas.

## Validación y despliegue

```sh
dotnet test tests/Hub.Tests.csproj
npm --prefix frontend test
npm --prefix frontend run build
dotnet ef migrations has-pending-model-changes --project backend/Hub.csproj
```

CI ejecuta también `scripts/learning-smoke.py` sobre PostgreSQL 17 aislado y prueba la migración desde las migraciones anteriores. El proxy Nginx tiene un límite de 5 MB solo para `/api/learning`; el API aplica el límite de importación de 4 MB.

**Actualizar API y web juntas**. El workflow existente de despliegue solo de website no aplica esta migración ni cambia Nginx. No ampliar permisos de hub-runner, Docker o sudo. El propietario debe usar el despliegue completo existente (`scripts/deploy-jobs.sh`, también compatible con esta migración), con workflow web pausado durante el cambio:

1. Actualizar checkout a la revisión aprobada.
2. Ejecutar el script como `jurgen`; construye imágenes antes de parar, conserva imágenes anteriores y hace backup verificable con la app parada.
3. El API aplica la migración aditiva una sola vez; se comprueba health antes de levantar web con la nueva configuración.
4. Validar Roadmap, un plan y export; reactivar el workflow web después.

No ejecutar Down ni restaurar una copia automáticamente ante un error. Conservar volumen y backup; revisar logs antes de decidir recuperación. No desplegar solo el frontend de este PR sobre un API antiguo.

## Límites explícitos

- La interfaz nueva es española; lenguaje técnico y preferencias de contenido pueden ajustarse, pero no se traduce automáticamente texto libre.
- Fases usa una vista ligera por etapas con flechas de requisitos; no incorpora un editor gráfico de nodos ni drag and drop.
- La edición avanzada completa de jerarquía y relaciones usa JSON validado. Los campos frecuentes de tema y recursos tienen formulario. Los nuevos elementos requieren completar objetivos y laboratorios antes de confirmar.
- El catálogo se descarga por roadmap (aprox. 2 MB sin compresión) y se renderiza por listas paginadas/secciones; no hay llamadas por cada objetivo. Sesiones e intentos tienen paginación en API.
- Estadísticas históricas: tiempo de los últimos 36 días y evolución por fecha de cierre de tema. No reconstruye una auditoría diaria de cada checkbox; la racha mostrada se limita explícitamente a esa ventana.
- El banco inicial contiene 22 preguntas. Criterios son una rúbrica local; no hay corrección automática con IA. Proyectos/ejercicios no requieren consumir APIs pagadas; los labs cloud pueden generar costes si el usuario los ejecuta en proveedores reales.
- Fechas y precios de exámenes requieren confirmación; no se atribuye vigencia ni acreditación a partir del nombre de un curso.
