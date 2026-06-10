# ---------------------------------------------------------------------------
# SSM — secrets for Lambda API env vars
# ---------------------------------------------------------------------------

data "aws_ssm_parameter" "clerk_publishable_key" {
  name            = "/gourmise/${var.env}/clerk_publishable_key"
  with_decryption = true
}

data "aws_ssm_parameter" "clerk_secret_key" {
  name            = "/gourmise/${var.env}/clerk_secret_key"
  with_decryption = true
}

data "aws_ssm_parameter" "clerk_webhook_secret" {
  name            = "/gourmise/${var.env}/clerk_webhook_secret"
  with_decryption = true
}

data "aws_ssm_parameter" "public_database_url" {
  name            = "/gourmise/${var.env}/public_database_url"
  with_decryption = true
}

data "aws_ssm_parameter" "turnstile_secret_key" {
  name            = "/gourmise/${var.env}/turnstile_secret_key"
  with_decryption = true
}

data "aws_ssm_parameter" "cloudinary_cloud_name" {
  name            = "/gourmise/${var.env}/cloudinary_cloud_name"
  with_decryption = true
}

data "aws_ssm_parameter" "cloudinary_api_key" {
  name            = "/gourmise/${var.env}/cloudinary_api_key"
  with_decryption = true
}

data "aws_ssm_parameter" "cloudinary_api_secret" {
  name            = "/gourmise/${var.env}/cloudinary_api_secret"
  with_decryption = true
}

# ---------------------------------------------------------------------------
# Locals
# ---------------------------------------------------------------------------

locals {
  api_subdomain   = var.env == "prod" ? "api" : "api-${var.env}"
  api_domain      = "${local.api_subdomain}.gourmise.net"
  api_allowed_origins = (var.env == "prod"
    ? "https://www.gourmise.net,https://app.gourmise.net,https://admin.gourmise.net"
    : "https://www-${var.env}.gourmise.net,https://app-${var.env}.gourmise.net,https://admin-${var.env}.gourmise.net"
  )
}

# ---------------------------------------------------------------------------
# IAM — Lambda execution role
# ---------------------------------------------------------------------------

resource "aws_iam_role" "api_lambda" {
  count = var.lambda_api_enabled ? 1 : 0
  name  = "gourmise-api-lambda-${var.env}"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "lambda.amazonaws.com" }
      Action    = "sts:AssumeRole"
    }]
  })
}

resource "aws_iam_role_policy_attachment" "api_lambda_basic" {
  count      = var.lambda_api_enabled ? 1 : 0
  role       = aws_iam_role.api_lambda[0].name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole"
}

resource "aws_iam_role_policy" "api_lambda" {
  count = var.lambda_api_enabled ? 1 : 0
  name  = "gourmise-api-lambda-${var.env}"
  role  = aws_iam_role.api_lambda[0].id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid      = "SendInviteEmails"
        Effect   = "Allow"
        Action   = ["ses:SendEmail", "ses:SendRawEmail"]
        Resource = "*"
      }
    ]
  })
}

# ---------------------------------------------------------------------------
# Lambda — Fastify API
# ---------------------------------------------------------------------------

resource "aws_lambda_function" "api" {
  count         = var.lambda_api_enabled ? 1 : 0
  function_name = "gourmise-api-${var.env}"
  role          = aws_iam_role.api_lambda[0].arn
  runtime       = "nodejs20.x"
  handler       = "bundle.handler"
  filename      = var.lambda_api_package
  timeout       = 30
  memory_size   = 512

  environment {
    variables = {
      NODE_ENV             = var.env
      DATABASE_URL         = data.aws_ssm_parameter.database_url.value
      PUBLIC_DATABASE_URL  = data.aws_ssm_parameter.public_database_url.value
      CLERK_PUBLISHABLE_KEY = data.aws_ssm_parameter.clerk_publishable_key.value
      CLERK_SECRET_KEY     = data.aws_ssm_parameter.clerk_secret_key.value
      CLERK_WEBHOOK_SECRET = data.aws_ssm_parameter.clerk_webhook_secret.value
      TURNSTILE_SECRET_KEY = data.aws_ssm_parameter.turnstile_secret_key.value
      ALLOWED_ORIGINS         = local.api_allowed_origins
      API_BASE_URL            = "https://${local.api_domain}"
      FROM_EMAIL              = var.invite_from_email
      CLOUDINARY_CLOUD_NAME   = data.aws_ssm_parameter.cloudinary_cloud_name.value
      CLOUDINARY_API_KEY      = data.aws_ssm_parameter.cloudinary_api_key.value
      CLOUDINARY_API_SECRET   = data.aws_ssm_parameter.cloudinary_api_secret.value
    }
  }

  lifecycle {
    ignore_changes = [filename, source_code_hash, last_modified]
  }
}

# ---------------------------------------------------------------------------
# API Gateway HTTP API
# ---------------------------------------------------------------------------

resource "aws_apigatewayv2_api" "api" {
  count         = var.lambda_api_enabled ? 1 : 0
  name          = "gourmise-api-${var.env}"
  protocol_type = "HTTP"
}

resource "aws_apigatewayv2_integration" "api" {
  count                  = var.lambda_api_enabled ? 1 : 0
  api_id                 = aws_apigatewayv2_api.api[0].id
  integration_type       = "AWS_PROXY"
  integration_uri        = aws_lambda_function.api[0].invoke_arn
  payload_format_version = "2.0"
}

resource "aws_apigatewayv2_route" "api" {
  count     = var.lambda_api_enabled ? 1 : 0
  api_id    = aws_apigatewayv2_api.api[0].id
  route_key = "$default"
  target    = "integrations/${aws_apigatewayv2_integration.api[0].id}"
}

resource "aws_apigatewayv2_stage" "api" {
  count       = var.lambda_api_enabled ? 1 : 0
  api_id      = aws_apigatewayv2_api.api[0].id
  name        = "$default"
  auto_deploy = true
}

resource "aws_lambda_permission" "apigw" {
  count         = var.lambda_api_enabled ? 1 : 0
  statement_id  = "AllowAPIGatewayInvoke"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.api[0].function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.api[0].execution_arn}/*/*"
}

# ---------------------------------------------------------------------------
# ACM — certificate for api-{env}.gourmise.net
# ---------------------------------------------------------------------------

resource "aws_acm_certificate" "api" {
  count             = var.lambda_api_enabled ? 1 : 0
  domain_name       = local.api_domain
  validation_method = "DNS"

  lifecycle {
    create_before_destroy = true
  }
}

resource "cloudflare_record" "api_cert_validation" {
  for_each = var.lambda_api_enabled ? {
    for dvo in aws_acm_certificate.api[0].domain_validation_options : dvo.domain_name => dvo
  } : {}

  zone_id = var.cloudflare_zone_id
  name    = each.value.resource_record_name
  type    = each.value.resource_record_type
  content = each.value.resource_record_value
  proxied = false
}

resource "aws_acm_certificate_validation" "api" {
  count                   = var.lambda_api_enabled ? 1 : 0
  certificate_arn         = aws_acm_certificate.api[0].arn
  validation_record_fqdns = [for r in cloudflare_record.api_cert_validation : r.hostname]
}

# ---------------------------------------------------------------------------
# API Gateway — custom domain + mapping
# ---------------------------------------------------------------------------

resource "aws_apigatewayv2_domain_name" "api" {
  count       = var.lambda_api_enabled ? 1 : 0
  domain_name = local.api_domain

  domain_name_configuration {
    certificate_arn = aws_acm_certificate_validation.api[0].certificate_arn
    endpoint_type   = "REGIONAL"
    security_policy = "TLS_1_2"
  }
}

resource "aws_apigatewayv2_api_mapping" "api" {
  count       = var.lambda_api_enabled ? 1 : 0
  api_id      = aws_apigatewayv2_api.api[0].id
  domain_name = aws_apigatewayv2_domain_name.api[0].id
  stage       = aws_apigatewayv2_stage.api[0].id
}

# ---------------------------------------------------------------------------
# Cloudflare — DNS record  api-staging.gourmise.net → API Gateway
# For prod migration: set apprunner_cname_api = "" and lambda_api_enabled = true
# to atomically swap the api.gourmise.net record.
# ---------------------------------------------------------------------------

resource "cloudflare_record" "api_lambda" {
  count           = var.lambda_api_enabled ? 1 : 0
  zone_id         = var.cloudflare_zone_id
  name            = local.api_subdomain
  type            = "CNAME"
  content         = aws_apigatewayv2_domain_name.api[0].domain_name_configuration[0].target_domain_name
  proxied         = true
  allow_overwrite = true
}
