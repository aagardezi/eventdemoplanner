variable "project_id" {
  type        = string
  description = "The GCP Project ID"
}

variable "region" {
  type        = string
  default     = "us-central1"
  description = "The region to deploy resources to"
}

variable "image_tag" {
  type        = string
  default     = "latest"
  description = "The Docker image tag to deploy"
}

variable "admin_users" {
  type        = list(string)
  default     = []
  description = "List of user emails to grant admin access via IAP"
}
