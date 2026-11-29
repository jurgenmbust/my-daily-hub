using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Hub.Migrations
{
    /// <inheritdoc />
    public partial class FitnessNutritionAndDailyTracking : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "WellnessEntries",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    PlanId = table.Column<Guid>(type: "uuid", nullable: false),
                    VersionId = table.Column<Guid>(type: "uuid", nullable: false),
                    Date = table.Column<DateOnly>(type: "date", nullable: false),
                    Values = table.Column<string>(type: "text", nullable: false),
                    Revision = table.Column<int>(type: "integer", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WellnessEntries", x => x.Id);
                    table.ForeignKey(
                        name: "FK_WellnessEntries_FitnessVersions_VersionId_PlanId_UserId",
                        columns: x => new { x.VersionId, x.PlanId, x.UserId },
                        principalTable: "FitnessVersions",
                        principalColumns: new[] { "Id", "PlanId", "UserId" },
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_WellnessEntries_UserId_PlanId_Date",
                table: "WellnessEntries",
                columns: new[] { "UserId", "PlanId", "Date" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_WellnessEntries_VersionId_PlanId_UserId",
                table: "WellnessEntries",
                columns: new[] { "VersionId", "PlanId", "UserId" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "WellnessEntries");
        }
    }
}
