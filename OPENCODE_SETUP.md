# Run NVIDIA Nemotron with OpenCode for SONIQRA

This repository is prepared for OpenCode in GitHub Codespaces. The agent runs as a development tool; it is not a public chatbot on the marketplace.

## One-time secret setup

1. Open the repository on GitHub.
2. Go to **Settings → Secrets and variables → Codespaces**.
3. Create a Codespaces secret named `NVIDIA_API_KEY` and paste your NVIDIA API key as its value.
4. Grant the secret access to this repository. Never paste the key into a chat, source file, commit, or screenshot.

## Start the development environment

1. Open the repository's **Code → Codespaces** tab and create a codespace from the `polish/studio-dropdown-artwork` branch (or the latest approved working branch).
2. Wait for setup to finish. The container installs project dependencies and OpenCode.
3. In the terminal, verify the key is available without printing it:
   ```bash
   test -n "$NVIDIA_API_KEY" && echo "NVIDIA_API_KEY is configured" || echo "Missing NVIDIA_API_KEY"
   ```
4. Start OpenCode:
   ```bash
   opencode
   ```
5. Confirm the selected model is `nvidia/nemotron-3-ultra-550b-a55b`. Ask it to inspect the existing homepage, Creator Studio and Growth Studio, then propose a small safe fix. Review its diff before accepting changes.

## Run and preview the site

In a second terminal:
```bash
npm run dev -- --host 0.0.0.0
```
Open the forwarded port 5173 preview. To validate production compilation:
```bash
npm run build
```

## Safety rules

- Work on a feature branch; do not work directly on `main`.
- Review every diff before committing.
- Never expose API keys, Supabase service-role keys, user data, or private environment files.
- Do not alter Supabase schema/RLS, authentication, moderation, payment logic, or production data without explicit approval.
- Do not deploy to production automatically.
- Report the exact build/test results; do not claim browser tests ran unless they did.
