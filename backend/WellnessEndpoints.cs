using Microsoft.EntityFrameworkCore;
using System.Text.Json;
namespace Hub;
public static class WellnessEndpoints
{
    static object View(WellnessEntry e) => new { e.Id, e.PlanId, e.VersionId, e.Date, e.Revision, e.UpdatedAt, values = JsonSerializer.Deserialize<WellnessValues>(e.Values, Jobs.Json) };
    public static void MapHubWellness(this WebApplication app)
    {
        var api = app.MapGroup("/api/fitness/plans/{planId:guid}/daily").RequireAuthorization();
        api.MapGet("", async (Guid planId, DateOnly from, DateOnly to, HttpContext c, HubDb db) =>
        {
            var owner = Access.Owner(c);
            if (!await db.FitnessPlans.AnyAsync(p => p.Id == planId && p.UserId == owner)) return Results.NotFound();
            if (to < from || to.DayNumber - from.DayNumber > 92) return Results.BadRequest(new { detail = "wellness.invalidDates" });
            var rows = await db.WellnessEntries.AsNoTracking().Where(x => x.UserId == owner && x.PlanId == planId && x.Date >= from && x.Date <= to).OrderByDescending(x => x.Date).ToListAsync();
            return Results.Ok(rows.Select(View));
        });
        api.MapPut("/{date}", async (Guid planId, DateOnly date, HttpContext c, HubDb db) =>
        {
            var owner = Access.Owner(c);
            if (!await db.FitnessPlans.AnyAsync(p => p.Id == planId && p.UserId == owner)) return Results.NotFound();
            var zone = (await db.Users.SingleAsync(x => x.Id == owner)).Timezone;
            if (date > FitnessCodec.Today(zone)) return Results.BadRequest(new { detail = "wellness.invalidDates" });
            if (c.Request.ContentLength > 16 * 1024) return Results.BadRequest(new { detail = "wellness.invalidValues" });
            using var buffer = new MemoryStream(); var block = new byte[4096];
            while (true) { var n = await c.Request.Body.ReadAsync(block, c.RequestAborted); if (n == 0) break; if (buffer.Length + n > 16 * 1024) return Results.BadRequest(new { detail = "wellness.invalidValues" }); buffer.Write(block, 0, n); }
            SaveWellness? input;
            try { input = JsonSerializer.Deserialize<SaveWellness>(buffer.ToArray(), Jobs.Json); } catch (JsonException) { return Results.BadRequest(new { detail = "wellness.invalidValues" }); }
            if (input is null || input.Revision < 0 || !Wellness.ValidValues(input.Values)) return Results.BadRequest(new { detail = "wellness.invalidValues" });
            var entry = await db.WellnessEntries.SingleOrDefaultAsync(x => x.UserId == owner && x.PlanId == planId && x.Date == date);
            if ((entry?.Revision ?? 0) != input.Revision) return Results.Conflict(new { detail = "wellness.conflict" });
            if (entry is null)
            {
                var v = await db.FitnessVersions.Where(x => x.PlanId == planId && x.UserId == owner && x.EffectiveFrom <= date).OrderByDescending(x => x.EffectiveFrom).ThenByDescending(x => x.ImportedAt).FirstOrDefaultAsync();
                if (v is null) return Results.BadRequest(new { detail = "wellness.noVersion" });
                entry = new WellnessEntry { UserId = owner, PlanId = planId, VersionId = v.Id, Date = date }; db.WellnessEntries.Add(entry);
            }
            entry.Values = JsonSerializer.Serialize(input.Values, Jobs.Json); entry.Revision++; entry.UpdatedAt = DateTime.UtcNow;
            try { await db.SaveChangesAsync(); } catch (DbUpdateException) { return Results.Conflict(new { detail = "wellness.conflict" }); }
            return Results.Ok(View(entry));
        });
    }
}
