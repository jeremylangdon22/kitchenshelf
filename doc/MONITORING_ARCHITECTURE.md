# Gourmise — Monitoring & Observability Architecture

## Tools

| Tool | Purpose | Tier |
|---|---|---|
| **Grafana Cloud** | Logs, metrics, distributed tracing, error visibility | Free → Pay-as-you-go |
| **Snowflake Resource Monitors** | Snowflake compute cost caps | Built-in |
| **AWS Budgets** | AWS spend alerting | Built-in |
| **Cloudflare** | DNS, DDoS protection, CDN, WAF, rate limiting, Turnstile | Free |

---

## Instrumentation

**OpenTelemetry throughout** — vendor-neutral instrumentation for traces, logs, and metrics. Signals are sent to Grafana Cloud. This avoids lock-in — backend can be swapped without re-instrumenting code.

---

## Division of Responsibility

| Concern | Tool |
|---|---|
| Frontend JS errors | Grafana Cloud (via OpenTelemetry + structured logs) |
| Backend exceptions (API Lambda) | Grafana Cloud (via OpenTelemetry) |
| Background job exceptions (job Lambdas) | Grafana Cloud (via OpenTelemetry) |
| Structured logs (API + job Lambdas) | Grafana Cloud (via OpenTelemetry) |
| Lambda metrics (invocations, duration, errors) | Grafana Cloud |
| Distributed tracing (API → job Lambdas) | Grafana Cloud (via OpenTelemetry) |
| Snowflake query performance | Grafana Cloud (via OpenTelemetry) |
| Snowflake cost monitoring | Snowflake resource monitors |
| AWS spend alerting | AWS Budgets |

---

## Grafana Cloud

- OpenTelemetry collector configured in each Lambda and `app/web`
- **Logs** — structured JSON logs from Fastify and job Lambdas shipped to Grafana Loki
- **Metrics** — Lambda invocation counts, durations, cold starts, error rates via Grafana Mimir
- **Traces** — distributed traces correlating requests across API Lambda and job Lambdas via Grafana Tempo
- Free tier: 50GB logs/month, 10k metric series, 50GB traces
- Pay-as-you-go after free limits — usage-based, no pricing cliff

**Error monitoring:** Errors are captured as structured log entries and surfaced in Grafana dashboards. No separate error tracking service needed at this scale. Revisit dedicated error tracking (Glitchtip, Highlight.io) if log-based error visibility proves insufficient.

---

## Snowflake Cost Monitoring

- **Resource monitors** — cap Snowflake compute spend, alert at thresholds (60%, 80%, 100%)
- **Query history** — monitor expensive Cortex calls and slow queries via Snowflake's built-in query history
- Primary cost risk — monitor closely from day one

---

## AWS Cost Monitoring

- **AWS Budgets** — alert when monthly AWS spend exceeds threshold
- Lambda + API Gateway costs are near-zero at hobby scale

---

## Alerting

| Alert | Tool | Channel |
|---|---|---|
| Lambda error rate spike | Grafana Cloud | Email |
| Snowflake compute threshold | Snowflake resource monitor | Email |
| AWS budget threshold | AWS Budgets | Email |

Alerting via email for now — Slack integration available if needed later.

---

## Scaling Path

| Stage | Stack |
|---|---|
| Hobby | Grafana Cloud free tier |
| Growing | Grafana Cloud pay-as-you-go + dedicated error tracking (Glitchtip or Highlight.io) |
| Scale | Evaluate Honeycomb for tracing; Grafana Cloud Enterprise if needed |
| Avoid | Datadog — pricing scales aggressively, not cost-predictable |
| Avoid | Sentry — free tier only 14 days, jumps to $30/mo |
