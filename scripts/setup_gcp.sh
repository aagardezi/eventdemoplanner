#!/bin/bash
set -e

# Load environment variables or accept command line arguments
PROJECT_ID="${PROJECT_ID:-}"
REGION="${REGION:-us-central1}"

# Usage helper
usage() {
  echo "Usage: $0 [project-id] [region]"
  echo "Or set environment variables PROJECT_ID and REGION."
  echo "Example: PROJECT_ID=my-gcp-project-123 REGION=us-central1 $0"
  exit 1
}

# Parse command line args if provided
if [ -n "$1" ]; then
  PROJECT_ID="$1"
fi
if [ -n "$2" ]; then
  REGION="$2"
fi

if [ -z "$PROJECT_ID" ]; then
  echo "Error: PROJECT_ID is not set."
  usage
fi

echo "========================================="
echo " Setting up GCP Project: ${PROJECT_ID}"
echo " Region: ${REGION}"
echo "========================================="

# 1. Enable Required APIs
echo "Enabling Google Cloud APIs..."
gcloud services enable \
  run.googleapis.com \
  firestore.googleapis.com \
  iap.googleapis.com \
  artifactregistry.googleapis.com \
  aiplatform.googleapis.com \
  --project="${PROJECT_ID}"

# 2. Get Project Number
PROJECT_NUMBER=$(gcloud projects describe "${PROJECT_ID}" --format="value(projectNumber)")
echo "Project Number resolved: ${PROJECT_NUMBER}"

# 3. Create Artifact Registry repository for Docker
echo "Creating Artifact Registry repository..."
gcloud artifacts repositories create event-demo-planner \
  --repository-format=docker \
  --location="${REGION}" \
  --description="Docker repository for Event Demo Planner" \
  --project="${PROJECT_ID}" || echo "Artifact repository already exists or creation bypassed."

# 4. Create Firestore database (default)
echo "Creating Firestore Database (default)..."
gcloud firestore databases create \
  --location="${REGION}" \
  --project="${PROJECT_ID}" || echo "Firestore database already exists or creation bypassed."

# 5. Create Custom Service Account for Cloud Run
SERVICE_ACCOUNT_NAME="demo-planner-runner"
SERVICE_ACCOUNT_EMAIL="${SERVICE_ACCOUNT_NAME}@${PROJECT_ID}.iam.gserviceaccount.com"

echo "Creating Custom Service Account for Cloud Run: ${SERVICE_ACCOUNT_EMAIL}..."
gcloud iam service-accounts create "${SERVICE_ACCOUNT_NAME}" \
  --display-name="Event Demo Planner Runner Service Account" \
  --project="${PROJECT_ID}" || echo "Service account already exists or creation bypassed."

# 6. Assign Required IAM Roles to the Runner Service Account
echo "Assigning IAM roles to Runner Service Account..."

# Firestore Access
echo "Granting Firestore User (roles/datastore.user)..."
gcloud projects add-iam-policy-binding "${PROJECT_ID}" \
  --member="serviceAccount:${SERVICE_ACCOUNT_EMAIL}" \
  --role="roles/datastore.user" \
  --quiet > /dev/null

# Vertex AI Access (for Gemini Calls)
echo "Granting Vertex AI User (roles/aiplatform.user)..."
gcloud projects add-iam-policy-binding "${PROJECT_ID}" \
  --member="serviceAccount:${SERVICE_ACCOUNT_EMAIL}" \
  --role="roles/aiplatform.user" \
  --quiet > /dev/null

# 7. Configure IAP Service Agent Invoker role
# The IAP service agent must be able to route requests to the admin Cloud Run service.
IAP_SERVICE_AGENT="serviceAccount:service-${PROJECT_NUMBER}@gcp-sa-iap.iam.gserviceaccount.com"
echo "Granting Cloud Run Invoker to IAP Service Agent: ${IAP_SERVICE_AGENT}..."
gcloud projects add-iam-policy-binding "${PROJECT_ID}" \
  --member="${IAP_SERVICE_AGENT}" \
  --role="roles/run.invoker" \
  --quiet > /dev/null

echo "========================================="
echo " GCP Project Setup Complete!"
echo " Next steps: Deploy using scripts/deploy.sh"
echo "========================================="
