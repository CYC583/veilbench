# Firebase AI Logic Server Prompt Templates (VB-009, VB-035, VB-160)

This directory stores the version-controlled Dotprompt sources for VeilBench's optional server-side Stage 4 templates.

## Templates
- `veilbench-stage4-analysis-v2.prompt` — Cross-document contradictions & redlines (includes VB-036 prompt-injection guard and VB-009 non-concession stance).
- `veilbench-stage4-playbook-v2.prompt` — First-person Contractor negotiation playbook & email draft.

## Publish & Rollback (Firebase Console)
1. Open **Firebase Console → AI Logic → Prompt Templates**.
2. Create or update `veilbench-stage4-analysis-v2` and `veilbench-stage4-playbook-v2` by pasting the `.prompt` files above.
3. In **Remote Config**, set `use_server_prompt_template = true` and `template_version = "v2"`.
4. **Instant rollback (no code deploy):** set `template_version = "v1"` or `use_server_prompt_template = false` in Remote Config.
