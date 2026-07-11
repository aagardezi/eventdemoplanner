#!/bin/bash
set -e

# Load environment variables or accept command line arguments
PROJECT_ID="${PROJECT_ID:-}"
REGION="${REGION:-us-central1}"
IMAGE_TAG="${IMAGE_TAG:-latest}"
RUNNER_SA="${RUNNER_SA:-demo-planner-runner}"

# Usage helper
usage() {
  echo "Usage: $0 [project-id] [region] [image-tag]"
  echo "Or set environment variables PROJECT_ID, REGION, and IMAGE_TAG."
  echo "Example: PROJECT_ID=my-gcp-project-123 REGION=us-central1 IMAGE_TAG=v1.0 $0"
  exit 1
}

# Parse command line args if provided
if [ -n "$1" ]; then
  PROJECT_ID="$1"
fi
if [ -n "$2" ]; then
  REGION="$2"
fi
if [ -n "$3" ]; then
  IMAGE_TAG="$3"
fi

if [ -z "$PROJECT_ID" ]; then
  echo "Error: PROJECT_ID is not set."
  usage
fi

REPO_URL="${REGION}-docker.pkg.dev/${PROJECT_ID}/event-demo-planner/app:${IMAGE_TAG}"

echo "========================================="
echo " Building & Deploying Event Demo Planner"
echo " Project: ${PROJECT_ID}"
echo " Region: ${REGION}"
echo " Image Tag: ${IMAGE_TAG}"
echo " Image Path: ${REPO_URL}"
echo "========================================="

# 1. Update local dependencies and lockfile
echo "Verifying local dependencies and updating yarn.lock..."
corepack yarn install --frozen-lockfile || (echo "Yarn lockfile needs update. Re-running yarn install..." && corepack yarn install)

# 2. Build and push container to Google Artifact Registry
echo "Submitting Docker build to Cloud Build..."
gcloud builds submit \
  --tag="${REPO_URL}" \
  --project="${PROJECT_ID}" \
  --timeout=15m

# 3. Deploy the Public Cloud Run service
echo "Deploying Public Cloud Run service (demo-planner-public)..."
gcloud run deploy demo-planner-public \
  --image="${REPO_URL}" \
  --platform=managed \
  --region="${REGION}" \
  --service-account="${RUNNER_SA}@${PROJECT_ID}.iam.gserviceaccount.com" \
  --set-env-vars=APP_MODE=public,FIREBASE_PROJECT_ID=${PROJECT_ID},GOOGLE_CLOUD_PROJECT=${PROJECT_ID} \
  --project="${PROJECT_ID}" \
  --quiet

# 4. Deploy the Admin Cloud Run service with IAP enabled
echo "Deploying IAP-enabled Admin Cloud Run service (demo-planner-admin)..."
gcloud beta run deploy demo-planner-admin \
  --image="${REPO_URL}" \
  --platform=managed \
  --region="${REGION}" \
  --iap \
  --service-account="${RUNNER_SA}@${PROJECT_ID}.iam.gserviceaccount.com" \
  --set-env-vars=APP_MODE=admin,FIREBASE_PROJECT_ID=${PROJECT_ID},GOOGLE_CLOUD_PROJECT=${PROJECT_ID} \
  --project="${PROJECT_ID}" \
  --quiet

echo "========================================="
echo " Deployment Complete!"
echo ""
echo "Public Service URL: https://demo-planner-public-[project-number].[region].run.app"
echo "Admin Service URL: https://demo-planner-admin-[project-number].[region].run.app"
echo ""
echo "Note: If you need to make the public page accessible, you may need to grant roles/run.invoker to allUsers:"
echo "  gcloud beta run services add-iam-policy-binding demo-planner-public \\"
echo "    --region=${REGION} \\"
echo "    --member=allUsers \\"
echo "    --role=roles/run.invoker \\"
echo "    --project=${PROJECT_ID}"
echo "========================================="
