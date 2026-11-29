using System.Text.Json;
using Microsoft.EntityFrameworkCore;
namespace Hub;

public record PlanSection(string Title, string Text);
public record ProgressionPhase(string Name, int StartWeek, int EndWeek, string Notes);
public record DecimalRange(decimal? Min, decimal? Max);
public class NutritionGuide
{
    public string? Goal { get; set; }
    public WorkoutRange? Calories { get; set; }
    public WorkoutRange? ProteinGrams { get; set; }
    public WorkoutRange? FatGrams { get; set; }
    public WorkoutRange? FiberGrams { get; set; }
    public DecimalRange? WaterLiters { get; set; }
    public List<PlanSection>? Menus { get; set; }
    public List<PlanSection>? Guidance { get; set; }
}
public class WellnessValues
{
    public decimal? Calories { get; set; }
    public decimal? ProteinGrams { get; set; }
    public decimal? FatGrams { get; set; }
    public decimal? FiberGrams { get; set; }
    public decimal? WaterLiters { get; set; }
    public decimal? WeightKg { get; set; }
    public decimal? WaistCm { get; set; }
    public decimal? HipCm { get; set; }
    public decimal? ChestCm { get; set; }
    public decimal? ThighCm { get; set; }
    public decimal? SleepHours { get; set; }
    public int? Energy { get; set; }
    public int? Effort { get; set; }
    public int? AbdominalPain { get; set; }
    public int? ArmPain { get; set; }
    public decimal? CardioMinutes { get; set; }
    public decimal? CardioSpeedKmh { get; set; }
    public string? Notes { get; set; }
}
public class WellnessEntry
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UserId { get; set; }
    public Guid PlanId { get; set; }
    public Guid VersionId { get; set; }
    public DateOnly Date { get; set; }
    public string Values { get; set; } = "{}";
    public int Revision { get; set; }
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}
public record SaveWellness(int Revision, WellnessValues Values);
public static class Wellness
{
    public static readonly string[] ImageKeys = ["chair-squat", "hip-abduction", "knee-extension", "calf-raise", "bench-press", "band-row", "seated-curl", "lateral-raise", "walking", "shoulder-mobility", "ankle-mobility", "breathing", "hip-extension", "leg-curl"];
    static bool Sections(List<PlanSection>? list) => list is null || list.Count <= 30 && list.All(s => s is not null && !string.IsNullOrWhiteSpace(s.Title) && s.Title.Length <= 200 && s.Text is not null && s.Text.Length <= 10000);
    static bool Range(WorkoutRange? r, int max) => r is null || r.Min is >= 0 && r.Max is >= 0 && r.Min <= r.Max && r.Max <= max;
    public static void Validate(WorkoutPlan p, bool v2)
    {
        var extended = p.Nutrition is not null || p.StrengthClearancePending || p.TemporaryDays is not null || p.Guidance is not null || p.Phases is not null || p.SourceDocument is not null || p.DurationWeeks is not null;
        if (!v2 && extended) throw new ArgumentException("Use schema_version 2 for nutrition and extended guidance.");
        if (p.DurationWeeks is < 1 or > 104 || !Sections(p.Guidance) || p.SourceDocument is { ValueKind: not JsonValueKind.Object }) throw new ArgumentException("Invalid plan guidance or source document.");
        if (p.Phases is not null && (p.Phases.Count > 20 || p.Phases.Any(x => x is null || string.IsNullOrWhiteSpace(x.Name) || x.Name.Length > 200 || x.StartWeek < 1 || x.EndWeek < x.StartWeek || x.EndWeek > (p.DurationWeeks ?? 104) || x.Notes is null || x.Notes.Length > 10000))) throw new ArgumentException("Invalid progression phases.");
        if (p.TemporaryDays is not null && (p.TemporaryDays.Count is < 1 or > 7 || p.TemporaryDays.Any(d => d is null) || p.TemporaryDays.Select(d => d.Weekday).Distinct().Count() != p.TemporaryDays.Count)) throw new ArgumentException("Invalid temporary schedule.");
        if (p.StrengthClearancePending && (p.TemporaryDays is null || p.TemporaryDays.Any(d => d.Exercises is null || d.Exercises.Any(e => e is null || e.Category is not ("cardio" or "mobility" or "recovery") || e.SuggestedWeight?.Value > 0)))) throw new ArgumentException("Pending clearance requires a temporary schedule without strength or loaded exercises.");
        if (p.Nutrition is { } n && (n.Goal?.Length > 2000 || !Range(n.Calories, 10000) || !Range(n.ProteinGrams, 1000) || !Range(n.FatGrams, 1000) || !Range(n.FiberGrams, 200) || !Sections(n.Menus) || !Sections(n.Guidance) || n.WaterLiters is { } w && (w.Min is null || w.Max is null || w.Min < 0 || w.Min > w.Max || w.Max > 20))) throw new ArgumentException("Invalid nutrition reference ranges or guidance.");
    }
    static bool Number(decimal? n, decimal max) => n is null || n >= 0 && n <= max;
    public static bool ValidValues(WellnessValues? v) => v is not null && Number(v.Calories, 15000) && Number(v.ProteinGrams, 1500) && Number(v.FatGrams, 1500) && Number(v.FiberGrams, 300) && Number(v.WaterLiters, 20) && Number(v.WeightKg, 600) && (v.WeightKg is null || v.WeightKg > 0) && Number(v.WaistCm, 400) && Number(v.HipCm, 400) && Number(v.ChestCm, 400) && Number(v.ThighCm, 250) && Number(v.SleepHours, 24) && Number(v.CardioMinutes, 1440) && Number(v.CardioSpeedKmh, 40) && v.Energy is not (< 0 or > 10) && v.Effort is not (< 0 or > 10) && v.AbdominalPain is not (< 0 or > 10) && v.ArmPain is not (< 0 or > 10) && v.Notes?.Length is not > 4000;
    public static void Configure(ModelBuilder b)
    {
        b.Entity<WellnessEntry>().HasIndex(x => new { x.UserId, x.PlanId, x.Date }).IsUnique();
        b.Entity<WellnessEntry>().Property(x => x.Revision).IsConcurrencyToken();
        b.Entity<WellnessEntry>().HasOne<FitnessVersion>().WithMany().HasForeignKey(x => new { x.VersionId, x.PlanId, x.UserId }).HasPrincipalKey(x => new { x.Id, x.PlanId, x.UserId }).OnDelete(DeleteBehavior.Restrict);
    }
}
