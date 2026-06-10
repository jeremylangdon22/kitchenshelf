# ---------------------------------------------------------------------------
# S3 — raw inbound email storage
# ---------------------------------------------------------------------------
resource "aws_s3_bucket" "inbound_email" {
  bucket = "gourmise-inbound-email-${var.env}"
}

resource "aws_s3_bucket_lifecycle_configuration" "inbound_email" {
  bucket = aws_s3_bucket.inbound_email.id

  rule {
    id     = "expire-raw-emails"
    status = "Enabled"

    filter {}

    expiration {
      days = 30
    }
  }
}

# Allow SES to write to this bucket
resource "aws_s3_bucket_policy" "inbound_email" {
  bucket = aws_s3_bucket.inbound_email.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid       = "AllowSESPut"
        Effect    = "Allow"
        Principal = { Service = "ses.amazonaws.com" }
        Action    = "s3:PutObject"
        Resource  = "${aws_s3_bucket.inbound_email.arn}/*"
        Condition = {
          StringEquals = {
            "aws:Referer" = data.aws_caller_identity.current.account_id
          }
        }
      }
    ]
  })
}

# ---------------------------------------------------------------------------
# SNS — SES publishes notification here, Lambda subscribes
# ---------------------------------------------------------------------------
resource "aws_sns_topic" "inbound_email" {
  name = "gourmise-inbound-email-${var.env}"
}

resource "aws_sns_topic_subscription" "inbound_email_lambda" {
  topic_arn = aws_sns_topic.inbound_email.arn
  protocol  = "lambda"
  endpoint  = aws_lambda_function.inbound_email.arn
}

resource "aws_lambda_permission" "sns_invoke" {
  statement_id  = "AllowSNSInvoke"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.inbound_email.function_name
  principal     = "sns.amazonaws.com"
  source_arn    = aws_sns_topic.inbound_email.arn
}

# ---------------------------------------------------------------------------
# SES — receipt rule set + rule
#
# A single shared rule set "gourmise-inbound" is used across all envs (only
# one active rule set is allowed per region). The rule set and active-rule-set
# resources are managed by the prod workspace only; staging just adds its rule.
# ---------------------------------------------------------------------------
resource "aws_ses_receipt_rule_set" "main" {
  count         = var.env == "prod" ? 1 : 0
  rule_set_name = "gourmise-inbound"
}

resource "aws_ses_active_receipt_rule_set" "main" {
  count         = var.env == "prod" ? 1 : 0
  rule_set_name = "gourmise-inbound"
  depends_on    = [aws_ses_receipt_rule_set.main]
}

resource "aws_ses_receipt_rule" "inbound_email" {
  name          = "inbound-email-${var.env}"
  rule_set_name = "gourmise-inbound"
  recipients    = [var.inbound_email_address]
  enabled       = true
  scan_enabled  = true

  # Store raw email to S3 and notify SNS in one action so the notification
  # includes bucketName + objectKey that the Lambda needs to fetch the email.
  s3_action {
    bucket_name = aws_s3_bucket.inbound_email.bucket
    topic_arn   = aws_sns_topic.inbound_email.arn
    position    = 1
  }
}

# ---------------------------------------------------------------------------
# IAM — Lambda execution role
# ---------------------------------------------------------------------------
resource "aws_iam_role" "inbound_email_lambda" {
  name = "gourmise-inbound-email-${var.env}"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect    = "Allow"
        Principal = { Service = "lambda.amazonaws.com" }
        Action    = "sts:AssumeRole"
      }
    ]
  })
}

resource "aws_iam_role_policy_attachment" "lambda_basic" {
  role       = aws_iam_role.inbound_email_lambda.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole"
}

resource "aws_iam_role_policy" "inbound_email_lambda" {
  name = "gourmise-inbound-email-${var.env}"
  role = aws_iam_role.inbound_email_lambda.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid      = "ReadRawEmails"
        Effect   = "Allow"
        Action   = ["s3:GetObject"]
        Resource = "${aws_s3_bucket.inbound_email.arn}/*"
      },
      {
        Sid      = "SendBounceEmails"
        Effect   = "Allow"
        Action   = ["ses:SendEmail", "ses:SendRawEmail"]
        Resource = "*"
      },
      {
        Sid      = "ReadSecrets"
        Effect   = "Allow"
        Action   = ["ssm:GetParameter"]
        Resource = "arn:aws:ssm:${var.aws_region}:${data.aws_caller_identity.current.account_id}:parameter/gourmise/${var.env}/*"
      }
    ]
  })
}

# ---------------------------------------------------------------------------
# SSM — secrets (managed outside Terraform, just referenced here)
# ---------------------------------------------------------------------------
data "aws_ssm_parameter" "database_url" {
  name = "/gourmise/${var.env}/database_url"
}

# ---------------------------------------------------------------------------
# Lambda — inbound email processor
# ---------------------------------------------------------------------------
resource "aws_lambda_function" "inbound_email" {
  function_name = "gourmise-inbound-email-${var.env}"
  role          = aws_iam_role.inbound_email_lambda.arn
  runtime       = "nodejs20.x"
  handler       = "bundle.handler"
  filename      = var.inbound_email_lambda_package
  timeout       = 30
  memory_size   = 256

  environment {
    variables = {
      NODE_ENV              = var.env
      DATABASE_URL_SSM_PATH = "/gourmise/${var.env}/database_url"
      FROM_EMAIL            = var.inbound_email_address
    }
  }

  lifecycle {
    ignore_changes = [filename, source_code_hash, last_modified]
  }
}

# ---------------------------------------------------------------------------
# Data sources
# ---------------------------------------------------------------------------
data "aws_caller_identity" "current" {}
