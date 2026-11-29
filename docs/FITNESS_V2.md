# Fitness schema 2

Schema 1 remains supported. Schema 2 adds optional nutrition references, reference phases, guidance sections, temporary days, duration weeks and the preserved source document. Import previews use the existing owner-scoped confirmation and immutable version history.

When `strength_clearance_pending` is true, schedules and sessions use `temporary_days` exclusively. Temporary exercises must be cardio, mobility or recovery without positive external weights. Proposed strength days remain visible as pending proposals. Dates never authorize strength or advance phases automatically. A new plan version must explicitly reflect subsequent guidance.

Nutrition ranges are imported references, not calculated prescriptions or recorded consumption. The daily tracking tab records optional intake, body measurements, sleep, effort, pain, cardio and notes. Blank means unknown; zero remains a real value. Records use optimistic revisions and retain their original plan version. Owner checks apply to administrators too. Source documents remain private plan data, never public assets.

## Conversion and manual import

Run `python3 scripts/convert-fitness-plan.py SOURCE.json DESTINATION.json --external-id UNIQUE_ID --version 1`. The converter preserves the complete source object and never selects an account or imports a plan. Source files and converted personal plans must stay outside the repository. Sign in as the intended owner, open Fitness, choose Import, review the preview and confirm. Later changes use the same external ID with a new version.

Exercise images are self-hosted, optional illustrations of selected movements. Exact loads and variants come from the plan. Artwork attribution and license are in `frontend/public/exercise-guides/LICENSE.md`; the artwork was generated with AI by its upstream author and is unmodified. Unsupported movements display instructions without a substitute image.

## Deployment

This release needs the API, additive EF migration and website together. The ordinary Actions gate deploys only static website files. Use the owner-run full deployment script `bash scripts/deploy-jobs.sh`, which builds first, pauses writers, creates and checks a PostgreSQL backup, then starts the API migrations and checks health before the website. Preserve volumes. Refresh the approved website base using `sudo bash deploy/home/refresh-web-base.sh` before resuming static deployments. No additional runner or Docker privileges are needed.

Validation: backend owner/isolation/version/concurrency tests, converter synthetic fixture, frontend checks, EF pending-model check, and the real PostgreSQL/nginx wellness smoke test in CI. No personal training plan belongs in CI fixtures.
