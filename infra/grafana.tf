# ---------------------------------------------------------------------------
# IAM — Grafana CloudWatch read-only access
# Created once in prod; the single user reads all environments in this account.
# After apply: generate access keys manually in the AWS console (not here —
# Tofu would store the secret key in state as plaintext).
# ---------------------------------------------------------------------------

resource "aws_iam_user" "grafana" {
  count = var.env == "prod" ? 1 : 0
  name  = "gourmise-grafana"
}

resource "aws_iam_user_policy_attachment" "grafana_cloudwatch" {
  count      = var.env == "prod" ? 1 : 0
  user       = aws_iam_user.grafana[0].name
  policy_arn = "arn:aws:iam::aws:policy/CloudWatchReadOnlyAccess"
}

output "grafana_iam_user_arn" {
  value     = var.env == "prod" ? aws_iam_user.grafana[0].arn : null
  sensitive = false
}
