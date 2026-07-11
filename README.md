# Event Demo Planner

An interactive web application that facilitates collaborative demo planning sessions. Participants submit text-based ideas, which are automatically grouped into logical categories using Gemini. The event facilitator can review groupings, generate detailed coding proposals (such as prompts for AI-driven development tools like Antigravity), and transition the event into a live voting phase where participants select their preferred demo track.

---

## Architecture & Concept

The application is built with **Next.js (App Router)** and **Tailwind CSS**, using **Cloud Firestore** for real-time state synchronization, and **Gemini (Vertex AI)** for intelligent idea classification and consolidation.

It is designed to run in two distinct execution modes determined by the `APP_MODE` environment variable at runtime:

*   **Public Mode (`APP_MODE=public`)**: Displays the participant interface (`/e/[eventCode]`), allowing users to submit ideas and vote on categories. Access to the admin dashboard and administration API endpoints is strictly blocked.
*   **Admin Mode (`APP_MODE=admin`)**: Provides access to the event administration panel (`/admin` and `/admin/events/[eventId]`), allowing hosts to create events, edit categories, run Gemini grouping/consolidation, and display a join QR code. Secure access to this mode is enforced using GCP **Identity-Aware Proxy (IAP)**.

Both modes are compiled into a **single Docker container image** and deployed as two separate Cloud Run services sharing the same database.

```mermaid
graph TD
    ClientPublic[Participant Browser] -->|Public Access| CR_Public(Cloud Run: demo-planner-public)
    ClientAdmin[Facilitator Browser] -->|Secure Admin Login| IAP(Identity-Aware Proxy)
    IAP --> CR_Admin(Cloud Run: demo-planner-admin)
    CR_Public -.-> FS[(Cloud Firestore)]
    CR_Admin -.-> FS[(Cloud Firestore)]
    CR_Admin -->|Vertex AI SDK| Gemini[Gemini-3.5-Flash API]
```

---

## Prerequisites & Google Cloud Setup

Before deploying, ensure you have a Google Cloud Project with billing enabled and the Google Cloud CLI (`gcloud`) installed and authenticated.

### 1. APIs to Enable
The application requires the following Google Cloud APIs:
*   `run.googleapis.com` (Cloud Run)
*   `firestore.googleapis.com` (Cloud Firestore)
*   `iap.googleapis.com` (Identity-Aware Proxy)
*   `artifactregistry.googleapis.com` (Artifact Registry for container hosting)
*   `aiplatform.googleapis.com` (Vertex AI for Gemini API access)

### 2. Service Account Permissions
The runtime service account assigned to the Cloud Run containers requires the following roles:
*   **Cloud Datastore User** (`roles/datastore.user`): To read and write to Firestore.
*   **Vertex AI User** (`roles/aiplatform.user`): To query the Gemini models.

Additionally, to route secure requests to the admin Cloud Run service, the **IAP Service Agent** (`service-[PROJECT_NUMBER]@gcp-sa-iap.iam.gserviceaccount.com`) must be granted the **Cloud Run Invoker** (`roles/run.invoker`) role.

---

## Option A: Automated GCP Setup & Deployment (Recommended)

Helper scripts are provided in the `/scripts` directory to automate the project setup and container deployment.

### Step 1: Set Environment Variables
Export the target configuration variables in your shell terminal:
```bash
export PROJECT_ID="YOUR_GCP_PROJECT_ID"
export REGION="YOUR_REGION" # e.g., us-central1
```

### Step 2: Initialize GCP Project Resources
Run the initialization script. This will enable APIs, create the Firestore database, initialize the Artifact Registry, create a custom service account, and assign the required IAM permissions:
```bash
./scripts/setup_gcp.sh
```

### Step 3: Compile and Deploy Container
Run the deployment script to compile code, package it into a Docker image via Cloud Build, and deploy the public and admin Cloud Run services:
```bash
./scripts/deploy.sh
```

---

## Option B: Infrastructure Management via Terraform

Alternatively, you can manage and deploy the infrastructure using the configuration files in the `/terraform` directory.

1.  Initialize Terraform:
    ```bash
    cd terraform
    terraform init
    ```
2.  Create a `terraform.tfvars` file to define variables:
    ```hcl
    project_id   = "YOUR_GCP_PROJECT_ID"
    region       = "YOUR_REGION"
    image_tag    = "latest"
    admin_users  = ["facilitator@yourdomain.com"] # Users allowed to access the admin page via IAP
    ```
3.  Deploy the infrastructure:
    ```bash
    terraform apply
    ```

---

## Post-Deployment Actions

### 1. Granting Public Access (Workaround for Domain Restricted Sharing)
If your organization restricts public IAM bindings (DRS is active), running `add-iam-policy-binding` with `allUsers` on Cloud Run will fail. To bypass this temporarily:
1.  Temporarily disable or override the Organization Policy for Domain Restricted Sharing (`constraints/iam.allowedPolicyMemberDomains`) at the Organization/Folder level to allow all domains (`allowAll: true`).
2.  Bind the public Cloud Run invoker role:
    ```bash
    gcloud beta run services add-iam-policy-binding demo-planner-public \
      --region="YOUR_REGION" \
      --member="allUsers" \
      --role="roles/run.invoker" \
      --project="YOUR_GCP_PROJECT_ID"
    ```
3.  Revert the Organization Policy back to its original restricted settings. The existing binding will persist and remain active.

### 2. Configure IAP Consent Screen
For the Admin portal to work securely via Identity-Aware Proxy:
1.  Go to the Google Cloud Console and navigate to **Security > Identity-Aware Proxy**.
2.  Configure the **OAuth consent screen** if prompted. Select **Internal** or **External** depending on your target facilitator audience.
3.  Enable IAP for the `demo-planner-admin` Cloud Run service.
4.  Add authorized users by granting them the **IAP-secured Web App User** (`roles/iap.httpsResourceAccessor`) role.

---

## Local Development

To run the application locally for development:

1.  **Configure Environment**:
    Set the following environment variables in a local `.env.local` file at the root:
    ```env
    # Mode: 'admin' or 'public'
    APP_MODE=admin 
    
    # Target GCP Project containing Firestore and Vertex AI
    FIREBASE_PROJECT_ID=YOUR_GCP_PROJECT_ID
    GOOGLE_CLOUD_PROJECT=YOUR_GCP_PROJECT_ID
    ```
2.  **Authenticate Local gcloud CLI**:
    Ensure your local credentials can access the target GCP project resources (Firestore & Gemini API):
    ```bash
    gcloud auth application-default login
    ```
3.  **Install & Start Server**:
    ```bash
    corepack yarn install
    corepack yarn dev
    ```
    Open [http://localhost:3000](http://localhost:3000) to view the application.
