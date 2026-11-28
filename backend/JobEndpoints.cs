using System.IO.Compression;
using System.Security.Cryptography;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
namespace Hub;

public static class JobEndpoints
{
    public static void MapHubJobs(this WebApplication app)
    {
        var api = app.MapGroup("/api/jobs").RequireAuthorization();
        api.MapGet("", async (HttpContext c, HubDb db, string? q, string? status, bool? archived, int? page) =>
        {
            var owner = Access.Owner(c); var search = db.JobApplications.AsNoTracking().Where(x => x.UserId == owner && x.Archived == (archived ?? false));
            if (q?.Length > 200 || page is < 1 or > 10000 || (status is not null && !Jobs.Statuses.Contains(status))) return Results.BadRequest(new { detail = "jobs.invalidDetails" });
            if (!string.IsNullOrWhiteSpace(q)) { var term = q.Trim().ToLower(); search = search.Where(x => x.Title.ToLower().Contains(term) || x.Company.ToLower().Contains(term)); }
            if (status is not null) search = search.Where(x => x.Status == status);
            var total = await search.CountAsync();
            var items = await search.OrderByDescending(x => x.UpdatedAt).ThenBy(x => x.Id).Skip(((page ?? 1) - 1) * 30).Take(30)
                .Select(x => new { x.Id, x.Title, x.Company, x.Location, x.Status, x.FollowUpOn, x.UpdatedAt, x.Archived,
                    submissions = db.JobSubmissions.Count(s => s.UserId == owner && s.ApplicationId == x.Id) }).ToListAsync();
            var counts = await db.JobApplications.Where(x => x.UserId == owner && !x.Archived).GroupBy(x => x.Status).Select(g => new { status = g.Key, count = g.Count() }).ToListAsync();
            return Results.Ok(new { items, total, page = page ?? 1, pageSize = 30, counts });
        });
        api.MapGet("/{id:guid}", async (Guid id, HttpContext c, HubDb db) =>
        {
            var a = await Owned(db, Access.Owner(c), id); if (a is null) return Results.NotFound();
            // Select metadata and text only; CV bytes are fetched solely by the owned download route.
            var rows = await db.JobSubmissions.AsNoTracking().Where(x => x.UserId == a.UserId && x.ApplicationId == id).OrderByDescending(x => x.RecordedAt)
                .Select(s => new { s.Id, s.ApplicationId, s.SubmittedOn, s.ResumeLabel, s.ResumeText, s.CoverLetter, s.Notes, s.Channel,
                    s.Snapshot, s.FileName, s.FileType, s.FileHash, s.RecordedAt, hasFile = s.FileData != null }).ToListAsync();
            return Results.Ok(new { application = Jobs.View(a), submissions = rows.Select(s => new { s.Id, s.ApplicationId, s.SubmittedOn,
                s.ResumeLabel, s.ResumeText, s.CoverLetter, s.Notes, s.Channel, snapshot = JsonSerializer.Deserialize<JsonElement>(s.Snapshot),
                s.FileName, s.FileType, s.FileHash, s.RecordedAt, s.hasFile }) });
        });
        api.MapPost("", async (HttpContext c, HubDb db) =>
        {
            var (input, error) = await Read<JobInput>(c, Jobs.MaxImportBytes);
            if (error is not null) return Results.BadRequest(new { detail = error });
            return await Create(db, Access.Owner(c), input!, false);
        });
        api.MapPut("/{id:guid}", async (Guid id, HttpContext c, HubDb db) =>
        {
            var a = await Owned(db, Access.Owner(c), id); if (a is null) return Results.NotFound();
            var (input, error) = await Read<JobInput>(c, Jobs.MaxImportBytes);
            if (error is not null) return Results.BadRequest(new { detail = error });
            if (Jobs.Validate(input!) is { } validation) return Results.BadRequest(new { detail = validation });
            if (a.Revision != input!.Revision) return Conflict();
            if (input.ExternalId.Trim() != a.ExternalId) return Results.BadRequest(new { detail = "jobs.immutableId" });
            if (input.Status is not ("saved" or "preparing") && !await db.JobSubmissions.AnyAsync(x => x.ApplicationId == id && x.UserId == a.UserId)) return Results.BadRequest(new { detail = "jobs.recordSubmissionFirst" });
            Jobs.Apply(a, input); a.Revision++;
            try { await db.SaveChangesAsync(); } catch (DbUpdateException) { return Conflict(); }
            return Results.Ok(Jobs.View(a));
        });
        api.MapPost("/{id:guid}/archive", async (Guid id, HttpContext c, HubDb db) =>
        {
            var a = await Owned(db, Access.Owner(c), id); if (a is null) return Results.NotFound();
            var (i, error) = await Read<ArchiveJob>(c, 1024); if (error is not null) return Results.BadRequest(new { detail = error });
            if (a.Revision != i!.Revision) return Conflict();
            a.Archived = i.Archived; a.Revision++; a.UpdatedAt = DateTime.UtcNow;
            try { await db.SaveChangesAsync(); } catch (DbUpdateException) { return Conflict(); }
            return Results.Ok(Jobs.View(a));
        });
        api.MapPost("/import/preview", async (HttpContext c, HubDb db) =>
        {
            var (i, error) = await Read<JobImport>(c, Jobs.MaxImportBytes);
            if (error is not null || i?.SchemaVersion != 1 || i.Application is null) return Results.BadRequest(new { detail = error ?? "jobs.invalidSchema" });
            if (Jobs.Validate(i.Application) is { } validation) return Results.BadRequest(new { detail = validation });
            if (i.Application.Status is not ("saved" or "preparing")) return Results.BadRequest(new { detail = "jobs.recordSubmissionFirst" });
            var existing = await db.JobApplications.AsNoTracking().SingleOrDefaultAsync(x => x.UserId == Access.Owner(c) && x.ExternalId == i.Application.ExternalId.Trim());
            return Results.Ok(new { document = i, duplicate = existing is not null, existingId = existing?.Id });
        });
        api.MapPost("/import", async (HttpContext c, HubDb db) =>
        {
            var (i, error) = await Read<JobImport>(c, Jobs.MaxImportBytes);
            if (error is not null || i?.SchemaVersion != 1 || i.Application is null) return Results.BadRequest(new { detail = error ?? "jobs.invalidSchema" });
            return await Create(db, Access.Owner(c), i.Application, true);
        });
        api.MapPost("/{id:guid}/submissions", Submit);
        api.MapGet("/{id:guid}/submissions/{submissionId:guid}/file", async (Guid id, Guid submissionId, HttpContext c, HubDb db) =>
        {
            var s = await db.JobSubmissions.AsNoTracking().SingleOrDefaultAsync(x => x.Id == submissionId && x.ApplicationId == id && x.UserId == Access.Owner(c));
            return s?.FileData is { } data ? Results.File(data, s.FileType, s.FileName) : Results.NotFound();
        });
        api.MapGet("/keys", async (HttpContext c, HubDb db) => Results.Ok(await db.JobIntakeKeys.AsNoTracking().Where(x => x.UserId == Access.Owner(c))
            .OrderByDescending(x => x.CreatedAt).Select(x => new { x.Id, x.Name, x.CreatedAt, x.ExpiresAt, x.Revoked }).ToListAsync()));
        api.MapPost("/keys", async (HttpContext c, HubDb db) =>
        {
            var (i, error) = await Read<IntakeKeyInput>(c, 1024);
            if (error is not null || string.IsNullOrWhiteSpace(i?.Name) || i.Name.Length > 80) return Results.BadRequest(new { detail = "jobs.invalidKeyName" });
            if (await db.JobIntakeKeys.CountAsync(x => x.UserId == Access.Owner(c) && !x.Revoked && x.ExpiresAt > DateTime.UtcNow) >= 5) return Results.BadRequest(new { detail = "jobs.tooManyKeys" });
            var token = "hub_jobs_" + Convert.ToHexString(RandomNumberGenerator.GetBytes(32)).ToLowerInvariant();
            var key = new JobIntakeKey { UserId = Access.Owner(c), Name = i!.Name.Trim(), Hash = Jobs.Hash(token) };
            db.JobIntakeKeys.Add(key); await db.SaveChangesAsync(); c.Response.Headers.CacheControl = "no-store";
            return Results.Created("/api/jobs/keys", new { key.Id, key.Name, key.ExpiresAt, token });
        });
        api.MapDelete("/keys/{id:guid}", async (Guid id, HttpContext c, HubDb db) =>
        {
            var key = await db.JobIntakeKeys.SingleOrDefaultAsync(x => x.Id == id && x.UserId == Access.Owner(c));
            if (key is null) return Results.NotFound(); key.Revoked = true; await db.SaveChangesAsync(); return Results.NoContent();
        });
        // This route never authenticates a browser cookie: the scoped intake token determines ownership.
        app.MapPost("/api/job-intake", async (HttpContext c, HubDb db) =>
        {
            var header = c.Request.Headers.Authorization.ToString();
            if (!header.StartsWith("Bearer ", StringComparison.Ordinal) || header.Length != 7 + 73) return Results.Unauthorized();
            var hash = Jobs.Hash(header[7..]);
            var key = await db.JobIntakeKeys.AsNoTracking().SingleOrDefaultAsync(x => x.Hash == hash && !x.Revoked && x.ExpiresAt > DateTime.UtcNow);
            if (key is null) return Results.Unauthorized();
            var (i, error) = await Read<JobImport>(c, Jobs.MaxImportBytes);
            if (error is not null || i?.SchemaVersion != 1 || i.Application is null) return Results.BadRequest(new { detail = error ?? "jobs.invalidSchema" });
            return await Create(db, key.UserId, i.Application, true);
        }).AllowAnonymous().RequireRateLimiting("job-intake");
    }
    static async Task<IResult> Create(HubDb db, Guid owner, JobInput input, bool idempotent)
    {
        if (Jobs.Validate(input) is { } error) return Results.BadRequest(new { detail = error });
        if (input.Status is not ("saved" or "preparing")) return Results.BadRequest(new { detail = "jobs.recordSubmissionFirst" });
        var hash = Jobs.Hash(JsonSerializer.Serialize(input with { Revision = 0 }, Jobs.Json));
        var existing = await db.JobApplications.SingleOrDefaultAsync(x => x.UserId == owner && x.ExternalId == input.ExternalId.Trim());
        if (existing is not null) return idempotent && existing.IntakeHash == hash
            ? Results.Ok(new { existing.Id, duplicate = true }) : Results.Conflict(new { detail = "jobs.duplicate" });
        var a = new JobApplication { UserId = owner, IntakeHash = hash }; Jobs.Apply(a, input); db.JobApplications.Add(a);
        try { await db.SaveChangesAsync(); } catch (DbUpdateException) { return Results.Conflict(new { detail = "jobs.duplicate" }); }
        return Results.Created($"/api/jobs/{a.Id}", new { a.Id, duplicate = false });
    }
    static async Task<IResult> Submit(Guid id, HttpContext c, HubDb db)
    {
        var a = await Owned(db, Access.Owner(c), id); if (a is null) return Results.NotFound();
        var (i, error) = await Read<SubmissionInput>(c, 3 * 1024 * 1024);
        if (error is not null) return Results.BadRequest(new { detail = error });
        if (a.Archived || a.Revision != i!.Revision) return Conflict();
        var owner = await db.Users.SingleAsync(x => x.Id == a.UserId);
        var today = FitnessCodec.Today(owner.Timezone);
        if (i.SubmittedOn == default || i.SubmittedOn > today || string.IsNullOrWhiteSpace(i.ResumeLabel) || i.ResumeLabel.Length > 200 ||
            i.ResumeText is null || i.ResumeText.Length > 80000 || i.CoverLetter is null || i.CoverLetter.Length > 40000 ||
            i.Notes is null || i.Notes.Length > 10000 || i.Channel is null || i.Channel.Length > 200) return Results.BadRequest(new { detail = "jobs.invalidSubmission" });
        byte[]? data = null; var name = ""; var type = "";
        if (!string.IsNullOrEmpty(i.FileBase64))
        {
            try { data = Convert.FromBase64String(i.FileBase64); } catch (FormatException) { return Results.BadRequest(new { detail = "jobs.invalidFile" }); }
            name = i.FileName ?? "";
            if (data.Length is 0 or > Jobs.MaxFileBytes || name.Length is 0 or > 200 || name.Any(ch => char.IsControl(ch) || ch is '/' or '\\')) return Results.BadRequest(new { detail = "jobs.invalidFile" });
            if (name.EndsWith(".pdf", StringComparison.OrdinalIgnoreCase) && data.AsSpan().StartsWith("%PDF-"u8)) type = "application/pdf";
            else if (name.EndsWith(".docx", StringComparison.OrdinalIgnoreCase) && IsDocx(data)) type = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
            else return Results.BadRequest(new { detail = "jobs.invalidFile" });
        }
        else if (!string.IsNullOrEmpty(i.FileName)) return Results.BadRequest(new { detail = "jobs.invalidFile" });
        if (data is null && string.IsNullOrWhiteSpace(i.ResumeText)) return Results.BadRequest(new { detail = "jobs.resumeRequired" });
        var s = new JobSubmission { ApplicationId = id, UserId = a.UserId, SubmittedOn = i.SubmittedOn, ResumeLabel = i.ResumeLabel.Trim(),
            ResumeText = i.ResumeText, CoverLetter = i.CoverLetter, Channel = i.Channel, Notes = i.Notes,
            Snapshot = JsonSerializer.Serialize(Jobs.Input(a), Jobs.Json), FileData = data, FileName = name, FileType = type,
            FileHash = data is null ? "" : Convert.ToHexString(SHA256.HashData(data)) };
        db.JobSubmissions.Add(s); if (a.Status is "saved" or "preparing") a.Status = "applied";
        a.Revision++; a.UpdatedAt = DateTime.UtcNow;
        try { await db.SaveChangesAsync(); } catch (DbUpdateException) { return Conflict(); }
        return Results.Created($"/api/jobs/{id}/submissions/{s.Id}", Jobs.SubmissionView(s));
    }
    static bool IsDocx(byte[] data)
    {
        try
        {
            using var zip = new ZipArchive(new MemoryStream(data), ZipArchiveMode.Read);
            return zip.Entries.Count < 1000 && zip.Entries.Sum(x => x.Length) < 20 * 1024 * 1024 &&
                zip.GetEntry("[Content_Types].xml") is not null && zip.GetEntry("word/document.xml") is not null &&
                !zip.Entries.Any(x => x.FullName.EndsWith("vbaProject.bin", StringComparison.OrdinalIgnoreCase));
        }
        catch (Exception e) when (e is InvalidDataException or IOException or OverflowException) { return false; }
    }
    static Task<JobApplication?> Owned(HubDb db, Guid owner, Guid id) => db.JobApplications.SingleOrDefaultAsync(x => x.Id == id && x.UserId == owner);
    static IResult Conflict() => Results.Conflict(new { detail = "jobs.conflict" });
    public record ArchiveJob(int Revision, bool Archived);
    static async Task<(T? Input, string? Error)> Read<T>(HttpContext c, int max)
    {
        if (c.Request.ContentLength > max) return (default, "jobs.tooLarge");
        using var buffer = new MemoryStream(); var block = new byte[8192];
        while (true) { var n = await c.Request.Body.ReadAsync(block, c.RequestAborted); if (n == 0) break; if (buffer.Length + n > max) return (default, "jobs.tooLarge"); buffer.Write(block, 0, n); }
        try { var input = JsonSerializer.Deserialize<T>(buffer.ToArray(), Jobs.Json); return input is null ? (default, "jobs.invalidSchema") : (input, null); }
        catch (JsonException) { return (default, "jobs.invalidSchema"); }
    }
}
