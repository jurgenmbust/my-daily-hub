using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
namespace Hub;

public static class LearningEndpoints
{
    const int MaxBytes = 4 * 1024 * 1024;
    public static void MapHubLearning(this WebApplication app)
    {
        var api = app.MapGroup("/api/learning").RequireAuthorization();
        api.AddEndpointFilter(async (ctx, next) =>
        {
            try { return await next(ctx); }
            catch (ArgumentException e) { return Results.BadRequest(new { detail = e.Message }); }
            catch (JsonException) { return Results.BadRequest(new { detail = "JSON inválido o demasiado profundo." }); }
            catch (DbUpdateConcurrencyException) { return Results.Conflict(new { detail = "Los datos cambiaron. Recarga antes de guardar." }); }
            catch (DbUpdateException) { return Results.Conflict(new { detail = "Operación concurrente o referencia inválida. Recarga e intenta de nuevo." }); }
        });
        api.MapGet("", async (HttpContext c, HubDb db) =>
        {
            var owner = Access.Owner(c); var (w, content, config) = await Learning.Context(db, owner);
            var progress = await db.LearningProgress.AsNoTracking().Where(x => x.UserId == owner).ToListAsync();
            var records = await db.LearningRecords.AsNoTracking().Where(x => x.UserId == owner && x.Kind != "import" && x.Kind != "attempt" && x.Kind != "review").ToListAsync();
            // Expected interview answers are not included until an owned attempt is saved.
            var safe = Learning.Decode<LearningDefinition>(Learning.Encode(content)); safe.Questions = safe.Questions.Select(q => q with { Criteria = "" }).ToList();
            return Results.Ok(new { revision = w.Revision, content = safe, configuration = config, progress = progress.Select(ProgressView), records = records.Select(RecordView), today = await Today(db, owner) });
        });
        api.MapPost("/initialize", async (HttpContext c, HubDb db) =>
        {
            var owner = Access.Owner(c); var (w, content, _) = await Learning.Context(db, owner); var seed = Learning.Seed(); Learning.Validate(seed);
            if (!await db.LearningCatalogVersions.AnyAsync(x => x.Id == seed.ContentVersion)) db.LearningCatalogVersions.Add(new() { Id = seed.ContentVersion, Document = Learning.Encode(seed), Hash = Jobs.Hash(Learning.Encode(seed)) });
            // The supplied professional profile belongs to Jurgen, never to every household account.
            if (await db.Users.AnyAsync(x => x.Id == owner && x.Username == "jurgen")) foreach (var id in new[] { "completed-databricks", "completed-english-b2" })
            {
                if (!await db.LearningRecords.AnyAsync(x => x.UserId == owner && x.Kind == "certification" && x.Key == id)) db.LearningRecords.Add(new() { UserId = owner, Kind = "certification", Key = id, Data = Learning.Encode(new LearningArtifact { Status = "completed", Notes = "Certificación completada, declarada por el usuario en su perfil. Fechas y enlace de credencial pendientes." }) });
            }
            w.Revision++; await db.SaveChangesAsync(); return Results.Ok(new { revision = w.Revision });
        });
        api.MapPut("/configuration", async (LearningConfiguration input, HttpContext c, HubDb db) =>
        {
            Learning.Validate(input); var (w, _, _) = await Learning.Context(db, Access.Owner(c)); w.Configuration = Learning.Encode(input); w.Revision++; await db.SaveChangesAsync(); return Results.Ok(input);
        });
        api.MapPut("/progress/{id}", async (string id, ProgressInput input, HttpContext c, HubDb db) =>
        {
            var owner = Access.Owner(c); var (w, content, config) = await Learning.Context(db, owner); var topic = content.Topics().SingleOrDefault(t => t.Id == id); if (topic is null) return Results.NotFound(); Learning.Validate(input, topic);
            var p = await db.LearningProgress.SingleOrDefaultAsync(x => x.UserId == owner && x.TopicId == id); if (p is null) { Learning.Require(input.Revision == 0, "Evaluación desactualizada."); p = new() { UserId = owner, TopicId = id }; db.LearningProgress.Add(p); } else if (p.Revision != input.Revision) return Results.Conflict(new { detail = "Evaluación desactualizada. Recarga." });
            p.Status = input.Status; p.Knowledge = input.Knowledge; p.Experience = input.Experience; p.Objectives = Learning.Encode(input.Objectives); p.Resources = Learning.Encode(input.Resources); p.Notes = input.Notes; p.Evidence = Learning.Encode(input.Evidence); p.InterviewReady = input.InterviewReady; p.AssessedAt = DateTime.UtcNow;
            if (p.Status == "completed" && p.CompletedAt is null) { p.CompletedAt = DateTime.UtcNow; p.NextReview = (await Today(db, owner)).AddDays(config.ReviewIntervals[0]); } else if (p.Status != "completed") p.CompletedAt = null;
            p.Revision++; w.Revision++; await db.SaveChangesAsync(); return Results.Ok(ProgressView(p));
        });
        api.MapPost("/reviews/{id}", async (string id, ReviewInput input, HttpContext c, HubDb db) =>
        {
            var owner = Access.Owner(c); var (w, content, config) = await Learning.Context(db, owner); var p = await db.LearningProgress.SingleOrDefaultAsync(x => x.UserId == owner && x.TopicId == id); if (p is null) return Results.NotFound(); if (p.Revision != input.Revision) return Results.Conflict();
            p.NextReview = Learning.NextReview(p, config, input.Rating, await Today(db, owner)); if (input.Rating == "forgot") p.Status = "needs_review";
            p.LastStudied = await Today(db, owner); p.Revision++; w.Revision++; db.LearningRecords.Add(new() { UserId = owner, Kind = "review", Key = Guid.NewGuid().ToString(), Data = Learning.Encode(new LearningArtifact { TopicIds = [id], Rating = input.Rating, NextReview = p.NextReview }) }); await db.SaveChangesAsync(); return Results.Ok(ProgressView(p));
        });
        api.MapGet("/sessions", async (HttpContext c, HubDb db, DateOnly? from, DateOnly? to, int? page, string? topicId) =>
        {
            var owner = Access.Owner(c); int pg = page ?? 1; Learning.Require(pg is >= 1 and <= 10000, "Página inválida."); var q = db.LearningSessions.AsNoTracking().Where(s => s.UserId == owner); if (from.HasValue) q = q.Where(s => s.Date >= from); if (to.HasValue) q = q.Where(s => s.Date <= to);
            if (topicId is not null) { Learning.Require(Learning.Id(topicId), "Tema inválido."); q = q.Where(s => s.TopicId == topicId); }
            return Results.Ok(new { total = await q.CountAsync(), focusSeconds = await q.SumAsync(s => (long)s.FocusSeconds), items = (await q.OrderByDescending(s => s.Date).ThenBy(s => s.Slot).Skip((pg - 1) * 100).Take(100).ToListAsync()).Select(SessionView) });
        });
        api.MapGet("/schedule", async (HttpContext c, HubDb db, DateOnly from, DateOnly to) =>
        {
            Learning.Require(to >= from && to.DayNumber - from.DayNumber <= 62, "Selecciona hasta 62 días."); var owner = Access.Owner(c);
            var rows = await db.LearningSessions.AsNoTracking().Where(s => s.UserId == owner && s.Date >= from && s.Date <= to).OrderBy(s => s.Date).ThenBy(s => s.Slot).ToListAsync(); return Results.Ok(rows.Select(SessionView));
        });
        api.MapGet("/active", async (HttpContext c, HubDb db) => { var owner = Access.Owner(c); var s = await db.LearningSessions.AsNoTracking().SingleOrDefaultAsync(x => x.UserId == owner && x.ActiveSince != null); return Results.Ok(new { session = s is null ? null : SessionView(s) }); });
        api.MapPost("/plan", async (LearningPlanInput input, HttpContext c, HubDb db) =>
        {
            var owner = Access.Owner(c); var (w, content, config) = await Learning.Context(db, owner); Learning.Require(input.Days is >= 1 and <= 7 && input.From >= await Today(db, owner), "Planifica entre 1 y 7 días desde hoy.");
            var progress = await db.LearningProgress.Where(x => x.UserId == owner).ToDictionaryAsync(x => x.TopicId); var today = await Today(db, owner);
            var active = Learning.ActiveTopics(content).Where(t => Learning.Available(t, progress) && (!progress.TryGetValue(t.Id, out var p) || p.Status is not ("completed" or "skipped" or "blocked") || p.NextReview <= today)).OrderBy(t => progress.TryGetValue(t.Id, out var p) && p.NextReview <= today ? 0 : 1).ThenBy(t => progress.TryGetValue(t.Id, out var p) && p.Status == "in_progress" ? 0 : 1).ThenBy(t => t.Roles.Intersect(config.Roles).Any() ? 0 : 1).ThenBy(t => t.Priority).ThenBy(t => progress.TryGetValue(t.Id, out var assessed) ? assessed.Knowledge ?? 0 : 0).ThenBy(t => t.Phase).ThenBy(t => t.Order).ToList();
            var until = input.From.AddDays(input.Days - 1); var existing = await db.LearningSessions.Where(s => s.UserId == owner && s.Date >= input.From && s.Date <= until).ToListAsync();
            var capacity = Learning.Capacity(config); int index = 0; var weekStart = input.From.AddDays(-(((int)input.From.DayOfWeek + 6) % 7)); var weekEnd = until.AddDays(6 - (((int)until.DayOfWeek + 6) % 7)); var allExisting = await db.LearningSessions.Where(s => s.UserId == owner && s.Date >= weekStart && s.Date <= weekEnd).ToListAsync();
            for (var date = input.From; date <= until; date = date.AddDays(1))
            {
                if (!config.StudyDays.Contains((int)date.DayOfWeek)) continue;
                var day = existing.Where(s => s.Date == date).ToList();
                if (!input.Regenerate && day.Any(s => s.Slot.StartsWith("auto-"))) continue;
                if (input.Regenerate) foreach (var old in day.Where(s => s.Status == "planned" && s.StartedAt == null && s.Slot.StartsWith("auto-"))) { db.LearningSessions.Remove(old); if (old.TaskId is Guid tid) { var task = await db.Tasks.SingleOrDefaultAsync(t => t.Id == tid && t.UserId == owner); if (task is not null) db.Tasks.Remove(task); } }
                var kept = day.Where(s => !input.Regenerate || s.Status != "planned" || s.StartedAt != null || !s.Slot.StartsWith("auto-")).ToList(); int focus = Math.Max(0, capacity.Focus - kept.Where(s => s.Status != "skipped").Sum(s => Math.Max(s.PlannedMinutes, (int)Math.Ceiling(s.FocusSeconds / 60.0)))); int breaks = Math.Max(0, capacity.Break - kept.Sum(s => s.PlannedBreakMinutes));
                var monday = date.AddDays(-(((int)date.DayOfWeek + 6) % 7)); var weekly = allExisting.Where(s => s.Date >= monday && s.Date <= monday.AddDays(6) && s.Status != "skipped" && db.Entry(s).State != EntityState.Deleted).Sum(s => Math.Max(s.PlannedMinutes, (int)Math.Ceiling(s.FocusSeconds / 60.0))); focus = Math.Min(focus, Math.Max(0, capacity.Focus * config.StudyDays.Length - weekly));
                var allocated = Learning.Categories.ToDictionary(k => k, k => kept.Where(s => s.Category == k).Sum(s => s.PlannedMinutes)); int slots = 0; int blockUsed = kept.Sum(s => s.PlannedMinutes) % config.FocusMinutes;
                while (focus > 0 && active.Count > 0 && slots++ < 100)
                {
                    string category = Learning.Categories.Where(k => config.Allocation[k] > 0).OrderBy(k => allocated[k] - capacity.Focus * config.Allocation[k] / 100.0).First();
                    var pool = active.Where(t => category == "english" ? t.Category == "english" : category == "interview" ? t.Category == "interview" : category == "certification" ? content.Certifications.FirstOrDefault()?.TopicIds.Contains(t.Id) == true : category == "project" ? content.Projects.FirstOrDefault()?.TopicIds.Contains(t.Id) == true : t.Category == "technology").Take(4).ToList();
                    if (pool.Count == 0) pool = active.Take(4).ToList(); var topic = pool[0]; index++; int deficit = Math.Max(1, (int)Math.Ceiling(capacity.Focus * config.Allocation[category] / 100.0) - allocated[category]); int mins = Math.Min(Math.Min(focus, config.FocusMinutes - blockUsed), deficit); blockUsed += mins; int rest = blockUsed == config.FocusMinutes || mins == focus ? Math.Min(breaks, config.BreakMinutes) : 0; if (blockUsed == config.FocusMinutes) blockUsed = 0;
                    var s = new LearningSession { UserId = owner, TopicId = topic.Id, Date = date, Slot = "auto-" + slots.ToString("D3"), Category = category, PlannedMinutes = mins, PlannedBreakMinutes = rest, Exercise = topic.Exercises.FirstOrDefault() ?? "" }; AddTask(db, s, topic.Name); db.LearningSessions.Add(s); allExisting.Add(s); focus -= mins; breaks -= rest; allocated[category] += mins;
                }
            }
            w.Revision++; await db.SaveChangesAsync(); return Results.Ok(new { revision = w.Revision });
        });
        api.MapPost("/sessions", async (ManualSessionInput input, HttpContext c, HubDb db) =>
        {
            var owner = Access.Owner(c); var (w, content, config) = await Learning.Context(db, owner); var t = content.Topics().SingleOrDefault(t => t.Id == input.TopicId); if (t is null) return Results.NotFound();
            Learning.Require(input.PlannedMinutes is >= 1 and <= 720 && input.PlannedBreakMinutes is >= 0 and <= 120 && Learning.Categories.Contains(input.Category), "Duración inválida."); await CheckCapacity(db, owner, config, input.Date, input.PlannedMinutes, input.PlannedBreakMinutes);
            var s = new LearningSession { UserId = owner, TopicId = t.Id, Date = input.Date, Slot = "manual-" + Guid.NewGuid(), Category = input.Category, PlannedMinutes = input.PlannedMinutes, PlannedBreakMinutes = input.PlannedBreakMinutes }; AddTask(db, s, t.Name); db.LearningSessions.Add(s); w.Revision++; await db.SaveChangesAsync(); return Results.Created("/api/learning/sessions", SessionView(s));
        });
        api.MapPut("/sessions/{id:guid}", async (Guid id, SessionInput input, HttpContext c, HubDb db) =>
        {
            var owner = Access.Owner(c); var (w, content, config) = await Learning.Context(db, owner); var s = await db.LearningSessions.SingleOrDefaultAsync(x => x.Id == id && x.UserId == owner); if (s is null) return Results.NotFound(); if (s.Revision != input.Revision) return Results.Conflict(new { detail = "Sesión desactualizada. Recarga." });
            Learning.Require(Learning.Text(input.Notes, 10000) && Learning.Text(input.Difficulties, 4000) && Learning.Text(input.Exercise, 3000), "Notas demasiado largas."); var now = DateTime.UtcNow;
            Learning.Require(s.Status is not ("completed" or "skipped"), "Esta sesión está cerrada.");
            if (input.Action is "start" or "resume" or "break")
            {
                Learning.Require(!await db.LearningSessions.AnyAsync(x => x.UserId == owner && x.Id != id && x.ActiveSince != null), "Ya hay un temporizador activo."); Learning.Accrue(s, now); s.StartedAt ??= now; s.ActiveSince = now; s.ActiveKind = input.Action == "break" ? "break" : "focus"; s.Status = "in_progress";
            }
            else if (input.Action is "pause" or "stop") { Learning.Accrue(s, now); s.Status = "paused"; }
            else if (input.Action is "complete" or "skip") { Learning.Accrue(s, now); s.Status = input.Action == "complete" ? "completed" : "skipped"; s.EndedAt = now; }
            else if (input.Action == "manual") { Learning.Require(s.ActiveSince is null && input.FocusMinutes is >= 0 and <= 720 && input.BreakMinutes is >= 0 and <= 180, "Pausa el reloj y registra hasta 12 horas."); s.FocusSeconds += input.FocusMinutes!.Value * 60; s.BreakSeconds += input.BreakMinutes!.Value * 60; s.Status = "paused"; s.StartedAt ??= now; }
            else if (input.Action == "reschedule") { Learning.Require(s.ActiveSince is null && input.Date is not null && input.Date >= await Today(db, owner), "Pausa el reloj y elige una fecha futura."); await CheckCapacity(db, owner, config, input.Date!.Value, s.PlannedMinutes, s.PlannedBreakMinutes, s.Id); s.Date = input.Date.Value; }
            else Learning.Require(input.Action == "notes", "Acción desconocida.");
            s.Notes = input.Notes; s.Difficulties = input.Difficulties; s.Exercise = input.Exercise; s.Revision++; w.Revision++;
            if (s.TaskId is Guid taskId) { var task = await db.Tasks.SingleOrDefaultAsync(t => t.Id == taskId && t.UserId == owner); if (task is not null) { task.StartDate = s.Date; task.DueDate = s.Date; task.Archived = s.Status == "skipped"; if (s.Status == "completed") { var done = await db.Completions.SingleOrDefaultAsync(x => x.TaskId == taskId && x.Date == s.Date); if (done is null) db.Completions.Add(new() { TaskId = taskId, UserId = owner, Date = s.Date, Done = true }); else done.Done = true; } } }
            if (s.FocusSeconds > 0) { var p = await db.LearningProgress.SingleOrDefaultAsync(x => x.UserId == owner && x.TopicId == s.TopicId); if (p is null) { p = new() { UserId = owner, TopicId = s.TopicId }; db.LearningProgress.Add(p); } p.LastStudied = s.Date; p.Revision++; }
            await db.SaveChangesAsync(); return Results.Ok(SessionView(s));
        });
        api.MapGet("/records/{kind}", async (string kind, HttpContext c, HubDb db, int? page) => { Learning.Require(Kinds.Contains(kind), "Tipo desconocido."); int pg = page ?? 1; Learning.Require(pg is >= 1 and <= 10000, "Página inválida."); var owner = Access.Owner(c); var q = db.LearningRecords.AsNoTracking().Where(x => x.UserId == owner && x.Kind == kind); return Results.Ok(new { total = await q.CountAsync(), items = (await q.OrderByDescending(x => x.UpdatedAt).Skip((pg - 1) * 50).Take(50).ToListAsync()).Select(RecordView) }); });
        api.MapPut("/records/{kind}/{key}", async (string kind, string key, ArtifactInput input, HttpContext c, HubDb db) =>
        {
            Learning.Require(new[] { "project", "certification", "attempt", "job_skill" }.Contains(kind) && Learning.Id(key), "Tipo o identificador inválido."); var owner = Access.Owner(c); var (w, content, _) = await Learning.Context(db, owner); Learning.Validate(input.Value, content, kind);
            if (kind == "project") { var p = content.Projects.SingleOrDefault(p => p.Id == key); Learning.Require(p is not null && input.Value.Completed.All(id => p.Milestones.Any(m => m.Id == id)), "Hito desconocido."); }
            if (kind == "certification") Learning.Require(content.Certifications.Any(p => p.Id == key), "Certificación desconocida.");
            LearningQuestion? question = null; if (kind == "attempt") { Learning.Require(input.Value.TopicIds.Length > 0, "Selecciona el tema de la pregunta."); question = content.Questions.SingleOrDefault(q => q.Id == input.Value.Name); Learning.Require(question is not null, "Pregunta desconocida."); input.Value.NextReview = (await Today(db, owner)).AddDays(input.Value.Confidence < 3 ? 1 : 7); }
            if (kind == "job_skill") Learning.Require(input.Value.JobId is Guid job && await db.JobApplications.AnyAsync(j => j.Id == job && j.UserId == owner), "Postulación desconocida.");
            var r = await db.LearningRecords.SingleOrDefaultAsync(x => x.UserId == owner && x.Kind == kind && x.Key == key); if (r is null) { Learning.Require(input.Revision == 0, "Registro desactualizado."); r = new() { UserId = owner, Kind = kind, Key = key }; db.LearningRecords.Add(r); } else { Learning.Require(kind != "attempt", "Los intentos anteriores son inmutables."); if (r.Revision != input.Revision) return Results.Conflict(new { detail = "Registro desactualizado." }); }
            if (kind == "certification" && input.Value.Score is not null && (r.Revision == 0 || Learning.Decode<LearningArtifact>(r.Data).Score != input.Value.Score)) db.LearningRecords.Add(new() { UserId = owner, Kind = "cert_practice", Key = Guid.NewGuid().ToString(), Data = Learning.Encode(new LearningArtifact { Name = key, Score = input.Value.Score, Notes = input.Value.Notes }) });
            r.Data = Learning.Encode(input.Value); r.UpdatedAt = DateTime.UtcNow; r.Revision++; w.Revision++;
            // Project evidence is a reference, never an automatic mastery or completion claim.
            await db.SaveChangesAsync(); return Results.Ok(new { record = RecordView(r), criteria = question?.Criteria });
        });
        api.MapGet("/statistics", Statistics);
        api.MapGet("/cv", async (HttpContext c, HubDb db) => { var owner = Access.Owner(c); var (_, content, _) = await Learning.Context(db, owner); var rows = await db.LearningProgress.AsNoTracking().Where(x => x.UserId == owner).ToListAsync(); return Results.Ok(rows.Select(p => new { topicId = p.TopicId, name = content.Topics().SingleOrDefault(t => t.Id == p.TopicId)?.Name, p.Knowledge, p.Experience, p.AssessedAt, p.InterviewReady, classification = Learning.CvClass(p), evidence = Learning.Decode<LearningEvidence[]>(p.Evidence) })); });
        api.MapGet("/export", Export);
        api.MapPost("/import/preview", async (HttpContext c, HubDb db) => await Import(c, db, false));
        api.MapPost("/import/confirm", async (HttpContext c, HubDb db) => await Import(c, db, true));
    }
    static readonly string[] Kinds = ["project", "certification", "attempt", "review", "job_skill", "cert_practice", "import"];
    public record ReviewInput(int Revision, string Rating);
    static async Task<DateOnly> Today(HubDb db, Guid id) => FitnessCodec.Today(await db.Users.Where(u => u.Id == id).Select(u => u.Timezone).SingleAsync());
    static object ProgressView(LearningProgress p) => new { p.TopicId, p.Status, p.Knowledge, p.Experience, objectives = Learning.Decode<string[]>(p.Objectives), resources = Learning.Decode<string[]>(p.Resources), p.Notes, evidence = Learning.Decode<LearningEvidence[]>(p.Evidence), p.InterviewReady, p.AssessedAt, p.CompletedAt, p.LastStudied, p.NextReview, p.ReviewStep, p.Revision };
    static object RecordView(LearningRecord r) => new { r.Kind, r.Key, value = Learning.Decode<LearningArtifact>(r.Data), r.Revision, r.UpdatedAt };
    static object SessionView(LearningSession s) => new { s.Id, s.TopicId, s.Date, s.Slot, s.Category, s.PlannedMinutes, s.PlannedBreakMinutes, s.Status, s.ActiveKind, s.ActiveSince, s.StartedAt, s.EndedAt, focusSeconds = s.FocusSeconds + (s.ActiveKind == "focus" ? Learning.Elapsed(s, DateTime.UtcNow) : 0), breakSeconds = s.BreakSeconds + (s.ActiveKind == "break" ? Learning.Elapsed(s, DateTime.UtcNow) : 0), s.Notes, s.Difficulties, s.Exercise, s.Revision, serverTime = DateTime.UtcNow };
    static void AddTask(HubDb db, LearningSession s, string name) { var task = new TaskItem { UserId = s.UserId, Title = ("Estudiar · " + name)[..Math.Min(200, ("Estudiar · " + name).Length)], Category = "Roadmap", StartDate = s.Date, DueDate = s.Date, Notes = $"Sesión de aprendizaje {s.Id}. {s.PlannedMinutes} min de enfoque + {s.PlannedBreakMinutes} min de descanso. Gestiona el temporizador desde Roadmap." }; s.TaskId = task.Id; db.Tasks.Add(task); }
    static async Task CheckCapacity(HubDb db, Guid owner, LearningConfiguration c, DateOnly date, int focus, int rest, Guid? exclude = null)
    {
        var monday = date.AddDays(-(((int)date.DayOfWeek + 6) % 7)); var end = monday.AddDays(6); var rows = await db.LearningSessions.Where(s => s.UserId == owner && s.Date >= monday && s.Date <= end && s.Id != exclude && s.Status != "skipped").ToListAsync(); var cap = Learning.Capacity(c);
        Learning.Require(rows.Where(s => s.Date == date).Sum(s => Math.Max(s.PlannedMinutes, (int)Math.Ceiling(s.FocusSeconds / 60.0))) + focus <= cap.Focus && rows.Sum(s => Math.Max(s.PlannedMinutes, (int)Math.Ceiling(s.FocusSeconds / 60.0))) + focus <= cap.Focus * c.StudyDays.Length, "La sesión excede la capacidad diaria o semanal.");
        if (c.CapacityMode == "elapsed") Learning.Require(rows.Where(s => s.Date == date).Sum(s => s.PlannedMinutes + s.PlannedBreakMinutes) + focus + rest <= (int)(c.HoursPerDay * 60), "El enfoque y los descansos exceden el tiempo diario.");
    }
    static async Task<IResult> Statistics(HttpContext c, HubDb db)
    {
        var owner = Access.Owner(c); var (_, content, config) = await Learning.Context(db, owner); var progress = await db.LearningProgress.AsNoTracking().Where(p => p.UserId == owner).ToListAsync(); var today = await Today(db, owner); var start = today.AddDays(-35); var sessions = await db.LearningSessions.AsNoTracking().Where(s => s.UserId == owner && s.Date >= start && s.Date <= today).ToListAsync(); var monday = today.AddDays(-(((int)today.DayOfWeek + 6) % 7)); var topics = Learning.ActiveTopics(content).ToList(); var map = progress.ToDictionary(p => p.TopicId);
        int Minutes(LearningSession s) => (s.FocusSeconds + (s.ActiveKind == "focus" ? Learning.Elapsed(s, DateTime.UtcNow) : 0)) / 60;
        var days = sessions.Where(s => Minutes(s) > 0).Select(s => s.Date).ToHashSet(); var cursor = days.Contains(today) ? today : today.AddDays(-1); int streak = 0; while (days.Contains(cursor)) { streak++; cursor = cursor.AddDays(-1); }
        return Results.Ok(new { completion = Learning.Completion(topics, progress), completedObjectives = topics.Sum(t => map.TryGetValue(t.Id, out var p) ? t.Objectives.Count(o => Learning.Decode<string[]>(p.Objectives).Contains(o.Id)) : 0), totalObjectives = topics.Sum(t => t.Objectives.Count), weeklyGoal = Learning.Capacity(config).Focus * config.StudyDays.Length, weeklyMinutes = sessions.Where(s => s.Date >= monday).Sum(Minutes), monthlyMinutes = sessions.Where(s => s.Date.Year == today.Year && s.Date.Month == today.Month).Sum(Minutes), streak, overdue = progress.Count(p => p.NextReview <= today), knowledge = Enumerable.Range(-1, 7).Select(n => new { level = n, count = topics.Count(t => (map.TryGetValue(t.Id, out var p) ? p.Knowledge ?? -1 : -1) == n) }), areas = content.Areas.Select(a => new { a.Id, a.Name, completion = Learning.Completion(Learning.ActiveTopics(new() { Areas = [a] }), progress) }), technologies = content.Areas.SelectMany(a => a.Technologies).Select(t => new { t.Id, t.Name, completion = Learning.Completion(t.Modules.Where(m => !m.Archived).SelectMany(m => m.Topics), progress) }), phases = Enumerable.Range(1, 6).Select(p => new { phase = p, completion = Learning.Completion(topics.Where(t => t.Phase == p), progress) }), days = Enumerable.Range(0, Math.Min(36, today.DayNumber - start.DayNumber + 1)).Select(i => start.AddDays(i)).Select(d => new { date = d, actual = sessions.Where(s => s.Date == d).Sum(Minutes), planned = sessions.Where(s => s.Date == d && s.Status != "skipped").Sum(s => s.PlannedMinutes), completedObjectives = progress.Where(p => p.CompletedAt != null && DateOnly.FromDateTime(p.CompletedAt.Value) <= d).Sum(p => topics.FirstOrDefault(t => t.Id == p.TopicId)?.Objectives.Count ?? 0) }), recommended = topics.Where(t => Learning.Available(t, map) && (!map.TryGetValue(t.Id, out var p) || p.Status is not ("completed" or "skipped" or "blocked"))).OrderBy(t => t.Priority).ThenBy(t => t.Phase).ThenBy(t => t.Order).Take(5).Select(t => t.Id), recent = progress.OrderByDescending(p => p.AssessedAt).Take(8).Select(ProgressView) });
    }
    static async Task<IResult> Export(HttpContext c, HubDb db, string? mode)
    {
        mode ??= "complete"; Learning.Require(new[] { "content", "progress", "complete" }.Contains(mode), "Modo desconocido."); var owner = Access.Owner(c); var (w, content, config) = await Learning.Context(db, owner);
        var backup = mode == "content" ? null : new LearningBackup { Topics = await db.LearningProgress.AsNoTracking().Where(x => x.UserId == owner).ToListAsync(), Sessions = await db.LearningSessions.AsNoTracking().Where(x => x.UserId == owner).ToListAsync(), Records = await db.LearningRecords.AsNoTracking().Where(x => x.UserId == owner && x.Kind != "import").ToListAsync() };
        if (backup is not null) { foreach (var p in backup.Topics) p.UserId = Guid.Empty; foreach (var s in backup.Sessions) { s.UserId = Guid.Empty; Learning.Accrue(s, DateTime.UtcNow); s.TaskId = null; if (s.Status == "in_progress") s.Status = "paused"; } foreach (var r in backup.Records) r.UserId = Guid.Empty; }
        // Full export intentionally includes question criteria for offline personal backups.
        var data = new LearningImport(mode, w.Revision, mode == "progress" ? null : content, backup, config); return Results.File(Encoding.UTF8.GetBytes(Learning.Encode(data)), "application/json", $"roadmap-{mode}.json");
    }
    static async Task<IResult> Import(HttpContext c, HubDb db, bool confirm)
    {
        Learning.Require(c.Request.ContentLength is null or <= MaxBytes, "El archivo supera 4 MB."); using var memory = new MemoryStream(); var buffer = new byte[8192]; int n; while ((n = await c.Request.Body.ReadAsync(buffer)) > 0) { Learning.Require(memory.Length + n <= MaxBytes, "El archivo supera 4 MB."); await memory.WriteAsync(buffer.AsMemory(0, n)); }
        var raw = Encoding.UTF8.GetString(memory.ToArray()); var input = Learning.Decode<LearningImport>(raw); Learning.Require(input.SchemaVersion == "1.0.0" && new[] { "content", "progress", "complete" }.Contains(input.Mode), "Versión o modo inválido."); var owner = Access.Owner(c); var (w, current, config) = await Learning.Context(db, owner); if (input.Revision != w.Revision) return Results.Conflict(new { detail = "El roadmap cambió. Exporta o vuelve a previsualizar con la revisión actual." });
        var content = input.Content ?? current; if (input.Content is not null) Learning.Validate(content); if (input.Configuration is not null) Learning.Validate(input.Configuration);
        Learning.Require(input.Mode != "content" || (input.Content is not null && input.Progress is null), "El modo contenido requiere contenido sin progreso."); Learning.Require(input.Mode != "progress" || (input.Progress is not null && input.Content is null), "El modo progreso requiere progreso sin contenido."); Learning.Require(input.Mode != "complete" || (input.Content is not null && input.Progress is not null), "La copia completa requiere contenido y progreso.");
        // Missing topics are archived, not deleted; sessions and evidence keep stable references.
        var removed = current.Topics().Where(t => content.Topics().All(n => n.Id != t.Id)).ToList(); if (removed.Count > 0) { foreach (var t in removed) t.Archived = true; content.Areas.Add(new() { Id = "archive-" + Guid.NewGuid().ToString("N"), Name = "Contenido retirado (conservado)", Archived = true, Technologies = [new() { Id = "archive-tech-" + Guid.NewGuid().ToString("N"), Name = "Histórico", Modules = [new() { Id = "archive-module-" + Guid.NewGuid().ToString("N"), Name = "Temas conservados", Archived = true, Topics = removed }] }] }); Learning.Validate(content); }
        var topics = content.Topics().ToDictionary(t => t.Id); var backup = input.Progress;
        if (backup is not null) { Learning.Require(backup.Topics is { Count: <= 2000 } && backup.Sessions is { Count: <= 10000 } && backup.Records is { Count: <= 10000 } && backup.Topics.Where(p => p is not null).Select(p => p.TopicId).Distinct().Count() == backup.Topics.Count && backup.Sessions.Where(s => s is not null).Select(s => s.Id).Distinct().Count() == backup.Sessions.Count && backup.Records.Where(r => r is not null).Select(r => r.Kind + ":" + r.Key).Distinct().Count() == backup.Records.Count, "Backup demasiado grande o duplicado."); foreach (var p in backup.Topics) { Learning.Require(p is not null, "Progreso nulo."); Learning.Require(topics.ContainsKey(p.TopicId), "Tema del progreso desconocido."); Learning.Validate(new(p.Revision, p.Status, p.Knowledge, p.Experience, Learning.Decode<string[]>(p.Objectives), Learning.Decode<string[]>(p.Resources), p.Notes, Learning.Decode<LearningEvidence[]>(p.Evidence), p.InterviewReady), topics[p.TopicId]); Learning.Require(p.ReviewStep is >= 0 and <= 11, "Repaso inválido."); } foreach (var s in backup.Sessions) Learning.Require(topics.ContainsKey(s.TopicId) && s.FocusSeconds is >= 0 and <= 10000000 && s.BreakSeconds is >= 0 and <= 10000000 && s.PlannedMinutes is >= 1 and <= 720 && s.PlannedBreakMinutes is >= 0 and <= 120 && s.Date.Year is >= 2000 and <= 2200 && Learning.Categories.Contains(s.Category) && new[] { "planned", "paused", "in_progress", "completed", "skipped" }.Contains(s.Status) && Learning.Text(s.Notes, 10000) && Learning.Text(s.Difficulties, 4000) && Learning.Text(s.Exercise, 3000), "Sesión inválida."); foreach (var r in backup.Records) { Learning.Require(Kinds.Contains(r.Kind) && r.Kind != "import" && Learning.Id(r.Key), "Registro inválido."); var a = Learning.Decode<LearningArtifact>(r.Data); Learning.Validate(a, content, r.Kind); if (a.JobId.HasValue) Learning.Require(await db.JobApplications.AnyAsync(j => j.UserId == owner && j.Id == a.JobId), "El backup referencia una postulación que no pertenece a esta cuenta."); } }
        if (!confirm) return Results.Ok(new { revision = w.Revision, topics = topics.Count, archived = removed.Count, progress = backup?.Topics.Count ?? 0, warning = "Se combinará por identificador. El progreso existente no se borra; las sesiones importadas quedan pausadas. El contenido retirado se archiva.", document = input }); Learning.Require(input.Confirm, "Confirma la importación.");
        w.Content = Learning.Encode(content); if (input.Configuration is not null) w.Configuration = Learning.Encode(input.Configuration);
        if (backup is not null) { foreach (var p in backup.Topics) { var existing = await db.LearningProgress.SingleOrDefaultAsync(x => x.UserId == owner && x.TopicId == p.TopicId); p.UserId = owner; p.Revision = (existing?.Revision ?? 0) + 1; if (existing is null) db.LearningProgress.Add(p); else db.Entry(existing).CurrentValues.SetValues(p); } foreach (var s in backup.Sessions) { var original = s.Id; var mapped = new Guid(System.Security.Cryptography.SHA256.HashData(Encoding.UTF8.GetBytes(owner + ":" + original))[..16]); var existing = await db.LearningSessions.SingleOrDefaultAsync(x => x.UserId == owner && (x.Id == original || x.Id == mapped)); if (existing is not null) continue; s.Id = mapped; s.UserId = owner; s.TaskId = null; s.Slot = "import-" + s.Id; s.ActiveKind = null; s.ActiveSince = null; if (s.Status == "in_progress") s.Status = "paused"; if (s.Status != "skipped") AddTask(db, s, topics[s.TopicId].Name); db.LearningSessions.Add(s); } foreach (var r in backup.Records) { var existing = await db.LearningRecords.SingleOrDefaultAsync(x => x.UserId == owner && x.Kind == r.Kind && x.Key == r.Key); if (existing is not null) continue; r.UserId = owner; r.Revision = 1; db.LearningRecords.Add(r); } }
        var encoded = Learning.Encode(content); var versionKey = "import-" + Jobs.Hash(encoded).ToLowerInvariant(); if (!await db.LearningCatalogVersions.AnyAsync(v => v.Id == versionKey)) db.LearningCatalogVersions.Add(new() { Id = versionKey, Hash = Jobs.Hash(encoded), Document = encoded });
        db.LearningRecords.Add(new() { UserId = owner, Kind = "import", Key = Guid.NewGuid().ToString(), Data = Learning.Encode(new LearningArtifact { Name = content.ContentVersion, Notes = $"{topics.Count} temas; {removed.Count} archivados; modo {input.Mode}." }) }); w.Revision++; await db.SaveChangesAsync(); return Results.Ok(new { revision = w.Revision });
    }
}
