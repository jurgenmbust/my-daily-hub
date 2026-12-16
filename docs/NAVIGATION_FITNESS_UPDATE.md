# Navigation, job refresh and unified Fitness

Browser history now records the main sections using hash URLs. Back and Forward restore the previous section; reloading a section preserves it. Internal Fitness tabs, unsaved forms and modals do not create history entries.

Job lists refresh every 10 seconds while the document is visible, and immediately on focus, reconnection or returning to the tab. Filters and pagination remain in effect; background list refresh does not overwrite an open edit form. This is polling, not server push.

Starting a workout from the dashboard now starts or resumes the actual daily session and opens the Routine tab. The same screen provides General information and Nutrition from the exact version used by that session. Saved and finished sessions retain their original planned exercises; reference-plan values are never converted into actual results.

Plans can be archived or restored in Fitness > My plans. Archiving stops unrecorded schedule entries and new sessions; existing sessions remain accessible and in-progress sessions can still be completed. No plan or session is deleted. Restoring enables scheduling again. Archive operations require the owner and the request-protection header.

## Deployment

This change adds the non-null FitnessPlans.Archived boolean column with a false default. Existing plans stay active until the owner explicitly archives them. No user-specific migration or automatic plan merging occurs.

Deploy API and web together using the existing owner-run full deployment and backup process (scripts/deploy-jobs.sh). A website-only deployment is insufficient. After full validation, refresh the approved website baseline using the existing owner helper if automatic website deployment will continue. Runner permissions are unchanged.

Jurgen currently has two distinct imported plan IDs. After deployment, review and archive the older plan in My plans. Its current session can be finished or explicitly skipped; no recorded sets or history should be deleted to resolve the duplicate agenda.

Validation: frontend production build and 17 tests; 26 backend tests, including owner isolation, archive/restore scheduling, existing-session access and completing an archived plan session.
