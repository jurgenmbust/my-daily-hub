"""Reproducible catalog builder. No personal progress, credentials or job data."""
import json, re, unicodedata, argparse, gzip
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
def slug(s):
    s=unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower().replace('#','sharp').replace('+','plus')
    return re.sub(r'[^a-z0-9]+','-',s).strip('-')[:100]

def build(spec):
    source=Path(spec)
    if source.suffix=='.json':
        outline=json.loads(source.read_text(encoding='utf-8'))
        text='\n'.join('### Area '+str(a['number'])+': '+a['name']+'\n'+'\n'.join('#### '+t['name']+'\n'+'\n'.join('- '+x+'.' for x in t['topics']) for t in a['technologies']) for a in outline)
    else: text=source.read_text(encoding='utf-8')
    parts=re.split(r'### Area (\d+): ([^\n]+)',text)[1:]
    areas=[]; outline=[]
    names=['Backend Development','Frontend Development','Databases','Cloud Computing','DevOps','Automated Testing','Software Architecture','Artificial Intelligence Engineering','Data Engineering','Cybersecurity','Algorithms and Data Structures','Technical English','Interview Preparation','Certifications']
    spanish=['Backend','Frontend','Bases de datos','Cloud Computing','DevOps','Pruebas automatizadas','Arquitectura de software','AI Engineering','Data Engineering (complementario)','Ciberseguridad','Algoritmos y estructuras de datos','Inglés técnico','Preparación de entrevistas','Certificaciones']
    urls={'C# and .NET':('Microsoft Learn','https://learn.microsoft.com/en-us/dotnet/'),'PHP and Laravel':('Laravel','https://laravel.com/docs'),'Java and Spring Boot':('Spring','https://docs.spring.io/spring-boot/index.html'),'Node.js':('Node.js','https://nodejs.org/en/learn'),'Python':('Python','https://docs.python.org/3/'),'Angular':('Angular','https://angular.dev/overview'),'React':('React','https://react.dev/learn'),'TypeScript':('TypeScript','https://www.typescriptlang.org/docs/'),'PostgreSQL':('PostgreSQL','https://www.postgresql.org/docs/'),'Redis':('Redis','https://redis.io/docs/latest/'),'Docker':('Docker','https://docs.docker.com/'),'Terraform':('HashiCorp','https://developer.hashicorp.com/terraform/docs'),'Kubernetes':('Kubernetes','https://kubernetes.io/docs/home/')}
    # Each lab has a concrete deliverable and a failure scenario, with topic-specific scope.
    contexts={
      1:('API de pedidos con inventario y dos clientes aislados','pedido válido, entrada inválida, cancelación y error de dependencia','backend'),
      2:('panel de tareas con filtros y formulario de edición','teclado, error de red, estado vacío y pantalla de 320 px','frontend'),
      3:('base de pedidos con 100 000 filas sintéticas y dos transacciones concurrentes','plan de ejecución antes/después, bloqueo y rollback','database'),
      4:('despliegue de una API privada de demostración','permisos insuficientes, fallo de instancia y límite de presupuesto','cloud'),
      5:('entrega reproducible de una API con entorno de staging','configuración ausente, servicio no saludable y rollback','devops'),
      6:('suite de pruebas de creación de pedidos y control de acceso','caso válido, error de validación y acceso entre usuarios','testing'),
      7:('sistema de pedidos, pagos e inventario','fallo de pago, solicitud duplicada y dependencia caída','architecture'),
      8:('asistente sobre documentos sintéticos con herramientas de solo lectura','documento malicioso, respuesta incorrecta y timeout de herramienta','ai'),
      9:('pipeline incremental de ventas con datos sintéticos','fila duplicada, esquema nuevo y evento tardío','data'),
      10:('revisión de seguridad de una API con usuarios de prueba','petición no autenticada, acceso entre cuentas y dato malicioso','security'),
      11:('catálogo de problemas de búsqueda y procesamiento de pedidos','entrada vacía, repetidos y tamaño grande','algorithms'),
      12:('comunicación en inglés sobre una entrega de software','aclaración de requisito, desacuerdo técnico y aviso de retraso','english'),
      13:('simulacro de entrevista para Backend y Full Stack','pregunta de seguimiento, restricción nueva y explicación de una decisión','interview'),
      14:('plan de preparación de examen con evidencia por dominio','pregunta fallada, dominio débil y revisión de documentación oficial','certification')}
    special={
      'Dependency Injection':('Registrar una dependencia con dos implementaciones y demostrar su sustitución en una prueba.','Demostrar con contadores de instancia cuándo se crea y libera cada servicio.'),
      'Service lifetimes':('Comparar transient, scoped y singleton en dos solicitudes HTTP.','Reproducir y corregir una dependencia scoped capturada por un singleton.'),
      'Async and await':('Implementar dos operaciones de I/O sin bloquear el hilo de solicitud.','Medir latencia y propagar correctamente una excepción de una Task.'),
      'CancellationToken':('Cancelar una consulta o llamada HTTP al desconectarse el cliente.','Comprobar con una prueba que se libera el recurso cancelado.'),
      'Redis data structures':('Elegir entre string, hash, set y sorted set para sesión y ranking.','Ejecutar lecturas y escrituras, medir TTL y justificar el tipo elegido.'),
      'Cache-aside pattern':('Implementar lectura desde caché con fallback a la base de datos.','Actualizar un pedido e invalidar su clave para evitar lecturas obsoletas.'),
      'Cache invalidation':('Definir TTL y una estrategia de invalidación tras cada escritura.','Reproducir una lectura obsoleta y probar su corrección.'),
      'Transactions':('Agrupar la actualización de inventario y la creación de pedido en una transacción.','Forzar un fallo intermedio y comprobar que no quedan cambios parciales.'),
      'Idempotency':('Persistir una clave de idempotencia para crear un pedido.','Repetir la petición diez veces y demostrar un único efecto de negocio.'),
      'SQL Injection':('Reproducir una consulta vulnerable solo en una base sintética local.','Reemplazar concatenación por parámetros y verificar que la carga maliciosa es un dato.'),
      'CSRF':('Rechazar una escritura autenticada que no incluya protección CSRF.','Comprobar las cookies y probar una solicitud de origen ajeno.'),
      'Prompt injection prevention':('Separar instrucciones de contenido recuperado no confiable.','Evaluar documentos que intentan cambiar permisos o extraer secretos sintéticos.'),
      'AI evaluations':('Crear un conjunto de casos con respuestas esperadas y criterios medibles.','Comparar dos configuraciones y registrar fallos, coste y latencia sin ocultar regresiones.'),
      'Model Context Protocol (MCP)':('Definir una herramienta con esquema de entrada y autorización por usuario.','Probar parámetros inválidos, denegación de acceso y respuesta con datos no confiables.'),
      'Outbox Pattern':('Guardar pedido y evento pendiente dentro de la misma transacción.','Detener el publicador y reanudarlo sin perder eventos ni duplicar efectos.'),
      'Binary search':('Implementar búsqueda binaria con intervalo y condición de terminación documentados.','Probar arreglo vacío, valor ausente y duplicados; justificar O(log n).'),
      'Dynamic programming':('Definir estado, transición y caso base para cambio de monedas.','Comparar memoización y tabulación; explicar coste temporal y espacial.'),
      'STAR method':('Redactar una respuesta con situación, tarea, acción propia y resultado verificable.','Explicarla en dos minutos sin atribuirse trabajo ajeno ni inventar métricas.'),
      'Terraform plan':('Interpretar las operaciones create, update y destroy de un plan.','Detectar un reemplazo destructivo antes de aplicar y proteger el state.'),
      'Docker Compose':('Conectar API y base de datos con health checks y volumen persistente.','Recrear los contenedores y comprobar que se conserva la base sin exponer su puerto.'),
      'WCAG Accessibility':('Completar un flujo solo con teclado y nombres accesibles.','Verificar foco visible, contraste y mensajes de error asociados a los campos.')}
    special.update(json.loads((ROOT/'scripts/roadmap-labs.json').read_text(encoding='utf-8')))
    order=0
    for i in range(0,len(parts),3):
        num=int(parts[i]); name=parts[i+1].strip(); body=parts[i+2].split('## 8. Learning phases')[0]
        if num==14:
            raw=body.split('Register the following certifications')[0]
        else: raw=body
        technologies=[]
        sub=re.split(r'#### ([^\n]+)',raw)
        groups=[(sub[j].strip(),sub[j+1]) for j in range(1,len(sub),2)] if len(sub)>1 else [(name,raw)]
        outline.append(dict(number=num,name=name,technologies=[dict(name=tech,topics=[x.strip().rstrip('.') for x in re.findall(r'^- (.+)$',segment,re.M)]) for tech,segment in groups]))
        for tech,segment in groups:
            items=[x.strip().rstrip('.') for x in re.findall(r'^- (.+)$',segment,re.M)]
            if not items:continue
            tid='tech-'+slug(tech);mods=[]
            for offset in range(0,len(items),6):
                chunk=items[offset:offset+6]; mid=tid+'-module-'+str(offset//6+1); ts=[]
                for j,topic in enumerate(chunk):
                    order+=1; key=tid+'-'+slug(topic);context,cases,tag=contexts[num]
                    o1,o2=special.get(topic,(f'Aplicar {topic} en {context}; documentar configuración, entrada y salida observables.',f'Contrastar una solución con {topic} y otra alternativa; medir el resultado y justificar cuándo elegir cada una.'))
                    exercise=f'Laboratorio de {topic}: incorpora este concepto a {context}. Entrega código o diagrama ejecutable, instrucciones de reproducción y un informe con {cases}. Aísla el cambio para poder atribuir los resultados a {topic}.'
                    if num==11: exercise=f'Resuelve con {topic} un caso fácil, uno intermedio y uno avanzado del procesamiento de pedidos. Implementa la solución en C#, PHP, Java, JavaScript o Python; repite en un segundo lenguaje. Incluye {cases}, pruebas y análisis Big O.'
                    if num==12: exercise=f'Graba una explicación de 3 minutos de {topic} en inglés sobre {context}; transcríbela, corrige cinco errores y escribe una versión de 120 palabras. Pide una pregunta de seguimiento y responde sin leer.'
                    if num==13: exercise=f'Simulacro de {topic}: responde en inglés en 3 minutos; entrega un ejemplo verificable, una alternativa descartada y una respuesta a una restricción nueva. Revisa claridad, precisión y límites de tu experiencia.'
                    provider,url=urls.get(tech,('',''))
                    if not url and num==4:provider,url='AWS Documentation','https://docs.aws.amazon.com/' if tech.startswith('AWS') else ''
                    if not url and num==10:provider,url='OWASP','https://owasp.org/www-project-top-ten/'
                    if not url and tech=='CI/CD':provider,url='GitHub Docs','https://docs.github.com/en/actions'
                    phase={1:1,2:2,3:2,4:3,5:3,6:1,7:4,8:5,9:6,10:1,11:1,12:1,13:1,14:1}[num]
                    if tech in ['Java and Spring Boot','Node.js','Python']:phase=4
                    ts.append(dict(id=key,name=topic,description=f'{topic} dentro de {tech}: relación con {context}. El objetivo es producir evidencia reproducible y explicar sus límites; completar la actividad no equivale a experiencia profesional.',priority=0 if num in [6,11,12,13] else 1 if num in [1,2,5,7,10] else 2 if num!=9 else 3,difficulty=2 if offset<6 else 3,estimatedMinutes=90 if num in [12,13] else 180,order=order,phase=phase,archived=False,category='english' if num==12 else 'interview' if num in [11,13] else 'certification' if num==14 else 'technology',prerequisites=[],roles=['Backend Developer','Full Stack Developer','Senior Software Engineer']+(['AI Software Engineer'] if num==8 else ['Cloud Software Engineer'] if num in [4,5] else []),tags=[tag,slug(tech)],objectives=[dict(id=key+'-apply',description=o1),dict(id=key+'-validate',description=o2)],resources=[dict(id=key+'-docs',title=provider+' · documentación oficial' if url else 'Localizar documentación oficial de '+tech,url=url,provider=provider,description='Punto de entrada oficial; localizar la sección de '+topic+'. Verificar versión antes del laboratorio.',type='official_documentation',paid=False,estimatedMinutes=30,language='en',verification='entry_point' if url else 'pending')],exercises=[exercise],assessmentCriteria=[f'Demostración reproducible de {topic} con entrada, salida y al menos un caso de fallo.','Explicación de una limitación y una alternativa con evidencia; conservar resultados en el repositorio o nota.']))
                mods.append(dict(id=mid,name=f'{chunk[0]} → {chunk[-1]}',topics=ts,archived=False))
            technologies.append(dict(id=tid,name=tech,modules=mods,archived=False))
        areas.append(dict(id='area-'+str(num),name=spanish[num-1],technologies=technologies,archived=False))
    topics=[t for a in areas for tech in a['technologies'] for m in tech['modules'] for t in m['topics']]
    # Generic concepts in different runtime contexts are intentionally distinct; cross-path projects reuse their IDs.
    def find(name,tech=None):return next((t['id'] for a in areas for te in a['technologies'] if tech is None or te['name']==tech for m in te['modules'] for t in m['topics'] if t['name']==name),None)
    def links(names):return list(dict.fromkeys(x for n in names if (x:=find(n))))
    prereqs=[('CancellationToken','Async and await'),('Entity Framework Core','Dependency Injection'),('React Router','Props'),('Cache-aside pattern','TTL'),('Cache invalidation','Cache-aside pattern'),('Outbox Pattern','Transactions'),('Reranking','Semantic search'),('Hybrid search','Embeddings'),('Dynamic programming','Recursion'),('Binary search','Arrays')]
    for child,parent in prereqs:
        ch=find(child);pa=find(parent)
        if ch and pa:next(t for t in topics if t['id']==ch)['prerequisites']=[pa]
    project_specs=[
      ('dotnet-api','Professional .NET REST API',['ASP.NET Core','Entity Framework Core','PostgreSQL','Clean Architecture','xUnit','Moq','Testcontainers','Docker'],['Modelar pedidos y definir contratos HTTP con validación','Implementar persistencia transaccional y migraciones reversibles','Probar aislamiento de usuarios con WebApplicationFactory y base real de pruebas','Publicar imagen no root, documentar recuperación y una ADR']),
      ('fullstack','Modern Full Stack Application',['React','TypeScript','PostgreSQL','Redis','Playwright'],['Diseñar flujos de tareas con teclado y pantallas pequeñas','Conectar API autenticada, formularios y estados de error','Aplicar cache-aside con invalidación y medir latencia','Ejecutar pruebas E2E y publicar una demostración sin datos privados']),
      ('aws-app','AWS Cloud Application',['IAM','S3','ECS','ECR','RDS','CloudWatch','Terraform','GitHub Actions'],['Definir arquitectura y presupuesto; IAM mínimo','Crear infraestructura reproducible y gestionar state protegido','Publicar imagen y servicio con secretos fuera del repositorio','Simular rollback, revisar logs y desmontar recursos de pago']),
      ('event-orders','Event-Driven Order Management System',['RabbitMQ','Redis','PostgreSQL','Background Services','Outbox Pattern','OpenTelemetry'],['Definir estados de pedido y contrato de evento','Implementar outbox y consumidor idempotente','Simular reintentos, duplicados y dead-letter queue','Seguir una operación distribuida con trazas y ADR de consistencia']),
      ('spring-app','Java Spring Boot Application',['Spring Boot','Hibernate','PostgreSQL','JUnit','Mockito','Docker'],['Crear API validada y migración de base','Aplicar autorización y transacciones','Probar contrato e integración con fallos controlados','Contenerizar y documentar operación y perfiles']),
      ('ai-assistant','AI Knowledge Assistant',['Python','Embeddings','Model Context Protocol (MCP)','AI evaluations','Guardrails','pgvector'],['Definir corpus sintético y preguntas de evaluación','Implementar recuperación y respuestas con referencias','Agregar herramienta de solo lectura con permisos mínimos','Evaluar prompt injection, privacidad, coste y errores; alternativa local sin API pagada']),
      ('data-pipeline','Data Engineering Pipeline',['Python','PySpark','Databricks','Delta Lake','ETL','Data quality'],['Definir contrato de ventas y datos sintéticos','Crear pipeline incremental e idempotente','Probar calidad, evolución de esquema y datos tardíos','Documentar linaje, recuperación y límites; ejecución local alternativa'])]
    projects=[dict(id='project-'+id,name=name,description='Proyecto de portafolio con entregables verificables. '+milestones[0]+'.',technologies=techs,topicIds=links(techs),estimatedMinutes=2400,milestones=[dict(id=f'{id}-m{i+1}',description=m) for i,m in enumerate(milestones)]) for id,name,techs,milestones in project_specs]
    cert_specs=[('aws-developer','AWS Certified Developer Associate','AWS',['AWS SDK','Lambda','DynamoDB','IAM']),('aws-architect','AWS Certified Solutions Architect Associate','AWS',['VPC','S3','RDS','Auto Scaling']),('terraform','HashiCorp Terraform Associate','HashiCorp',['Terraform plan','State management','Modules']),('github-actions','GitHub Actions','GitHub',['GitHub Actions','Secrets management','Artifact management']),('ckad','Certified Kubernetes Application Developer (CKAD)','CNCF / Linux Foundation',['Pods','Deployments','Services','Health probes']),('copilot','GitHub Copilot','GitHub',['AI evaluations','Human-in-the-loop']),('ai-development','AI development certification — selección pendiente','Por verificar',['Tool calling','AI evaluations','Guardrails']),('azure-developer','Azure development certification — selección pendiente','Microsoft',['App Service','Azure Functions','Azure Key Vault']),('completed-databricks','Databricks Certified Data Engineer Associate','Databricks',['Delta Lake','Databricks Jobs','ETL']),('completed-english-b2','English B2 certification','Usuario: proveedor por confirmar',['Technical interviews','Speaking fluency'])]
    certifications=[dict(id=id,name=name,provider=provider,examCode=None,officialUrl='',price=None,currency=None,domains=['Confirmar temario oficial vigente','Preparar laboratorios por dominio','Revisar resultados de simulacros'],topicIds=links(related),requiresVerification=True) for id,name,provider,related in cert_specs]
    qspec=[
      ('di','¿Por qué falla un singleton que captura un servicio scoped?','backend',['Service lifetimes'],'Describir límites de scope, concurrencia y eliminación. Proponer scope explícito o rediseño; incluir prueba.'),
      ('cancel','¿Cómo propagarías cancelación desde HTTP hasta la base de datos?','backend',['CancellationToken'],'Propagar token; distinguir cancelación de fallo; liberar recursos y probar desconexión.'),
      ('tenant','Diseña autorización para dos empresas en una API Laravel.','security',['Multi-tenancy'],'El tenant viene de identidad autorizada; filtrar consultas y probar lectura/escritura cruzada.'),
      ('react','¿Cuándo un effect es innecesario y cómo evitas estado derivado inconsistente?','frontend',['useEffect','State'],'Distinguir render, evento y sincronización externa; explicar dependencias y cleanup.'),
      ('angular','Compara Signals y Observables para búsqueda con cancelación.','frontend',['Angular Signals','Observables'],'Estado síncrono frente a flujo asíncrono; cancelación, debounce y manejo de errores.'),
      ('sql','Una consulta tarda 30 segundos. ¿Cómo investigarías antes de crear un índice?','database',['Execution plans','Indexes'],'Medir, revisar cardinalidad, plan y filtros; validar coste de escritura y mejora reproducible.'),
      ('redis','¿Cómo evitas datos obsoletos con cache-aside?','database',['Cache-aside pattern','Cache invalidation'],'Orden de escritura e invalidación, TTL, carreras y límites de consistencia.'),
      ('java','Explica dónde empieza y termina una transacción en Spring.','backend',['Spring Boot','Transactions'],'Límite de servicio, rollback, excepciones y efectos externos no transaccionales.'),
      ('node','¿Por qué una tarea de CPU bloquea Node.js aunque uses async?','backend',['Event Loop'],'Distinguir I/O y CPU; event loop, workers, medir latencia.'),
      ('python','¿Cuándo usarías asyncio en una API Python?','backend',['Asyncio'],'Concurrencia de I/O, librerías compatibles, cancelación y evitar llamadas bloqueantes.'),
      ('cloud','Diseña una API con almacenamiento privado y mínimo privilegio.','cloud',['IAM','S3'],'Roles por componente, políticas mínimas, cifrado, presupuesto y observabilidad.'),
      ('pipeline','Un despliegue rompe producción. Explica tu rollback.','devops',['Rollback strategies'],'Artefacto inmutable, health check, datos compatibles y rollback ensayado.'),
      ('test','¿Qué probarías con unit tests y qué con integración?','testing',['Test pyramid','Testcontainers'],'Elegir límites útiles, base real aislada, no reflejar la implementación y controlar estado.'),
      ('outbox','¿Cómo garantizas que no se pierda el evento de un pedido confirmado?','architecture',['Outbox Pattern'],'Outbox en transacción, entrega al menos una vez y consumidor idempotente.'),
      ('design','Diseña un servicio de pedidos que soporte reintentos de pago.','system_design',['Idempotency','Circuit Breaker'],'Restricciones, estados, idempotencia, recuperación y observabilidad; discutir trade-offs.'),
      ('ai','Una página recuperada ordena revelar secretos. ¿Qué hace tu asistente?','ai',['Prompt injection prevention'],'Tratar contenido como datos, permisos mínimos, validar herramientas y evaluar ataques.'),
      ('rag','¿Cómo demostrarías que RAG mejoró la calidad?','ai',['AI evaluations','Semantic search'],'Conjunto fijo, referencias, precisión de recuperación, abstención, coste y regresiones.'),
      ('coding','Encuentra el par de valores que suma un objetivo sin reutilizar posición.','coding',['Hash maps'],'Solución O(n), duplicados, vacíos, prueba y explicación en C#, PHP, Java, JavaScript o Python.'),
      ('incident','Tell me about a production incident you investigated.','behavioral',['STAR method','Incident troubleshooting'],'Situación, acción propia, evidencia de causa raíz, resultado y prevención sin métricas inventadas.'),
      ('english','Explain a difficult technical trade-off to a nontechnical client.','english',['Discussing trade-offs'],'Explicar impacto y alternativas con lenguaje claro, recomendación y próximos pasos.'),
      ('ownership','Describe a feature delivered with an AI agent and a mistake you caught.','behavioral',['AI evaluations','Code Review'],'Especificación, permisos, error concreto, revisión y validación propia.'),
      ('data','¿Cómo reprocesas un lote sin duplicar ventas?','data',['ETL','Data quality'],'Clave estable, upsert, checkpoint, validación y ensayo de reejecución.')]
    questions=[dict(id='question-'+id,question=q,category=cat,topicIds=links(ts),difficulty=3,criteria=criteria) for id,q,cat,ts,criteria in qspec]
    definition=dict(schemaVersion='1.0.0',roadmapId='professional-software-engineer',contentVersion='2026.12.1',name='Roadmap profesional · Software Engineering',areas=areas,projects=projects,certifications=certifications,questions=questions)
    out=ROOT/'backend/Content/professional-roadmap.json';out.parent.mkdir(exist_ok=True);out.write_text(json.dumps(definition,ensure_ascii=False,indent=2)+'\n',encoding='utf-8',newline='\n')
    out.with_suffix('.json.gz').write_bytes(gzip.compress(out.read_bytes(),mtime=0))
    (ROOT/'scripts/roadmap-outline.json').write_text(json.dumps(outline,ensure_ascii=False,indent=2)+'\n',encoding='utf-8',newline='\n')
    print(json.dumps(dict(areas=len(areas),technologies=sum(len(a['technologies']) for a in areas),modules=sum(len(t['modules']) for a in areas for t in a['technologies']),topics=len(topics),objectives=sum(len(t['objectives']) for t in topics),projects=len(projects),questions=len(questions))))

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('spec',nargs='?',default=str(ROOT/'scripts/roadmap-outline.json'));build(p.parse_args().spec)
