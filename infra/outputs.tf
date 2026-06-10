output "inbound_email_bucket" {
  description = "S3 bucket storing raw inbound emails"
  value       = aws_s3_bucket.inbound_email.bucket
}

output "inbound_email_lambda_arn" {
  description = "ARN of the inbound email Lambda"
  value       = aws_lambda_function.inbound_email.arn
}

output "inbound_email_sns_topic_arn" {
  description = "ARN of the inbound email SNS topic"
  value       = aws_sns_topic.inbound_email.arn
}

output "turnstile_site_key" {
  description = "Cloudflare Turnstile site key for the waitlist widget (public, safe to embed in frontend)"
  value       = cloudflare_turnstile_widget.waitlist.id
}

output "turnstile_secret_key" {
  description = "Cloudflare Turnstile secret key (store in SSM, used server-side to verify tokens)"
  value       = cloudflare_turnstile_widget.waitlist.secret
  sensitive   = true
}
