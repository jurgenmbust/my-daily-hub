# Entrega del módulo Roadmap

## Resultado

Módulo integrado con navegación y resumen en Hoy. Incluye catálogo, evaluación individual, evidencia, recursos marcados, árbol, lista con filtros, Kanban, fases con requisitos, planificación diaria/semanal, sesiones con reloj persistente, registro manual, calendario mediante tareas, proyectos, repasos, certificaciones, entrevistas, brechas de vacantes y export de habilidades. Import/export de contenido, progreso y copia completa con revisión y combinación por IDs.

| Contenido inicial | Cantidad |
| --- | ---: |
| Áreas | 14 |
| Tecnologías / rutas | 43 |
| Módulos | 125 |
| Temas | 669 |
| Objetivos | 1338 |
| Proyectos | 7 |
| Hitos de proyecto | 28 |
| Preguntas de entrevista | 22 |
| Registros de certificación / preparación | 10 |

Los contenidos no implican dominio. Los niveles individuales arrancan sin evaluar. Solo la cuenta jurgen puede inicializar las dos certificaciones declaradas como completadas, sin fechas inventadas. Cada hogar mantiene su propio progreso.

## Archivos

Nuevos: backend/LearningModels.cs, LearningLogic.cs y LearningEndpoints.cs; catálogo Content/professional-roadmap.json.gz; migración ProfessionalLearningRoadmap y diseñador; frontend/src/Learning.tsx, LearningContentEditor.tsx, LearningHome.tsx, learningTypes.ts y learning.css; tests/LearningTests.cs; scripts/build-roadmap.py, roadmap-outline.json, roadmap-labs.json y learning-smoke.py; examples/learning-minimal.json; docs/LEARNING.md y este informe.

Modificados: backend/Hub.csproj, Models.cs, Program.cs y Migrations/HubDbModelSnapshot.cs; frontend/src/App.tsx y frontend/nginx.conf; .github/workflows/check-fitness.yml.

La migración `20261207210559_ProfessionalLearningRoadmap` agrega cinco tablas sin borrar ni alterar tablas de datos existentes. El catálogo se instala con la imagen del API; no se duplican sus 669 temas por cada usuario. Solo se guarda una copia personal de contenido si el usuario lo modifica.

## Validación

- 25 pruebas de backend, incluidas las anteriores: correctas localmente.
- 17 pruebas de frontend existentes: correctas.
- Build TypeScript/Vite de producción: correcto; módulo cargado de forma diferida.
- Build .NET: correcto sin advertencias.
- Snapshot EF: sin cambios pendientes después de generar la migración.
- Pruebas nuevas: catálogo/IDs/ciclos, capacidad, porcentajes, independencia de dominio, aislamiento, persistencia, conflictos de revisión, planificación sin duplicados, reloj, backup, restauración repetida, proyectos, certificaciones y respuesta de entrevistas.
- Revisión de navegador con datos sintéticos: guardado de evaluación, pregunta con criterios revelados tras responder, planificación con las cinco categorías y temporizador. Resumen, proyectos, certificaciones, empleo/CV, importación y Kanban sin desbordamiento horizontal en 320, 768 y 1440 px; detalle de tema y configuración comprobados en 390 px. No se probó Safari físico.
- CI agrega smoke de PostgreSQL 17 con migración, persistencia, capacidad, tareas y backup, además de las comprobaciones ya existentes.

## Decisiones y límites

Se conserva el stack, la autenticación y Postulaciones. Se usan payloads tipados validados para proyectos, certificaciones e intentos, en vez de muchas tablas redundantes. Las dependencias, los enlaces y el progreso son locales. El planificador utiliza una heurística de prioridad y capacidad, sin modelos externos. Las actividades son prácticas orientativas y no sustituyen experiencia profesional.

Los campos frecuentes de los temas tienen formulario; la edición completa de jerarquía, relaciones y contenidos usa un editor JSON validado. La vista de fases muestra etapas y flechas de requisitos, sin un lienzo de nodos arrastrables. La UI es española; no traduce automáticamente texto libre. Recursos y exámenes no verificados se identifican como pendientes, con precios/códigos inciertos sin rellenar. El historial gráfico tiene una ventana explícita de 36 días; no pretende reconstruir cada modificación pasada de un objetivo.

El workflow de website por sí solo no instala este cambio: requiere actualización conjunta del API, migración aditiva y Nginx. Las instrucciones de despliegue completo con backup, conservación de imágenes y verificación están en LEARNING.md. No se conceden nuevos permisos a Codex ni al runner.
