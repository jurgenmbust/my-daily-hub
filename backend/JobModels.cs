using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
namespace Hub;

public class JobApplication
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UserId { get; set; }
    public string ExternalId { get; set; } = "";
    public string Title { get; set; } = "";
    public string Company { get; set; } = "";
    public string Url { get; set; } = "";
    public string Location { get; set; } = "";
    public string Description { get; set; } = "";
    public string Status { get; set; } = "saved";
    public string CvChanges { get; set; } = "[]";
    public string Notes { get; set; } = "";
    public string SourceConversation { get; set; } = "";
    public DateOnly? FollowUpOn { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
    public int Revision { get; set; }
    public string IntakeHash { get; set; } = "";
    public bool Archived { get; set; }
}
public class JobSubmission
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ApplicationId { get; set; }
    public Guid UserId { get; set; }
    public DateOnly SubmittedOn { get; set; }
    public string ResumeLabel { get; set; } = "";
    public string ResumeText { get; set; } = "";
    public string CoverLetter { get; set; } = "";
    public string Notes { get; set; } = "";
    public string Channel { get; set; } = "";
    public string Snapshot { get; set; } = "{}";
    public string FileName { get; set; } = "";
    public string FileType { get; set; } = "";
    public byte[]? FileData { get; set; }
    public string FileHash { get; set; } = "";
    public DateTime RecordedAt { get; set; } = DateTime.UtcNow;
}
public class JobIntakeKey
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UserId { get; set; }
    public string Name { get; set; } = "";
    public string Hash { get; set; } = "";
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime ExpiresAt { get; set; } = DateTime.UtcNow.AddDays(90);
    public bool Revoked { get; set; }
}
public record CvChange(string Section, string Before, string After, string Reason, bool Applied);
public record JobInput(string ExternalId, string Title, string Company, string Url, string Location, string Description,
    string Status, List<CvChange> CvChanges, string Notes, string SourceConversation, DateOnly? FollowUpOn, int Revision = 0);
public record JobImport(int SchemaVersion, JobInput Application);
public record SubmissionInput(int Revision, DateOnly SubmittedOn, string ResumeLabel, string ResumeText,
    string CoverLetter, string Channel, string Notes, string? FileName = null, string? FileBase64 = null);
public record IntakeKeyInput(string Name);
public static class Jobs
{
    public static readonly string[] Statuses = ["saved", "preparing", "applied", "interview", "offer", "rejected", "withdrawn"];
    public static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { MaxDepth = 12 };
    public const int MaxImportBytes = 96 * 1024;
    public const int MaxFileBytes = 2 * 1024 * 1024;
    public static string Hash(string value) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(value)));
    static bool Text(string? value, int max) => value is not null && value.Length <= max && !value.Contains('\0');
    public static bool SafeUrl(string value) => value == "" || (Uri.TryCreate(value, UriKind.Absolute, out var u) && u.Scheme is "https" or "http" && string.IsNullOrEmpty(u.UserInfo));
    public static string? Validate(JobInput i)
    {
        if (!Text(i.ExternalId, 120) || string.IsNullOrWhiteSpace(i.ExternalId) || i.ExternalId.Any(char.IsControl)) return "jobs.invalidExternalId";
        if (!Text(i.Title, 200) || string.IsNullOrWhiteSpace(i.Title) || !Text(i.Company, 200) || string.IsNullOrWhiteSpace(i.Company)) return "jobs.requiredTitleCompany";
        if (!Text(i.Url, 2000) || !SafeUrl(i.Url) || !Text(i.Location, 200) || !Text(i.SourceConversation, 2000) || !SafeUrl(i.SourceConversation)) return "jobs.invalidLink";
        if (!Text(i.Description, 40000) || !Text(i.Notes, 10000) || !Statuses.Contains(i.Status) || i.Revision < 0) return "jobs.invalidDetails";
        if (i.CvChanges is null || i.CvChanges.Count > 60 || i.CvChanges.Any(x => x is null || !Text(x.Section, 200) || !Text(x.Before, 3000) || !Text(x.After, 3000) || !Text(x.Reason, 2000))) return "jobs.invalidChanges";
        if (Encoding.UTF8.GetByteCount(JsonSerializer.Serialize(i, Json)) > MaxImportBytes) return "jobs.tooLarge";
        return null;
    }
    public static JobInput Input(JobApplication a) => new(a.ExternalId, a.Title, a.Company, a.Url, a.Location, a.Description, a.Status,
        JsonSerializer.Deserialize<List<CvChange>>(a.CvChanges, Json)!, a.Notes, a.SourceConversation, a.FollowUpOn, a.Revision);
    public static void Apply(JobApplication a, JobInput i)
    {
        a.ExternalId = i.ExternalId.Trim(); a.Title = i.Title.Trim(); a.Company = i.Company.Trim(); a.Url = i.Url;
        a.Location = i.Location; a.Description = i.Description; a.Status = i.Status;
        a.CvChanges = JsonSerializer.Serialize(i.CvChanges, Json); a.Notes = i.Notes;
        a.SourceConversation = i.SourceConversation; a.FollowUpOn = i.FollowUpOn; a.UpdatedAt = DateTime.UtcNow;
    }
    public static object View(JobApplication a) => new { a.Id, a.UserId, a.ExternalId, a.Title, a.Company, a.Url, a.Location, a.Description, a.Status,
        cvChanges = JsonSerializer.Deserialize<List<CvChange>>(a.CvChanges, Json), a.Notes, a.SourceConversation, a.FollowUpOn, a.CreatedAt, a.UpdatedAt, a.Revision, a.Archived };
    public static object SubmissionView(JobSubmission s) => new { s.Id, s.ApplicationId, s.SubmittedOn, s.ResumeLabel, s.ResumeText, s.CoverLetter,
        s.Notes, s.Channel, snapshot = JsonSerializer.Deserialize<JsonElement>(s.Snapshot), s.FileName, s.FileType, s.FileHash, s.RecordedAt, hasFile = s.FileData is not null };
    public static void Configure(ModelBuilder b)
    {
        var a = b.Entity<JobApplication>(); a.HasAlternateKey(x => new { x.Id, x.UserId });
        a.HasIndex(x => new { x.UserId, x.ExternalId }).IsUnique(); a.Property(x => x.ExternalId).HasMaxLength(120);
        a.HasIndex(x => new { x.UserId, x.Status }); a.Property(x => x.Revision).IsConcurrencyToken();
        a.HasOne<HubUser>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Restrict);
        b.Entity<JobSubmission>().HasOne<JobApplication>().WithMany().HasForeignKey(x => new { x.ApplicationId, x.UserId }).HasPrincipalKey(x => new { x.Id, x.UserId }).OnDelete(DeleteBehavior.Restrict);
        b.Entity<JobSubmission>().HasIndex(x => new { x.UserId, x.ApplicationId });
        b.Entity<JobIntakeKey>().HasIndex(x => x.Hash).IsUnique();
        b.Entity<JobIntakeKey>().Property(x => x.Hash).HasMaxLength(64);
        b.Entity<JobIntakeKey>().HasOne<HubUser>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
    }
}
