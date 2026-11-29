using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Hub;
using Xunit;

public class WellnessTests
{
    static WorkoutImport Document(string version="1") => new() { SchemaVersion=JsonSerializer.SerializeToElement(2), Plan=new WorkoutPlan {
        ExternalId="wellness",Name="Synthetic wellness fixture",Version=version,Language="es",Timezone="America/Costa_Rica",DurationWeeks=12,
        StrengthClearancePending=true,
        Days=Enumerable.Range(1,7).Select(i=>new WorkoutDay { Weekday=i,Title="Pending strength",Exercises=[new WorkoutExercise {Id="strength",Name="Proposed exercise",Sets=2,Category="strength"}] }).ToList(),
        TemporaryDays=Enumerable.Range(1,7).Select(i=>new WorkoutDay { Weekday=i,Title="Temporary walk",Exercises=[new WorkoutExercise {Id="walk",Name="Caminata suave",Sets=1,Category="cardio",DurationSeconds=new(300,600),ImageKey="walking"}] }).ToList(),
        Nutrition=new NutritionGuide { Goal="Imported reference",Calories=new(1500,1700),WaterLiters=new(1.5m,2.5m),Menus=[new("Example","Synthetic menu")] },
        Guidance=[new("Restriction","Strength remains pending; no automatic progression.")],
        Phases=[new("Reference phase",1,2,"Manual progression only")],SourceDocument=JsonSerializer.SerializeToElement(new { original="Synthetic private source" })
    }};
    static async Task<JsonElement> Import(HttpClient client, WorkoutImport document)
    {
        var r=await client.PostAsync("/api/fitness/import/preview",new StringContent(FitnessCodec.Encode(document),Encoding.UTF8,"application/json"));
        Assert.Equal(HttpStatusCode.OK,r.StatusCode); var p=await r.Content.ReadFromJsonAsync<JsonElement>();
        r=await client.PostAsJsonAsync("/api/fitness/import/confirm",new { document=p.GetProperty("document"),expectedHash=p.GetProperty("expectedHash").ValueKind==JsonValueKind.Null?null:p.GetProperty("expectedHash").GetString(),confirm=true });
        Assert.Equal(HttpStatusCode.Created,r.StatusCode);return await r.Content.ReadFromJsonAsync<JsonElement>();
    }
    [Fact]
    public void Schema_two_preserves_reference_data_and_rejects_invalid_or_unsafe_extensions()
    {
        var d=Document();var parsed=FitnessCodec.Parse(FitnessCodec.Encode(d),"UTC");
        Assert.Equal(1500,parsed.Plan!.Nutrition!.Calories!.Min); Assert.Equal("Synthetic private source",parsed.Plan.SourceDocument!.Value.GetProperty("original").GetString());
        d.SchemaVersion=JsonSerializer.SerializeToElement(1);Assert.Throws<ArgumentException>(()=>FitnessCodec.Parse(FitnessCodec.Encode(d),"UTC"));
        d=Document();d.Plan!.TemporaryDays![0].Exercises![0].Category="strength";Assert.Throws<ArgumentException>(()=>FitnessCodec.Parse(FitnessCodec.Encode(d),"UTC"));
        d=Document();d.Plan!.TemporaryDays![0].Exercises![0].SuggestedWeight=new(2,"kg");Assert.Throws<ArgumentException>(()=>FitnessCodec.Parse(FitnessCodec.Encode(d),"UTC"));
        d=Document();d.Plan!.Nutrition!.Calories=new(1700,1500);Assert.Throws<ArgumentException>(()=>FitnessCodec.Parse(FitnessCodec.Encode(d),"UTC"));
        d=Document();d.Plan!.TemporaryDays=null;Assert.Throws<ArgumentException>(()=>FitnessCodec.Parse(FitnessCodec.Encode(d),"UTC"));
    }
    [Fact]
    public async Task Pending_clearance_is_enforced_on_server_schedule_and_session_snapshots()
    {
        using var f=new Factory();await f.Seed();using var a=await f.Login("alice");var version=await Import(a,Document());var id=version.GetProperty("planId").GetGuid();var today=FitnessCodec.Today("America/Costa_Rica");
        var schedule=await a.GetFromJsonAsync<JsonElement>($"/api/fitness/schedule?from={today:yyyy-MM-dd}&to={today:yyyy-MM-dd}");Assert.Equal("Temporary walk",schedule[0].GetProperty("title").GetString());
        var r=await a.PostAsJsonAsync("/api/fitness/sessions",new StartFitnessSession(id,today));Assert.Equal(HttpStatusCode.Created,r.StatusCode);var session=await r.Content.ReadFromJsonAsync<JsonElement>();var sid=session.GetProperty("id").GetGuid();
        Assert.Equal("walk",session.GetProperty("planned").GetProperty("exercises")[0].GetProperty("id").GetString());
        Assert.Equal(HttpStatusCode.BadRequest,(await a.PutAsJsonAsync($"/api/fitness/sessions/{sid}",new SaveFitnessSession(0,"completed","",[new("strength",1,true,false,10,null,null,null,null)]))).StatusCode);
        Assert.Equal(HttpStatusCode.OK,(await a.PutAsJsonAsync($"/api/fitness/sessions/{sid}",new SaveFitnessSession(0,"completed","",[new("walk",1,true,false,null,null,null,350,null)]))).StatusCode);
        var before=await a.GetStringAsync($"/api/fitness/sessions/{sid}");var update=Document("2");update.Plan!.StrengthClearancePending=false;
        await Import(a,update);Assert.Equal(before,await a.GetStringAsync($"/api/fitness/sessions/{sid}"));
        var future=await a.GetFromJsonAsync<JsonElement>($"/api/fitness/schedule?from={today.AddDays(1):yyyy-MM-dd}&to={today.AddDays(1):yyyy-MM-dd}");Assert.Equal("Pending strength",future[0].GetProperty("title").GetString());
    }
    [Fact]
    public async Task Daily_entries_are_private_versioned_and_concurrency_protected_without_filling_unknowns()
    {
        using var f=new Factory();await f.Seed();using var a=await f.Login("alice");using var b=await f.Login("bob");using var admin=await f.Login("admin");var v=await Import(a,Document());var id=v.GetProperty("planId").GetGuid();var date=FitnessCodec.Today("America/Costa_Rica");var path=$"/api/fitness/plans/{id}/daily/{date:yyyy-MM-dd}";var query=$"/api/fitness/plans/{id}/daily?from={date:yyyy-MM-dd}&to={date:yyyy-MM-dd}";
        var input=new SaveWellness(0,new WellnessValues { WaterLiters=0,WeightKg=80,Notes="Only measured values" });
        Assert.Equal(HttpStatusCode.OK,(await a.PutAsJsonAsync(path,input)).StatusCode);
        var entries=await a.GetFromJsonAsync<JsonElement>(query);Assert.Equal(JsonValueKind.Null,entries[0].GetProperty("values").GetProperty("calories").ValueKind);Assert.Equal(0,entries[0].GetProperty("values").GetProperty("waterLiters").GetDecimal());Assert.Equal(v.GetProperty("id").GetGuid(),entries[0].GetProperty("versionId").GetGuid());
        foreach(var other in new[]{b,admin}) { Assert.Equal(HttpStatusCode.NotFound,(await other.GetAsync(query)).StatusCode);Assert.Equal(HttpStatusCode.NotFound,(await other.PutAsJsonAsync(path,input)).StatusCode); }
        Assert.Equal(HttpStatusCode.Conflict,(await a.PutAsJsonAsync(path,input)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest,(await a.PutAsJsonAsync(path,new SaveWellness(1,new WellnessValues { AbdominalPain=11 }))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest,(await a.PutAsJsonAsync($"/api/fitness/plans/{id}/daily/{date.AddDays(1):yyyy-MM-dd}",input)).StatusCode);
        var update=Document("2");update.Plan!.Nutrition!.Calories=new(1600,1800);await Import(a,update);
        Assert.Equal(entries.GetRawText(),(await a.GetFromJsonAsync<JsonElement>(query)).GetRawText());
        a.DefaultRequestHeaders.Remove("X-Hub-Request");Assert.Equal(HttpStatusCode.BadRequest,(await a.PutAsJsonAsync(path,input)).StatusCode);
    }
}
