using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
namespace Hub;

public static partial class Learning
{
    public static void Require([System.Diagnostics.CodeAnalysis.DoesNotReturnIf(false)] bool condition, string message) { if (!condition) throw new ArgumentException(message); }
    public static bool Id(string? id) => id is not null && Regex.IsMatch(id, "^[a-z0-9][a-z0-9._-]{0,159}$");
    public static bool Text(string? s, int max) => s is not null && s.Length <= max && !s.Contains('\0');
    public static void Validate(LearningConfiguration c)
    {
        Require(c.HoursPerDay is > 0 and <= 12 && c.StudyDays is { Length: > 0 and <= 7 } && c.StudyDays.Distinct().Count() == c.StudyDays.Length && c.StudyDays.All(d => d is >= 0 and <= 6), "Configura entre 1 y 7 días y hasta 12 horas diarias.");
        Require(c.FocusMinutes is >= 5 and <= 120 && c.BreakMinutes is >= 0 and <= 60 && c.CapacityMode is "elapsed" or "focused", "Duración de bloques inválida.");
        Require(c.Allocation is not null && c.Allocation.Count == 5 && Categories.All(c.Allocation.ContainsKey) && c.Allocation.Values.All(v => v is >= 0 and <= 100) && c.Allocation.Values.Sum() == 100, "La distribución debe sumar 100%.");
        Require(c.ReviewIntervals is { Length: > 0 and <= 12 } && c.ReviewIntervals.All(d => d is > 0 and <= 730) && c.ReviewIntervals.SequenceEqual(c.ReviewIntervals.Distinct().Order()), "Los intervalos de repaso deben ser crecientes.");
        Require(c.Budget is "free" or "mixed" or "paid" && c.Language is "es" or "en" && Text(c.TechnicalLanguage, 20) && Text(c.Duration, 100) && Text(c.Pace, 100) && c.Roles is { Length: <= 10 } && c.Roles.All(x => Text(x, 100)), "Preferencias inválidas.");
    }
    public static void Validate(LearningDefinition c)
    {
        Require(c.SchemaVersion == "1.0.0" && Id(c.RoadmapId) && Text(c.Name, 200) && !string.IsNullOrWhiteSpace(c.Name) && Text(c.ContentVersion, 80), "Versión o nombre del roadmap inválidos.");
        Require(c.Areas is { Count: > 0 and <= 50 } && c.Areas.All(a => a is not null && Id(a.Id) && Text(a.Name, 200) && a.Technologies is { Count: > 0 and <= 100 } && a.Technologies.All(t => t is not null && Id(t.Id) && Text(t.Name, 200) && t.Modules is { Count: > 0 and <= 100 } && t.Modules.All(m => m is not null && Id(m.Id) && Text(m.Name, 200) && m.Topics is { Count: > 0 and <= 500 } && m.Topics.All(x => x is not null)))), "Jerarquía incompleta o demasiado grande.");
        var topics = c.Topics(); Require(topics.Count <= 2000, "Máximo 2000 temas.");
        var ids = c.Areas.Select(a => a.Id).Concat(c.Areas.SelectMany(a => a.Technologies).Select(t => t.Id)).Concat(c.Areas.SelectMany(a => a.Technologies).SelectMany(t => t.Modules).Select(m => m.Id)).Concat(topics.Select(t => t.Id)).ToList();
        Require(ids.Distinct().Count() == ids.Count, "Los identificadores de la jerarquía deben ser únicos.");
        var objectiveIds = new HashSet<string>();
        foreach (var t in topics)
        {
            Require(Id(t.Id) && Text(t.Name, 200) && !string.IsNullOrWhiteSpace(t.Name) && Text(t.Description, 4000) && !string.IsNullOrWhiteSpace(t.Description) && t.Priority is >= 0 and <= 3 && t.Difficulty is >= 1 and <= 5 && t.Phase is >= 1 and <= 6 && t.EstimatedMinutes is >= 5 and <= 10000 && Categories.Contains(t.Category), "Tema inválido: " + t.Id);
            Require(t.Prerequisites is { Count: <= 30 } && t.Prerequisites.Distinct().Count() == t.Prerequisites.Count && t.Objectives is { Count: > 0 and <= 30 } && t.Objectives.All(o => o is not null && Id(o.Id) && objectiveIds.Add(o.Id) && Text(o.Description, 1000) && !string.IsNullOrWhiteSpace(o.Description)), "Objetivos o requisitos inválidos: " + t.Id);
            Require(t.Exercises is { Count: > 0 and <= 20 } && t.Exercises.All(x => Text(x, 3000)) && t.AssessmentCriteria is { Count: > 0 and <= 20 } && t.AssessmentCriteria.All(x => Text(x, 2000)) && t.Tags is { Count: <= 30 } && t.Tags.All(x => Text(x, 100)) && t.Roles is { Count: <= 10 } && t.Roles.All(x => Text(x, 100)), "Actividades o etiquetas inválidas.");
            Require(t.Resources is { Count: <= 20 } && t.Resources.All(r => r is not null && Id(r.Id) && Text(r.Title, 200) && Text(r.Url, 2000) && Jobs.SafeUrl(r.Url) && Text(r.Provider, 200) && Text(r.Description, 2000) && Text(r.Type, 50) && Text(r.Language, 20) && r.EstimatedMinutes is >= 0 and <= 10000 && r.Verification is "verified" or "entry_point" or "pending") && t.Resources.Select(r => r.Id).Distinct().Count() == t.Resources.Count, "Recurso inválido.");
        }
        var map = topics.ToDictionary(t => t.Id); var visited = new HashSet<string>(); var visiting = new HashSet<string>();
        void Visit(string id) { Require(map.ContainsKey(id), "Requisito inexistente: " + id); if (visited.Contains(id)) return; Require(visiting.Add(id), "Hay un ciclo de requisitos."); foreach (var p in map[id].Prerequisites) Visit(p); visiting.Remove(id); visited.Add(id); }
        foreach (var t in topics) Visit(t.Id);
        bool Links(string[]? links) => links is { Length: <= 200 } && links.All(map.ContainsKey);
        Require(c.Projects is { Count: <= 100 } && c.Projects.All(p => p is not null && Id(p.Id) && Text(p.Name, 200) && Text(p.Description, 4000) && Links(p.TopicIds) && p.Technologies is { Length: <= 30 } && p.Technologies.All(x => Text(x, 100)) && p.EstimatedMinutes is >= 5 and <= 50000 && p.Milestones is { Length: > 0 and <= 50 } && p.Milestones.All(m => m is not null && Id(m.Id) && Text(m.Description, 2000)) && p.Milestones.Select(m => m.Id).Distinct().Count() == p.Milestones.Length) && c.Projects.Select(p => p.Id).Distinct().Count() == c.Projects.Count, "Proyecto inválido.");
        Require(c.Certifications is { Count: <= 100 } && c.Certifications.All(x => x is not null && Id(x.Id) && Text(x.Name, 200) && Text(x.Provider, 200) && Jobs.SafeUrl(x.OfficialUrl) && Text(x.OfficialUrl, 2000) && Links(x.TopicIds) && x.Price is null or >= 0 && x.Domains is { Length: <= 30 } && x.Domains.All(d => Text(d, 300))) && c.Certifications.Select(x => x.Id).Distinct().Count() == c.Certifications.Count, "Certificación inválida.");
        Require(c.Questions is { Count: <= 1000 } && c.Questions.All(x => x is not null && Id(x.Id) && Text(x.Question, 4000) && Text(x.Criteria, 6000) && Text(x.Category, 100) && x.Difficulty is >= 1 and <= 5 && Links(x.TopicIds)) && c.Questions.Select(x => x.Id).Distinct().Count() == c.Questions.Count, "Pregunta inválida.");
    }
    public static void Validate(ProgressInput p, LearningTopic t)
    {
        Require(Statuses.Contains(p.Status) && p.Knowledge is null or >= 0 and <= 5 && Experiences.Contains(p.Experience) && Text(p.Notes, 10000), "Evaluación inválida.");
        Require(p.Objectives is { Length: <= 30 } && p.Objectives.Distinct().Count() == p.Objectives.Length && p.Objectives.All(id => t.Objectives.Any(o => o.Id == id)) && p.Resources is { Length: <= 20 } && p.Resources.All(id => t.Resources.Any(r => r.Id == id)), "Objetivos o recursos desconocidos.");
        Evidence(p.Evidence); Require(!p.InterviewReady || (p.Knowledge >= 3 && p.Evidence.Length > 0 && p.Experience != "none"), "Preparación de entrevista requiere nivel 3, experiencia y evidencia confirmada.");
        Require(p.Status != "completed" || p.Objectives.Length == t.Objectives.Count, "Completa los objetivos antes de cerrar el tema.");
    }
    public static void Evidence(LearningEvidence[]? evidence) => Require(evidence is { Length: <= 30 } && evidence.All(e => e is not null && Text(e.Title, 200) && !string.IsNullOrWhiteSpace(e.Title) && Text(e.Url, 2000) && Jobs.SafeUrl(e.Url) && Text(e.Notes, 3000) && Text(e.Kind, 100)), "Evidencia inválida.");
    public static void Validate(LearningArtifact a, LearningDefinition c, string kind)
    {
        Require(Text(a.Name, 200) && Text(a.Notes, 10000) && Text(a.Lessons, 10000) && Text(a.Architecture, 10000) && Text(a.Answer, 15000) && a.Confidence is >= 0 and <= 5 && a.DurationSeconds is >= 0 and <= 86400 && a.Score is null or >= 0 and <= 100 && a.RequiredLevel is >= 0 and <= 5 && a.Requirement is "required" or "preferred", "Registro inválido.");
        Require(new[] { a.RepositoryUrl, a.DeploymentUrl, a.CredentialUrl }.All(u => Text(u, 2000) && Jobs.SafeUrl(u)) && a.Completed is { Length: <= 100 } && a.Completed.All(x => Id(x)) && a.TopicIds is { Length: <= 200 } && a.TopicIds.All(id => c.Topics().Any(t => t.Id == id)) && Text(a.Status, 50) && Text(a.Rating, 20), "Enlaces o referencias inválidos."); Evidence(a.Evidence);
        if (kind == "attempt") Require(!string.IsNullOrWhiteSpace(a.Answer), "Escribe tu respuesta antes de consultar los criterios.");
    }
    public static IEnumerable<LearningTopic> ActiveTopics(LearningDefinition c) => c.Areas.Where(a => !a.Archived).SelectMany(a => a.Technologies.Where(t => !t.Archived)).SelectMany(t => t.Modules.Where(m => !m.Archived)).SelectMany(m => m.Topics.Where(t => !t.Archived));
    public static double Completion(IEnumerable<LearningTopic> topics, IEnumerable<LearningProgress> progress)
    {
        var map = progress.ToDictionary(p => p.TopicId); var ts = topics.DistinctBy(t => t.Id).Where(t => !t.Archived && (!map.TryGetValue(t.Id, out var p) || p.Status != "skipped")).ToList();
        int total = ts.Sum(t => t.Objectives.Count); return total == 0 ? 0 : Math.Round(100.0 * ts.Sum(t => map.TryGetValue(t.Id, out var p) ? t.Objectives.Count(o => Decode<string[]>(p.Objectives).Contains(o.Id)) : 0) / total, 1);
    }
    public static bool Available(LearningTopic t, Dictionary<string, LearningProgress> p) => t.Prerequisites.All(id => p.TryGetValue(id, out var x) && x.Status == "completed");
    public static (int Focus, int Break) Capacity(LearningConfiguration c)
    {
        int minutes = (int)(c.HoursPerDay * 60); if (c.CapacityMode == "focused") return (minutes, (int)Math.Ceiling((double)minutes / c.FocusMinutes) * c.BreakMinutes);
        int blocks = minutes / (c.FocusMinutes + c.BreakMinutes), remaining = minutes % (c.FocusMinutes + c.BreakMinutes); return (blocks * c.FocusMinutes + Math.Min(remaining, c.FocusMinutes), blocks * c.BreakMinutes + Math.Max(0, remaining - c.FocusMinutes));
    }
    public static int Elapsed(LearningSession s, DateTime now) => s.ActiveSince is null ? 0 : (int)Math.Max(0, (now - s.ActiveSince.Value).TotalSeconds);
    public static void Accrue(LearningSession s, DateTime now) { var delta = Elapsed(s, now); if (s.ActiveKind == "focus") s.FocusSeconds += delta; else if (s.ActiveKind == "break") s.BreakSeconds += delta; s.ActiveSince = null; s.ActiveKind = null; }
    public static DateOnly NextReview(LearningProgress p, LearningConfiguration config, string rating, DateOnly today)
    {
        Require(new[] { "forgot", "difficult", "good", "easy" }.Contains(rating), "Valoración desconocida.");
        p.ReviewStep = rating switch { "forgot" => 0, "difficult" => Math.Max(0, p.ReviewStep - 1), "easy" => Math.Min(config.ReviewIntervals.Length - 1, p.ReviewStep + 2), _ => Math.Min(config.ReviewIntervals.Length - 1, p.ReviewStep + 1) };
        return today.AddDays(config.ReviewIntervals[p.ReviewStep]);
    }
    public static string CvClass(LearningProgress p) => p.Knowledge is null or < 1 || Decode<LearningEvidence[]>(p.Evidence).Length == 0 ? "not_ready" : p.InterviewReady ? "interview_ready" : p.Experience switch { "professional" => "professional", "personal_project" => "personal_project", "theoretical" or "guided_exercise" => "theoretical", _ => "not_ready" };
    public static async Task<(LearningWorkspace Workspace, LearningDefinition Content, LearningConfiguration Config)> Context(HubDb db, Guid owner)
    {
        var w = await db.LearningWorkspaces.SingleOrDefaultAsync(x => x.UserId == owner);
        if (w is null)
        {
            w = new() { UserId = owner, Configuration = Encode(new LearningConfiguration()) }; db.LearningWorkspaces.Add(w);
            try { await db.SaveChangesAsync(); } catch (DbUpdateException) { db.Entry(w).State = EntityState.Detached; w = await db.LearningWorkspaces.SingleOrDefaultAsync(x => x.UserId == owner); if (w is null) throw; }
        }
        return (w, w.Content == "" ? Seed() : Decode<LearningDefinition>(w.Content), Decode<LearningConfiguration>(w.Configuration));
    }
}
