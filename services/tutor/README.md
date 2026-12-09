# AWS Lab tutor service

`POST /tutor` gives a learner a short, Socratic reply from Claude about the lab they are in. It checks the learner's sign-in token, the request, how often they ask and how much they have spent today, then asks Claude once and returns the reply. It stores nothing: no conversations, no user data. Design: `docs/superpowers/specs/2026-11-10-aws-lab-design.md`, section 6.

## Run the tests

From this folder:

```bash
python -m venv .venv
.venv/Scripts/python -m pip install -e ".[test]"   # macOS/Linux: .venv/bin/python
.venv/Scripts/python -m pytest
```

The tests use a fake Claude and tokens signed with a local key, so they need no account, no network and no API key, and cost nothing.

## Run the service

```bash
.venv/Scripts/python -m uvicorn tutor.main:create_app --factory --reload
```

Claude credentials come from the environment, never from a file in the repo: set `ANTHROPIC_API_KEY` (or sign in once with `ant auth login`). The service never reads, logs or returns the key.

## Settings

All come from environment variables.

| Variable | Default | Meaning |
|---|---|---|
| `AUTH_ISSUER` | required | The sign-in provider's token issuer (`iss`) |
| `AUTH_AUDIENCE` | required | The audience (`aud`) tokens must be issued for |
| `AUTH_JWKS_URL` | required | Where the provider publishes its public signing keys |
| `ALLOWED_ORIGIN` | required | The web app's origin; the only one CORS allows |
| `TUTOR_MODEL` | `claude-sonnet-5-5` | Must be in `tutor/prices.py`, or the service will not start (it cannot cap spend it cannot price) |
| `TUTOR_ALLOW_UNSCOPED` | `false` | Allow questions outside a lab (spec 6.5) |
| `MAX_BODY_BYTES` | `131072` | Largest request accepted |
| `MAX_OUTPUT_TOKENS` | `1024` | Longest reply Claude may write |
| `USER_REQUESTS_PER_HOUR` | `20` | Per signed-in user |
| `IP_REQUESTS_PER_HOUR` | `60` | Per caller address, a backstop |
| `USER_DAILY_SPEND_USD` | `0.50` | Per user, per UTC day |
| `GLOBAL_DAILY_SPEND_USD` | `5.00` | The whole service, per UTC day |

## What happens to a request

1. Too large: 413.
2. No valid token (signature, issuer, audience, expiry, `sub`): 401. The user is the token's `sub`, never anything in the body.
3. A body that does not match the contract: 422. No lab while unscoped questions are off: 400.
4. Too many requests this hour: 429 with `Retry-After`.
5. Today's budget used up: 503. The most the call could cost is reserved first, so requests arriving together cannot all slip under a cap.
6. Claude fails or times out: 503, and the reservation is released. Otherwise the real cost replaces the reservation.

Every error is `{"error": "<code>", "message": "<a sentence for the learner>"}`, and the learner is told that labs and hints still work. Logs carry the status, model, token counts and the API's request id, and never a token, message or lab snapshot.

Limits are counted in memory, so run one instance (spec 6.6).
