terraform {
  required_version = ">= 1.3.0"
  required_providers {
    google = {
      source  = "hashicorp/google"
      version = ">= 5.0.0"
    }
  }
}

provider "google" {
  project = var.project_id
  region  = var.region
}

# Enable Services
resource "google_project_service" "services" {
  for_each = toset([
    "run.googleapis.com",
    "firestore.googleapis.com",
    "iap.googleapis.com",
    "artifactregistry.googleapis.com",
  ])
  service            = each.key
  disable_on_destroy = false
}

# Artifact Registry
resource "google_artifact_registry_repository" "repo" {
  depends_on    = [google_project_service.services]
  location      = var.region
  repository_id = "event-demo-planner"
  description   = "Docker repository for Event Demo Planner"
  format        = "DOCKER"
}

# Firestore Database
resource "google_firestore_database" "default" {
  depends_on  = [google_project_service.services]
  project     = var.project_id
  name        = "(default)"
  location_id = var.region
  type        = "FIRESTORE_ONLY"
}

# Get project details (for project number)
data "google_project" "project" {}

# Cloud Run: Public
resource "google_cloud_run_v2_service" "public" {
  depends_on = [google_artifact_registry_repository.repo]
  name       = "demo-planner-public"
  location   = var.region

  template {
    containers {
      image = "${var.region}-docker.pkg.dev/${var.project_id}/${google_artifact_registry_repository.repo.repository_id}/app:${var.image_tag}"
      env {
        name  = "APP_MODE"
        value = "public"
      }
      env {
        name  = "FIREBASE_PROJECT_ID"
        value = var.project_id
      }
    }
  }
}

# Allow public access to Public Service
resource "google_cloud_run_v2_service_iam_member" "public_invoker" {
  location = google_cloud_run_v2_service.public.location
  name     = google_cloud_run_v2_service.public.name
  role     = "roles/run.invoker"
  member   = "allUsers"
}

# Cloud Run: Admin
resource "google_cloud_run_v2_service" "admin" {
  depends_on   = [google_artifact_registry_repository.repo]
  name         = "demo-planner-admin"
  location     = var.region
  launch_stage = "BETA"
  iap_enabled  = true

  template {
    containers {
      image = "${var.region}-docker.pkg.dev/${var.project_id}/${google_artifact_registry_repository.repo.repository_id}/app:${var.image_tag}"
      env {
        name  = "APP_MODE"
        value = "admin"
      }
      env {
        name  = "FIREBASE_PROJECT_ID"
        value = var.project_id
      }
    }
  }
}

# Allow IAP to invoke Admin Service
resource "google_cloud_run_v2_service_iam_member" "admin_iap_invoker" {
  location = google_cloud_run_v2_service.admin.location
  name     = google_cloud_run_v2_service.admin.name
  role     = "roles/run.invoker"
  member   = "serviceAccount:service-${data.google_project.project.number}@gcp-sa-iap.iam.gserviceaccount.com"
}

# Grant Admin access to users via IAP
resource "google_iap_web_cloud_run_service_iam_member" "admin_users" {
  for_each               = toset(var.admin_users)
  project                = var.project_id
  location               = google_cloud_run_v2_service.admin.location
  cloud_run_service_name = google_cloud_run_v2_service.admin.name
  role                   = "roles/iap.httpsResourceAccessor"
  member                 = "user:${each.value}"
}
