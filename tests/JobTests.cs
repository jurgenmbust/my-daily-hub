using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Hub;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

public class JobTests
{
    static JobInput Input(string external = "acme-engineer") => new(external, "Software Engineer", "Acme", "https://example.com/jobs/123", "Remote",
        "Original full job description", "preparing", [new("Profile", "Original", "Suggested", "Relevance", false)], "Private notes", "https://chatgpt.com/c/example", null);
    static async Task<Guid> Create(HttpClient c, JobInput? input = null)
    {
        var r = await c.PostAsJsonAsync("/api/jobs", input ?? Input()); Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        return (await r.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
    }
    [Fact]
    public async Task All_operations_and_files_are_owner_scoped_including_admins()
    {
        using var f = new Factory(); await f.Seed(); using var a = await f.Login("alice"); using var b = await f.Login("bob"); using var admin = await f.Login("admin");
        var id = await Create(a);
        var pdf = Convert.ToBase64String(Encoding.UTF8.GetBytes("%PDF-1.4\nfixture"));
        var submit = await a.PostAsJsonAsync($"/api/jobs/{id}/submissions", new SubmissionInput(0, DateOnly.FromDateTime(DateTime.UtcNow.AddDays(-1)), "CV original", "", "Cover", "Website", "", "cv.pdf", pdf));
        Assert.Equal(HttpStatusCode.Created, submit.StatusCode); var sid = (await submit.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
        foreach (var other in new[] { b, admin })
        {
            Assert.Equal(HttpStatusCode.NotFound, (await other.GetAsync($"/api/jobs/{id}")).StatusCode);
            Assert.Equal(HttpStatusCode.NotFound, (await other.PutAsJsonAsync($"/api/jobs/{id}", Input())).StatusCode);
            Assert.Equal(HttpStatusCode.NotFound, (await other.PostAsJsonAsync($"/api/jobs/{id}/archive", new { revision = 1, archived = true })).StatusCode);
            Assert.Equal(HttpStatusCode.NotFound, (await other.PostAsJsonAsync($"/api/jobs/{id}/submissions", new { })).StatusCode);
            Assert.Equal(HttpStatusCode.NotFound, (await other.GetAsync($"/api/jobs/{id}/submissions/{sid}/file")).StatusCode);
            var list = await other.GetFromJsonAsync<JsonElement>("/api/jobs"); Assert.Equal(0, list.GetProperty("total").GetInt32());
        }
        var file = await a.GetAsync($"/api/jobs/{id}/submissions/{sid}/file"); Assert.Equal(HttpStatusCode.OK, file.StatusCode); Assert.Equal("application/pdf", file.Content.Headers.ContentType!.MediaType);
        Assert.Equal(Convert.FromBase64String(pdf), await file.Content.ReadAsByteArrayAsync());
        Assert.Equal(HttpStatusCode.Created, (await b.PostAsJsonAsync("/api/jobs", Input())).StatusCode);
        using var anon = f.CreateClient(new() { AllowAutoRedirect = false }); Assert.Equal(HttpStatusCode.Unauthorized, (await anon.GetAsync("/api/jobs")).StatusCode);
        a.DefaultRequestHeaders.Remove("X-Hub-Request"); Assert.Equal(HttpStatusCode.BadRequest, (await a.PostAsJsonAsync("/api/jobs", Input("blocked"))).StatusCode);
    }
    [Fact]
    public async Task Submissions_remain_immutable_when_draft_is_edited_and_stale_saves_fail()
    {
        using var f = new Factory(); await f.Seed(); using var a = await f.Login("alice"); var id = await Create(a);
        var input = new SubmissionInput(0, DateOnly.FromDateTime(DateTime.UtcNow.AddDays(-1)), "CV v1", "Exact CV sent", "Exact message", "Email", "First submission");
        Assert.Equal(HttpStatusCode.Created, (await a.PostAsJsonAsync($"/api/jobs/{id}/submissions", input)).StatusCode);
        var detail = await a.GetFromJsonAsync<JsonElement>($"/api/jobs/{id}"); var before = detail.GetProperty("submissions")[0].GetRawText();
        Assert.Equal("applied", detail.GetProperty("application").GetProperty("status").GetString());
        Assert.Equal(HttpStatusCode.Conflict, (await a.PostAsJsonAsync($"/api/jobs/{id}/submissions", input)).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await a.PutAsJsonAsync($"/api/jobs/{id}", Input())).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await a.PutAsJsonAsync($"/api/jobs/{id}", Input() with { Revision = 1, Status = "interview", Description = "Changed posting", CvChanges = [new("Profile", "", "Actually changed later", "", true)] })).StatusCode);
        detail = await a.GetFromJsonAsync<JsonElement>($"/api/jobs/{id}"); Assert.Equal(before, detail.GetProperty("submissions")[0].GetRawText());
        Assert.Equal(HttpStatusCode.MethodNotAllowed, (await a.PutAsJsonAsync($"/api/jobs/{id}/submissions", input)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await a.PostAsJsonAsync($"/api/jobs/{id}/archive", new { revision = 2, archived = true })).StatusCode);
        Assert.Equal(0, (await a.GetFromJsonAsync<JsonElement>("/api/jobs")).GetProperty("total").GetInt32());
        Assert.Equal(1, (await a.GetFromJsonAsync<JsonElement>("/api/jobs?archived=true")).GetProperty("total").GetInt32());
    }
    [Fact]
    public async Task Intake_keys_allow_only_create_are_revocable_and_ignore_supplied_user_ids()
    {
        using var f = new Factory(); await f.Seed(); using var a = await f.Login("alice"); using var b = await f.Login("bob");
        var keyResponse = await a.PostAsJsonAsync("/api/jobs/keys", new IntakeKeyInput("ATS")); Assert.Equal(HttpStatusCode.Created, keyResponse.StatusCode);
        var key = await keyResponse.Content.ReadFromJsonAsync<JsonElement>(); var token = key.GetProperty("token").GetString()!; var kid = key.GetProperty("id").GetGuid();
        using (var scope = f.Services.CreateScope()) { var stored = await scope.ServiceProvider.GetRequiredService<HubDb>().JobIntakeKeys.SingleAsync(); Assert.DoesNotContain(token, stored.Hash); Assert.Equal(64, stored.Hash.Length); }
        Assert.DoesNotContain(token, await a.GetStringAsync("/api/jobs/keys"));
        using var integration = f.CreateClient(new() { AllowAutoRedirect = false }); integration.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        var json = JsonSerializer.Serialize(new JobImport(1, Input()), Jobs.Json).Replace("\"application\":{", "\"userId\":\"00000000-0000-0000-0000-000000000001\",\"application\":{");
        var response = await integration.PostAsync("/api/job-intake", new StringContent(json, Encoding.UTF8, "application/json")); Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var id = (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
        Assert.Equal(HttpStatusCode.OK, (await integration.PostAsync("/api/job-intake", new StringContent(json, Encoding.UTF8, "application/json"))).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await integration.PostAsJsonAsync("/api/job-intake", new JobImport(1, Input() with { Title = "Different" }))).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await integration.GetAsync($"/api/jobs/{id}")).StatusCode);
        Assert.Equal(1, (await a.GetFromJsonAsync<JsonElement>("/api/jobs")).GetProperty("total").GetInt32());
        Assert.Equal(0, (await b.GetFromJsonAsync<JsonElement>("/api/jobs")).GetProperty("total").GetInt32());
        Assert.Equal(HttpStatusCode.NotFound, (await b.DeleteAsync($"/api/jobs/keys/{kid}")).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await a.DeleteAsync($"/api/jobs/keys/{kid}")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await integration.PostAsJsonAsync("/api/job-intake", new JobImport(1, Input("next")))).StatusCode);
        // A signed-in cookie cannot substitute for the intake token.
        Assert.Equal(HttpStatusCode.Unauthorized, (await a.PostAsJsonAsync("/api/job-intake", new JobImport(1, Input("cookie")))).StatusCode);
    }
    [Fact]
    public async Task Validation_preview_and_duplicate_imports_do_not_modify_existing_data()
    {
        using var f = new Factory(); await f.Seed(); using var a = await f.Login("alice");
        var valid = new JobImport(1, Input()); Assert.Equal(HttpStatusCode.OK, (await a.PostAsJsonAsync("/api/jobs/import/preview", valid)).StatusCode);
        Assert.Equal(0, (await a.GetFromJsonAsync<JsonElement>("/api/jobs")).GetProperty("total").GetInt32());
        Assert.Equal(HttpStatusCode.BadRequest, (await a.PostAsJsonAsync("/api/jobs/import", valid with { SchemaVersion = 2 })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await a.PostAsJsonAsync("/api/jobs", Input() with { Url = "javascript:alert(1)" })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await a.PostAsJsonAsync("/api/jobs", Input() with { Status = "applied" })).StatusCode);
        var id = await Create(a);
        Assert.Equal(HttpStatusCode.OK, (await a.PostAsJsonAsync("/api/jobs/import", valid)).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await a.PostAsJsonAsync("/api/jobs/import", valid with { Application = Input() with { Company = "Overwrite" } })).StatusCode);
        var sub = new SubmissionInput(0, DateOnly.FromDateTime(DateTime.UtcNow.AddDays(-1)), "CV", "", "", "", "");
        Assert.Equal(HttpStatusCode.BadRequest, (await a.PostAsJsonAsync($"/api/jobs/{id}/submissions", sub)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await a.PostAsJsonAsync($"/api/jobs/{id}/submissions", sub with { ResumeText = "text", SubmittedOn = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(2)) })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await a.PostAsJsonAsync($"/api/jobs/{id}/submissions", sub with { FileName = "attack.pdf", FileBase64 = Convert.ToBase64String("<script>"u8.ToArray()) })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await a.PostAsync("/api/jobs/import", new StringContent(new string('x', Jobs.MaxImportBytes + 1), Encoding.UTF8, "application/json"))).StatusCode);
        Assert.Equal(0, (await a.GetFromJsonAsync<JsonElement>($"/api/jobs/{id}")).GetProperty("submissions").GetArrayLength());
    }
}
