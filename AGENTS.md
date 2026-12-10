# Soniqra Music Marketplace — OpenCode Agent Instructions

You are the coding agent for this existing Soniqra Music Marketplace repository.

## Mission
Inspect the existing application before changing it. Improve and maintain the actual product in this repository, not a mockup or a separate replacement app.

## Priority work
1. Audit the homepage, Creator Studio, Growth Studio, navigation, dropdowns, responsive layouts, and existing visual assets.
2. Fix reported UI defects: broken or inconsistent borders, missing/incorrect images, nested-looking dropdown surfaces, spacing/alignment issues, and mobile layout problems.
3. Improve visual quality with restrained, performant transitions and animations. Avoid unnecessary decoration, excessive glow, distracting motion, or generic redesigns.
4. Find and fix functional bugs, authentication/session issues, console errors, and TypeScript/build failures.
5. Preserve existing Supabase schema, user data, authentication flows, marketplace releases, moderation rules, and current working features unless a change is essential and explicitly justified.

## Working rules
- Read the relevant source files and trace the existing implementation before editing.
- Make focused, maintainable changes. Do not replace whole pages or rewrite architecture just for visual preference.
- Never expose, print, commit, or hardcode API keys, service-role keys, passwords, or other secrets. Use environment variables.
- Do not weaken authentication, authorization, RLS, moderation, or payment safeguards.
- Do not delete user data, database tables, storage objects, or existing features.
- Do not deploy to production, change DNS, or perform irreversible actions without explicit user approval.
- After each meaningful change, run the available checks (at minimum npm run build when dependencies are available). Fix failures caused by your changes.
- Report what changed, files touched, checks run, and any remaining blockers honestly. Do not claim a test passed unless it actually ran and passed.
- If a required credential or external service is unavailable, continue with safe code/configuration work and clearly identify the missing setup step.

## Product design direction
Keep Soniqra premium, clean, modern, music-focused, and consistent across desktop and mobile. Prefer clear hierarchy, readable typography, intentional spacing, useful feedback states, and subtle motion. Avoid nested boxes in dropdowns and unnecessary visual clutter.


## Detailed product mission
Before implementation, read `docs/SONIQRA_PRODUCT_BRIEF.md`. It documents the existing product capabilities, user-reported defects, prioritized improvements, launch-readiness gaps, security boundaries and definition of done. Treat it as the authoritative task brief for this work. Do not stop after writing an audit; implement the fixes in small tested batches.
