# ---------------------------------------------------------------------------
# Locals
# ---------------------------------------------------------------------------

locals {
  api_url = var.env == "prod" ? "https://api.gourmise.net" : "https://api-staging.gourmise.net"
  www_url = var.env == "prod" ? "https://www.gourmise.net" : "https://www-staging.gourmise.net"
  app_url = var.env == "prod" ? "https://app.gourmise.net" : "https://app-staging.gourmise.net"
}

# ---------------------------------------------------------------------------
# Projects
# ---------------------------------------------------------------------------

resource "vercel_project" "www" {
  name      = "gourmise-www-${var.env}"
  framework = "nextjs"

  git_repository = {
    type              = "github"
    repo              = "rebeccajonessf/kitchenshelf"
    production_branch = "main"
  }

  root_directory = "app/www"
}

resource "vercel_project" "app" {
  name      = "gourmise-app-${var.env}"
  framework = "nextjs"

  git_repository = {
    type              = "github"
    repo              = "rebeccajonessf/kitchenshelf"
    production_branch = "main"
  }

  root_directory = "app/app"
}

resource "vercel_project" "admin" {
  name      = "gourmise-admin-${var.env}"
  framework = "nextjs"

  git_repository = {
    type              = "github"
    repo              = "rebeccajonessf/kitchenshelf"
    production_branch = "main"
  }

  root_directory = "app/admin"
}

# ---------------------------------------------------------------------------
# Domains
# ---------------------------------------------------------------------------

resource "vercel_project_domain" "www" {
  project_id = vercel_project.www.id
  domain     = var.env == "prod" ? "www.gourmise.net" : "www-staging.gourmise.net"
}

resource "vercel_project_domain" "app" {
  project_id = vercel_project.app.id
  domain     = var.env == "prod" ? "app.gourmise.net" : "app-staging.gourmise.net"
}

resource "vercel_project_domain" "admin" {
  project_id = vercel_project.admin.id
  domain     = var.env == "prod" ? "admin.gourmise.net" : "admin-staging.gourmise.net"
}

# ---------------------------------------------------------------------------
# Deploy hooks — TODO: add once vercel provider supports vercel_deploy_hook
# ---------------------------------------------------------------------------
