terraform {
  required_version = ">= 1.6.0"  # OpenTofu 1.6+ or Terraform 1.6+

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
    cloudflare = {
      source  = "cloudflare/cloudflare"
      version = "~> 4.0"
    }
    vercel = {
      source  = "vercel/vercel"
      version = "~> 4.0"
    }
  }

  backend "s3" {
    # Populated via -backend-config flags in CI:
    #   -backend-config="bucket=gourmise-terraform-state"
    #   -backend-config="key=kitchenshelf/{env}/terraform.tfstate"
    #   -backend-config="region=us-east-1"
    #   -backend-config="dynamodb_table=gourmise-terraform-locks"
  }
}

provider "aws" {
  region = var.aws_region
}

provider "cloudflare" {
  api_token = data.aws_ssm_parameter.cloudflare_api_token.value
}

data "aws_ssm_parameter" "cloudflare_api_token" {
  name            = "/gourmise/${var.env}/cloudflare_api_token"
  with_decryption = true
}

data "aws_ssm_parameter" "vercel_token" {
  name            = "/gourmise/vercel/token"
  with_decryption = true
}

provider "vercel" {
  api_token = data.aws_ssm_parameter.vercel_token.value
}
