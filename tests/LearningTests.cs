using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Hub;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Xunit;
public class LearningTests {
    static async Task<JsonElement> Get(HttpClient c,string path="")=>await c.GetFromJsonAsync<JsonElement>("/api/learning"+path);
    static async Task Ok(HttpResponseMessage r,HttpStatusCode status=HttpStatusCode.OK){Assert.True(r.StatusCode==status,$"{r.StatusCode}: {await r.Content.ReadAsStringAsync()}");}
    static async Task<int> Revision(HttpClient c)=>(await Get(c)).GetProperty("revision").GetInt32();
    [Fact] public async Task Empty_active_timer_returns_valid_json_and_backup_sessions_are_idempotent() {
        using var f=new Factory();await f.Seed();using var a=await f.Login("alice");using var b=await f.Login("bob");
        Assert.Equal(JsonValueKind.Null,(await Get(a,"/active")).GetProperty("session").ValueKind);
        var today=DateOnly.Parse((await Get(a)).GetProperty("today").GetString()!);
        await Ok(await a.PostAsJsonAsync("/api/learning/sessions",new ManualSessionInput(Learning.Seed().Topics()[0].Id,today,25,5)),HttpStatusCode.Created);
        var backup=(await a.GetFromJsonAsync<LearningImport>("/api/learning/export?mode=complete"))!;
        await Ok(await b.PostAsJsonAsync("/api/learning/import/confirm",backup with{Revision=await Revision(b),Confirm=true}));
        await Ok(await b.PostAsJsonAsync("/api/learning/import/confirm",backup with{Revision=await Revision(b),Confirm=true}));
        Assert.Equal(1,(await Get(b,"/sessions")).GetProperty("total").GetInt32());
    }
    [Fact] public void Catalog_is_complete_unique_acyclic_and_all_topics_have_measurable_work() {
        var seed=Learning.Seed();Learning.Validate(seed);Assert.Equal(14,seed.Areas.Count);Assert.Equal(7,seed.Projects.Count);Assert.True(seed.Topics().Count>600);Assert.All(seed.Topics(),t=>{Assert.NotEmpty(t.Objectives);Assert.NotEmpty(t.Exercises);Assert.NotEmpty(t.AssessmentCriteria);});Assert.All(seed.Projects,p=>Assert.NotEmpty(p.TopicIds));Assert.All(seed.Questions,q=>Assert.NotEmpty(q.TopicIds));
        var a=seed.Topics()[0];a.Prerequisites=[a.Id];Assert.Throws<ArgumentException>(()=>Learning.Validate(seed));
        a.Prerequisites=["missing"];Assert.Throws<ArgumentException>(()=>Learning.Validate(seed));
    }
    [Fact] public void Capacity_completion_and_knowledge_are_independent() {
        var config=new LearningConfiguration();Learning.Validate(config);Assert.Equal((200,40),Learning.Capacity(config));config.CapacityMode="focused";Assert.Equal((240,50),Learning.Capacity(config));config.Allocation["technology"]=36;Assert.Throws<ArgumentException>(()=>Learning.Validate(config));
        var t=Learning.Seed().Topics()[0];var p=new LearningProgress{TopicId=t.Id,Objectives=Learning.Encode(new[]{t.Objectives[0].Id}),Knowledge=5,Experience="professional"};Assert.Equal(50,Learning.Completion([t,t],[p]));p.Status="skipped";Assert.Equal(0,Learning.Completion([t],[p]));Assert.Equal(0,Learning.Completion([],[]));Assert.Equal("not_ready",Learning.CvClass(p));
        var r=new LearningProgress();var today=new DateOnly(2026,12,7);Assert.Equal(today.AddDays(3),Learning.NextReview(r,new(),"good",today));Assert.Equal(today.AddDays(1),Learning.NextReview(r,new(),"forgot",today));
    }
    [Fact] public async Task Progress_persists_is_private_and_knowledge_starts_unassessed() {
        using var f=new Factory();await f.Seed();using var a=await f.Login("alice");using var b=await f.Login("bob");var topic=Learning.Seed().Topics()[0];
        Assert.Empty((await Get(a)).GetProperty("progress").EnumerateArray());var p=new ProgressInput(0,"completed",null,"personal_project",topic.Objectives.Select(o=>o.Id).ToArray(),[],"privado",[new("Código","https://example.com/code","Pruebas y explicación","project")],false);
        await Ok(await a.PutAsJsonAsync("/api/learning/progress/"+topic.Id,p));var own=(await Get(a)).GetProperty("progress")[0];Assert.Equal(JsonValueKind.Null,own.GetProperty("knowledge").ValueKind);Assert.NotEqual(JsonValueKind.Null,own.GetProperty("nextReview").ValueKind);Assert.Empty((await Get(b)).GetProperty("progress").EnumerateArray());
        Assert.Equal(HttpStatusCode.Conflict,(await a.PutAsJsonAsync("/api/learning/progress/"+topic.Id,p)).StatusCode);
        using var anonymous=f.CreateClient(new(){AllowAutoRedirect=false});Assert.Equal(HttpStatusCode.Unauthorized,(await anonymous.GetAsync("/api/learning")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest,(await b.PutAsJsonAsync("/api/learning/progress/"+topic.Id,p with{Objectives=[]})).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest,(await b.PutAsJsonAsync("/api/learning/progress/"+topic.Id,p with{Status="in_progress",InterviewReady=true})).StatusCode);
    }
    [Fact] public async Task Plans_are_idempotent_capacity_limited_and_calendar_tasks_have_one_owner() {
        using var f=new Factory();await f.Seed();using var a=await f.Login("alice");using var b=await f.Login("bob");var today=DateOnly.Parse((await Get(a)).GetProperty("today").GetString()!);
        var config=new LearningConfiguration{StudyDays=[0,1,2,3,4,5,6]};await Ok(await a.PutAsJsonAsync("/api/learning/configuration",config));
        await Ok(await a.PostAsJsonAsync("/api/learning/plan",new LearningPlanInput(today)));var sessions=(await Get(a,"/sessions")).GetProperty("items");var count=sessions.GetArrayLength();Assert.InRange(count,4,12);Assert.Equal(5,sessions.EnumerateArray().Select(s=>s.GetProperty("category").GetString()).Distinct().Count());Assert.Equal(200,sessions.EnumerateArray().Sum(s=>s.GetProperty("plannedMinutes").GetInt32()));
        await Ok(await a.PostAsJsonAsync("/api/learning/plan",new LearningPlanInput(today)));Assert.Equal(count,(await Get(a,"/sessions")).GetProperty("total").GetInt32());Assert.Equal(count,(await a.GetFromJsonAsync<JsonElement>("/api/tasks")).GetArrayLength());Assert.Equal(0,(await b.GetFromJsonAsync<JsonElement>("/api/tasks")).GetArrayLength());
        await Ok(await a.PostAsJsonAsync("/api/learning/plan",new LearningPlanInput(today,1,true)));Assert.Equal(count,(await Get(a,"/sessions")).GetProperty("total").GetInt32());Assert.Equal(count,(await a.GetFromJsonAsync<JsonElement>("/api/tasks")).GetArrayLength());
        Assert.Equal(HttpStatusCode.BadRequest,(await a.PostAsJsonAsync("/api/learning/sessions",new ManualSessionInput(Learning.Seed().Topics()[0].Id,today,50,10))).StatusCode);
        var schedule=await Get(a,$"/schedule?from={today:yyyy-MM-dd}&to={today:yyyy-MM-dd}");Assert.Equal(count,schedule.GetArrayLength());
    }
    [Fact] public async Task Timer_survives_reload_forbids_two_active_sessions_and_preserves_partial_work() {
        using var f=new Factory();await f.Seed();using var a=await f.Login("alice");using var b=await f.Login("bob");var today=DateOnly.Parse((await Get(a)).GetProperty("today").GetString()!);var topic=Learning.Seed().Topics()[0].Id;
        var one=await a.PostAsJsonAsync("/api/learning/sessions",new ManualSessionInput(topic,today,50,10));await Ok(one,HttpStatusCode.Created);var id=(await one.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();var two=await a.PostAsJsonAsync("/api/learning/sessions",new ManualSessionInput(topic,today,50,10));var other=(await two.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
        await Ok(await a.PutAsJsonAsync($"/api/learning/sessions/{id}",new SessionInput(0,"start",null,null,null)));Assert.Equal(id,(await Get(a,"/active")).GetProperty("session").GetProperty("id").GetGuid());
        Assert.Equal(HttpStatusCode.BadRequest,(await a.PutAsJsonAsync($"/api/learning/sessions/{other}",new SessionInput(0,"start",null,null,null))).StatusCode);Assert.Equal(HttpStatusCode.NotFound,(await b.PutAsJsonAsync($"/api/learning/sessions/{id}",new SessionInput(1,"pause",null,null,null))).StatusCode);
        await Ok(await a.PutAsJsonAsync($"/api/learning/sessions/{id}",new SessionInput(1,"pause",null,null,null)));await Ok(await a.PutAsJsonAsync($"/api/learning/sessions/{id}",new SessionInput(2,"manual",null,20,5,"Avance parcial")));await Ok(await a.PutAsJsonAsync($"/api/learning/sessions/{id}",new SessionInput(3,"complete",null,null,null,"Terminé")));
        var stats=await Get(a,"/statistics");Assert.True(stats.GetProperty("weeklyMinutes").GetInt32()>=20);Assert.Equal(0,stats.GetProperty("completion").GetDouble());Assert.Equal(0,(await Get(b,"/sessions")).GetProperty("total").GetInt32());
    }
    [Fact] public async Task Content_updates_keep_progress_preview_rejects_cycles_and_backups_do_not_reassign_owners() {
        using var f=new Factory();await f.Seed();using var a=await f.Login("alice");using var b=await f.Login("bob");var topic=Learning.Seed().Topics()[0];await Ok(await a.PutAsJsonAsync("/api/learning/progress/"+topic.Id,new ProgressInput(0,"in_progress",2,"guided_exercise",[topic.Objectives[0].Id],[],"evidence",[],false)));
        var export=await a.GetFromJsonAsync<LearningImport>("/api/learning/export?mode=complete");Assert.NotNull(export);Assert.All(export.Progress!.Topics,p=>Assert.Equal(Guid.Empty,p.UserId));export.Content!.Topics()[0].Name="Updated name";
        await Ok(await a.PostAsJsonAsync("/api/learning/import/preview",export));await Ok(await a.PostAsJsonAsync("/api/learning/import/confirm",export with{Confirm=true}));Assert.Equal("evidence",(await Get(a)).GetProperty("progress")[0].GetProperty("notes").GetString());
        var bad=export with{Revision=await Revision(a)};bad.Content!.Topics()[0].Prerequisites=[topic.Id];Assert.Equal(HttpStatusCode.BadRequest,(await a.PostAsJsonAsync("/api/learning/import/preview",bad)).StatusCode);
        var progressOnly=export with{Mode="progress",Content=null,Revision=await Revision(b),Confirm=true};await Ok(await b.PostAsJsonAsync("/api/learning/import/confirm",progressOnly));Assert.Single((await Get(b)).GetProperty("progress").EnumerateArray());Assert.Equal("evidence",(await Get(a)).GetProperty("progress")[0].GetProperty("notes").GetString());
        Assert.Equal(HttpStatusCode.BadRequest,(await a.PostAsync("/api/learning/import/preview",new StringContent("{bad",Encoding.UTF8,"application/json"))).StatusCode);
    }
    [Fact] public async Task Project_milestones_certifications_interview_attempts_and_reviews_persist_without_granting_mastery() {
        using var f=new Factory();await f.Seed();using var a=await f.Login("alice");using var b=await f.Login("bob");var catalog=Learning.Seed();var project=catalog.Projects[0];
        await Ok(await a.PutAsJsonAsync("/api/learning/records/project/"+project.Id,new ArtifactInput(0,new(){Name=project.Name,Completed=[project.Milestones[0].Id],TopicIds=project.TopicIds,Evidence=[new("Lab","https://example.com/lab","Reproducible","project")]})));
        Assert.Equal(0,(await Get(a,"/statistics")).GetProperty("completion").GetDouble());await Ok(await a.PutAsJsonAsync("/api/learning/records/certification/aws-developer",new ArtifactInput(0,new(){Name="AWS",Status="in_progress",Score=75})));
        var q=catalog.Questions[0];Assert.Equal("",(await Get(a)).GetProperty("content").GetProperty("questions")[0].GetProperty("criteria").GetString());var attempt=await a.PutAsJsonAsync("/api/learning/records/attempt/first",new ArtifactInput(0,new(){Name=q.Id,TopicIds=q.TopicIds,Answer="A scoped service belongs to a request, not the singleton lifetime.",Confidence=3}));await Ok(attempt);Assert.NotEmpty((await attempt.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("criteria").GetString()!);Assert.Equal(1,(await Get(a,"/records/attempt")).GetProperty("total").GetInt32());Assert.Equal(0,(await Get(b,"/records/attempt")).GetProperty("total").GetInt32());
        await Ok(await a.PostAsync("/api/learning/initialize",null));await Ok(await a.PostAsync("/api/learning/initialize",null));Assert.Equal(1,(await Get(a,"/records/certification")).GetProperty("total").GetInt32());
    }
}
