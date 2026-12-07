using System.Text.Json;
using Microsoft.EntityFrameworkCore;
namespace Hub;

// Definitions contain no user data. Personal copies are changed only through explicit imports.
public class LearningCatalogVersion
{
    public string Id { get; set; } = "";
    public string Hash { get; set; } = "";
    public string Document { get; set; } = "{}";
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
public class LearningWorkspace
{
    public Guid UserId { get; set; }
    public string Content { get; set; } = "";
    public string Configuration { get; set; } = "{}";
    public int Revision { get; set; }
}
public class LearningProgress
{
    public Guid UserId { get; set; }
    public string TopicId { get; set; } = "";
    public string Status { get; set; } = "not_started";
    public int? Knowledge { get; set; }
    public string Experience { get; set; } = "none";
    public string Objectives { get; set; } = "[]";
    public string Resources { get; set; } = "[]";
    public string Notes { get; set; } = "";
    public string Evidence { get; set; } = "[]";
    public bool InterviewReady { get; set; }
    public DateTime? AssessedAt { get; set; }
    public DateTime? CompletedAt { get; set; }
    public DateOnly? LastStudied { get; set; }
    public DateOnly? NextReview { get; set; }
    public int ReviewStep { get; set; }
    public int Revision { get; set; }
}
public class LearningSession
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UserId { get; set; }
    public string TopicId { get; set; } = "";
    public DateOnly Date { get; set; }
    public string Slot { get; set; } = "";
    public string Category { get; set; } = "technology";
    public int PlannedMinutes { get; set; }
    public int PlannedBreakMinutes { get; set; }
    public string Status { get; set; } = "planned";
    public string? ActiveKind { get; set; }
    public DateTime? ActiveSince { get; set; }
    public DateTime? StartedAt { get; set; }
    public DateTime? EndedAt { get; set; }
    public int FocusSeconds { get; set; }
    public int BreakSeconds { get; set; }
    public string Notes { get; set; } = "";
    public string Difficulties { get; set; } = "";
    public string Exercise { get; set; } = "";
    public Guid? TaskId { get; set; }
    public int Revision { get; set; }
}
// Versioned typed payloads for projects, certification records, attempts, reviews and job-topic links.
public class LearningRecord
{
    public Guid UserId { get; set; }
    public string Kind { get; set; } = "";
    public string Key { get; set; } = "";
    public string Data { get; set; } = "{}";
    public int Revision { get; set; }
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}
public class LearningDefinition
{
    public string SchemaVersion { get; set; } = "1.0.0";
    public string RoadmapId { get; set; } = "professional-software-engineer";
    public string ContentVersion { get; set; } = "1.0.0";
    public string Name { get; set; } = "Desarrollo profesional";
    public List<LearningArea> Areas { get; set; } = [];
    public List<LearningProject> Projects { get; set; } = [];
    public List<LearningCertification> Certifications { get; set; } = [];
    public List<LearningQuestion> Questions { get; set; } = [];
    public List<LearningTopic> Topics() => Areas.SelectMany(a => a.Technologies).SelectMany(t => t.Modules).SelectMany(m => m.Topics).ToList();
}
public class LearningArea { public string Id { get; set; } = ""; public string Name { get; set; } = ""; public List<LearningTechnology> Technologies { get; set; } = []; public bool Archived { get; set; } }
public class LearningTechnology { public string Id { get; set; } = ""; public string Name { get; set; } = ""; public List<LearningModule> Modules { get; set; } = []; public bool Archived { get; set; } }
public class LearningModule { public string Id { get; set; } = ""; public string Name { get; set; } = ""; public List<LearningTopic> Topics { get; set; } = []; public bool Archived { get; set; } }
public class LearningTopic
{
    public string Id { get; set; } = ""; public string Name { get; set; } = ""; public string Description { get; set; } = "";
    public int Priority { get; set; } = 2; public int Difficulty { get; set; } = 2; public int EstimatedMinutes { get; set; } = 120;
    public int Order { get; set; }
    public int Phase { get; set; } = 1; public bool Archived { get; set; }
    public string Category { get; set; } = "technology";
    public List<string> Prerequisites { get; set; } = []; public List<string> Roles { get; set; } = []; public List<string> Tags { get; set; } = [];
    public List<LearningObjective> Objectives { get; set; } = []; public List<LearningResource> Resources { get; set; } = [];
    public List<string> Exercises { get; set; } = []; public List<string> AssessmentCriteria { get; set; } = [];
}
public record LearningObjective(string Id, string Description);
public record LearningResource(string Id, string Title, string Url, string Provider, string Description, string Type, bool Paid, int EstimatedMinutes, string Language, string Verification);
public record LearningProject(string Id, string Name, string Description, string[] Technologies, string[] TopicIds, int EstimatedMinutes, LearningObjective[] Milestones);
public record LearningCertification(string Id, string Name, string Provider, string? ExamCode, string OfficialUrl, decimal? Price, string? Currency, string[] Domains, string[] TopicIds, bool RequiresVerification);
public record LearningQuestion(string Id, string Question, string Category, string[] TopicIds, int Difficulty, string Criteria);
public class LearningConfiguration
{
    public decimal HoursPerDay { get; set; } = 4;
    public int[] StudyDays { get; set; } = [1, 2, 3, 4, 5];
    public string CapacityMode { get; set; } = "elapsed";
    public int FocusMinutes { get; set; } = 50; public int BreakMinutes { get; set; } = 10;
    public Dictionary<string, int> Allocation { get; set; } = new() { ["technology"] = 35, ["project"] = 30, ["certification"] = 15, ["interview"] = 10, ["english"] = 10 };
    public int[] ReviewIntervals { get; set; } = [1, 3, 7, 14, 30, 90];
    public string Budget { get; set; } = "mixed"; public string Language { get; set; } = "es"; public string TechnicalLanguage { get; set; } = "en";
    public string Duration { get; set; } = "flexible"; public string Pace { get; set; } = "adaptive";
    public string[] Roles { get; set; } = ["Backend Developer", "Full Stack Developer", "Senior Software Engineer", "Cloud Software Engineer", "AI Software Engineer"];
}
public record LearningEvidence(string Title, string Url, string Notes, string Kind);
public record ProgressInput(int Revision, string Status, int? Knowledge, string Experience, string[] Objectives, string[] Resources, string Notes, LearningEvidence[] Evidence, bool InterviewReady);
public record LearningPlanInput(DateOnly From, int Days = 1, bool Regenerate = false);
public record SessionInput(int Revision, string Action, DateOnly? Date, int? FocusMinutes, int? BreakMinutes, string Notes = "", string Difficulties = "", string Exercise = "");
public record ManualSessionInput(string TopicId, DateOnly Date, int PlannedMinutes, int PlannedBreakMinutes, string Category = "technology");
public class LearningArtifact
{
    public string Name { get; set; } = ""; public string Status { get; set; } = "not_started"; public string[] Completed { get; set; } = [];
    public string[] TopicIds { get; set; } = []; public LearningEvidence[] Evidence { get; set; } = [];
    public string Notes { get; set; } = ""; public string Lessons { get; set; } = ""; public string Architecture { get; set; } = "";
    public string RepositoryUrl { get; set; } = ""; public string DeploymentUrl { get; set; } = ""; public string CredentialUrl { get; set; } = "";
    public DateOnly? TargetDate { get; set; }
    public DateOnly? ExamDate { get; set; }
    public DateOnly? CompletedOn { get; set; }
    public DateOnly? ExpiresOn { get; set; }
    public decimal? Score { get; set; }
    public string Answer { get; set; } = ""; public int Confidence { get; set; }
    public int DurationSeconds { get; set; }
    public Guid? JobId { get; set; }
    public string Requirement { get; set; } = "required"; public int RequiredLevel { get; set; } = 3;
    public DateOnly? NextReview { get; set; }
    public string Rating { get; set; } = "";
}
public record ArtifactInput(int Revision, LearningArtifact Value);
public record LearningImport(string Mode, int Revision, LearningDefinition? Content, LearningBackup? Progress, LearningConfiguration? Configuration, bool Confirm = false, string SchemaVersion = "1.0.0");
public class LearningBackup
{
    public List<LearningProgress> Topics { get; set; } = []; public List<LearningSession> Sessions { get; set; } = []; public List<LearningRecord> Records { get; set; } = [];
}
public static partial class Learning
{
    public static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { MaxDepth = 32 };
    public static T Decode<T>(string text) => JsonSerializer.Deserialize<T>(text, Json) ?? throw new ArgumentException("Documento vacío.");
    public static string Encode<T>(T value) => JsonSerializer.Serialize(value, Json);
    public static readonly string[] Statuses = ["not_started", "planned", "in_progress", "completed", "needs_review", "blocked", "skipped"];
    public static readonly string[] Experiences = ["none", "theoretical", "guided_exercise", "personal_project", "professional"];
    public static readonly string[] Categories = ["technology", "project", "certification", "interview", "english"];
    static readonly Lazy<string> SeedText = new(() =>
    {
        using var file = File.OpenRead(Path.Combine(AppContext.BaseDirectory, "Content", "professional-roadmap.json.gz"));
        using var zip = new System.IO.Compression.GZipStream(file, System.IO.Compression.CompressionMode.Decompress);
        using var reader = new StreamReader(zip); return reader.ReadToEnd();
    });
    public static LearningDefinition Seed() => Decode<LearningDefinition>(SeedText.Value);
    public static void Configure(ModelBuilder b)
    {
        b.Entity<LearningCatalogVersion>().HasKey(x => x.Id);
        b.Entity<LearningWorkspace>().HasKey(x => x.UserId); b.Entity<LearningWorkspace>().Property(x => x.Revision).IsConcurrencyToken();
        b.Entity<LearningWorkspace>().HasOne<HubUser>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        b.Entity<LearningProgress>().HasKey(x => new { x.UserId, x.TopicId }); b.Entity<LearningProgress>().Property(x => x.TopicId).HasMaxLength(160);
        b.Entity<LearningProgress>().Property(x => x.Revision).IsConcurrencyToken(); b.Entity<LearningProgress>().HasIndex(x => new { x.UserId, x.NextReview });
        b.Entity<LearningProgress>().HasOne<HubUser>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        b.Entity<LearningSession>().HasKey(x => x.Id); b.Entity<LearningSession>().Property(x => x.Revision).IsConcurrencyToken();
        b.Entity<LearningSession>().HasIndex(x => new { x.UserId, x.Date, x.Slot }).IsUnique();
        b.Entity<LearningSession>().HasIndex(x => x.UserId).IsUnique().HasFilter("\"ActiveSince\" IS NOT NULL");
        b.Entity<LearningSession>().HasOne<HubUser>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        b.Entity<LearningRecord>().HasKey(x => new { x.UserId, x.Kind, x.Key }); b.Entity<LearningRecord>().Property(x => x.Revision).IsConcurrencyToken();
        b.Entity<LearningRecord>().Property(x => x.Key).HasMaxLength(160); b.Entity<LearningRecord>().Property(x => x.Kind).HasMaxLength(30);
        b.Entity<LearningRecord>().HasOne<HubUser>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
    }
}
