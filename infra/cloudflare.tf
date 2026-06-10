# ---------------------------------------------------------------------------
# Zone settings
# ---------------------------------------------------------------------------
resource "cloudflare_zone_settings_override" "gourmise" {
  count   = var.env == "prod" ? 1 : 0
  zone_id = var.cloudflare_zone_id

  settings {
    ssl                      = "full"
    always_use_https         = "on"
    min_tls_version          = "1.2"
    automatic_https_rewrites = "on"
    security_level           = "medium"
    browser_check            = "on"

  }
}

# ---------------------------------------------------------------------------
# DNS — subdomains
# ---------------------------------------------------------------------------

# www — public landing page
resource "cloudflare_record" "www" {
  zone_id         = var.cloudflare_zone_id
  name            = "www"
  type            = "CNAME"
  content         = "cname.vercel-dns.com"
  proxied         = true
  allow_overwrite = true
}

# app — authenticated chef app
resource "cloudflare_record" "app" {
  zone_id         = var.cloudflare_zone_id
  name            = "app"
  type            = "CNAME"
  content         = "cname.vercel-dns.com"
  proxied         = true
  allow_overwrite = true
}

# admin — admin console (project-specific CNAME required for Vercel domain verification)
resource "cloudflare_record" "admin" {
  zone_id         = var.cloudflare_zone_id
  name            = "admin"
  type            = "CNAME"
  content         = "56ebfae970ce2d3f.vercel-dns-017.com"
  proxied         = true
  allow_overwrite = true
}

# staging
resource "cloudflare_record" "staging" {
  zone_id         = var.cloudflare_zone_id
  name            = "staging"
  type            = "CNAME"
  content         = "cname.vercel-dns.com"
  proxied         = true
  allow_overwrite = true
}

# staging subdomains (only created in staging workspace)
resource "cloudflare_record" "www_staging" {
  count           = var.env == "staging" ? 1 : 0
  zone_id         = var.cloudflare_zone_id
  name            = "www-staging"
  type            = "CNAME"
  content         = "cname.vercel-dns.com"
  proxied         = true
  allow_overwrite = true
}

resource "cloudflare_record" "app_staging" {
  count           = var.env == "staging" ? 1 : 0
  zone_id         = var.cloudflare_zone_id
  name            = "app-staging"
  type            = "CNAME"
  content         = "cname.vercel-dns.com"
  proxied         = true
  allow_overwrite = true
}

resource "cloudflare_record" "admin_staging" {
  count           = var.env == "staging" ? 1 : 0
  zone_id         = var.cloudflare_zone_id
  name            = "admin-staging"
  type            = "CNAME"
  content         = "cname.vercel-dns.com"
  proxied         = true
  allow_overwrite = true
}

# ---------------------------------------------------------------------------
# DNS — Clerk (prod instance)
# ---------------------------------------------------------------------------

resource "cloudflare_record" "clerk_frontend_api" {
  zone_id         = var.cloudflare_zone_id
  name            = "clerk"
  type            = "CNAME"
  content         = "frontend-api.clerk.services"
  proxied         = false
  allow_overwrite = true
}

resource "cloudflare_record" "clerk_accounts" {
  zone_id         = var.cloudflare_zone_id
  name            = "accounts"
  type            = "CNAME"
  content         = "accounts.clerk.services"
  proxied         = false
  allow_overwrite = true
}

resource "cloudflare_record" "clerk_mail" {
  zone_id         = var.cloudflare_zone_id
  name            = "clkmail"
  type            = "CNAME"
  content         = "mail.429odgormyut.clerk.services"
  proxied         = false
  allow_overwrite = true
}

resource "cloudflare_record" "clerk_dkim1" {
  zone_id         = var.cloudflare_zone_id
  name            = "clk._domainkey"
  type            = "CNAME"
  content         = "dkim1.429odgormyut.clerk.services"
  proxied         = false
  allow_overwrite = true
}

resource "cloudflare_record" "clerk_dkim2" {
  zone_id         = var.cloudflare_zone_id
  name            = "clk2._domainkey"
  type            = "CNAME"
  content         = "dkim2.429odgormyut.clerk.services"
  proxied         = false
  allow_overwrite = true
}

# ---------------------------------------------------------------------------
# DNS — email (SES inbound)
# ---------------------------------------------------------------------------

# MX record — routes inbound mail to SES for the recipes subdomain
# prod:    save@recipes.gourmise.net
# staging: save@recipes-staging.gourmise.net
resource "cloudflare_record" "mx_ses" {
  zone_id         = var.cloudflare_zone_id
  name            = var.env == "prod" ? "recipes" : "recipes-staging"
  type            = "MX"
  content         = "inbound-smtp.${var.aws_region}.amazonaws.com"
  priority        = 10
  proxied         = false  # MX records cannot be proxied
  allow_overwrite = true
}

# ---------------------------------------------------------------------------
# DNS — email (SES outbound / verification)
# ---------------------------------------------------------------------------

# SPF — extensible, add other senders (e.g. Resend, SendGrid) as needed
resource "cloudflare_record" "spf" {
  count           = var.env == "prod" ? 1 : 0
  zone_id         = var.cloudflare_zone_id
  name            = "gourmise.net"
  type            = "TXT"
  content         = "v=spf1 include:_spf.google.com include:amazonses.com ~all"
  proxied         = false
  allow_overwrite = true
}

# DKIM — 3 records generated by SES after domain verification
# Fill in var.ses_dkim_tokens once available from AWS Console
# AWS Console → SES → Verified Identities → gourmise.net → DKIM signatures
resource "cloudflare_record" "dkim" {
  count           = 3
  zone_id         = var.cloudflare_zone_id
  name            = "${var.ses_dkim_tokens[count.index]}._domainkey"
  type            = "CNAME"
  content         = "${var.ses_dkim_tokens[count.index]}.dkim.amazonses.com"
  proxied         = false
  allow_overwrite = true
}

# DMARC — instructs receivers what to do with failed SPF/DKIM
# p=none during ramp-up (monitor only); tighten to quarantine/reject later
resource "cloudflare_record" "dmarc" {
  count           = var.env == "prod" ? 1 : 0
  zone_id         = var.cloudflare_zone_id
  name            = "_dmarc"
  type            = "TXT"
  content         = "v=DMARC1; p=none; rua=mailto:dmarc@gourmise.net"
  proxied         = false
  allow_overwrite = true
}

# ---------------------------------------------------------------------------
# WAF — rate limiting (cloudflare_ruleset, replaces deprecated cloudflare_rate_limit)
# ---------------------------------------------------------------------------

resource "cloudflare_ruleset" "rate_limits" {
  count       = var.env == "prod" ? 1 : 0
  zone_id     = var.cloudflare_zone_id
  name        = "Rate limiting rules"
  description = "Rate limits for API and waitlist endpoints"
  kind        = "zone"
  phase       = "http_ratelimit"

  # API rate limit — 100 requests per minute per IP
  rules {
    description = "API rate limit"
    expression  = "(http.host eq \"app.gourmise.net\" and starts_with(http.request.uri.path, \"/api/\"))"
    action      = "block"
    enabled     = true

    action_parameters {
      response {
        status_code  = 429
        content_type = "application/json"
        content      = "{\"error\":\"Too many requests\"}"
      }
    }

    ratelimit {
      characteristics     = ["ip.src", "cf.colo.id"]
      period              = 10
      requests_per_period = 17  # ~100/min
      mitigation_timeout  = 10
    }
  }

}

# ---------------------------------------------------------------------------
# WAF — custom firewall rules (cloudflare_ruleset, replaces deprecated cloudflare_firewall_rule)
# ---------------------------------------------------------------------------

resource "cloudflare_ruleset" "firewall_custom" {
  count       = var.env == "prod" ? 1 : 0
  zone_id     = var.cloudflare_zone_id
  name        = "Custom firewall rules"
  description = "Block and challenge rules"
  kind        = "zone"
  phase       = "http_request_firewall_custom"

  # Block requests with no user agent (common bots/scrapers)
  rules {
    description = "Block empty user agent"
    expression  = "(http.user_agent eq \"\")"
    action      = "block"
    enabled     = true
  }

  # Challenge non-browser access to admin subdomain
  rules {
    description = "Challenge non-browser admin access"
    expression  = "(http.host eq \"admin.gourmise.net\" and not http.user_agent contains \"Mozilla\")"
    action      = "js_challenge"
    enabled     = true
  }
}

# ---------------------------------------------------------------------------
# Note: Bot Fight Mode is managed manually in Cloudflare dashboard
# (Security → Bots → Bot Fight Mode) as it requires Enterprise Bot Management
# API access which conflicts with plan settings.
# ---------------------------------------------------------------------------
# Redirect — apex to www
# ---------------------------------------------------------------------------
# gourmise.net → www.gourmise.net (301)
resource "cloudflare_page_rule" "apex_redirect" {
  count    = var.env == "prod" ? 1 : 0
  zone_id  = var.cloudflare_zone_id
  target   = "gourmise.net/*"
  priority = 1
  status   = "active"

  actions {
    forwarding_url {
      url         = "https://www.gourmise.net/$1"
      status_code = 301
    }
  }
}

# ---------------------------------------------------------------------------
# Note: robots.txt for app/admin subdomains is handled in the Next.js app
# via app/robots.ts returning "Disallow: /" for those hostnames.
# ---------------------------------------------------------------------------

# ---------------------------------------------------------------------------
# Turnstile — bot protection for waitlist
# ---------------------------------------------------------------------------
resource "cloudflare_turnstile_widget" "waitlist" {
  account_id = var.cloudflare_account_id
  name       = "Gourmise waitlist (${var.env})"
  domains    = ["www.gourmise.net"]
  mode       = "managed"
}
