# Deploys the Kitab search service and the index job to Google Cloud Run.
# Run from the repo folder in PowerShell:   .\kitab\deploy.ps1
# Needs the Google Cloud CLI, signed in (gcloud auth login). Safe to run again:
# each run rebuilds the image and updates both.
param(
    [string]$Project = "hisab-1127d",
    [string]$Region = "us-east1",
    [string]$Origins = "https://hisab-tracker.vercel.app"
)
$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$image = "$Region-docker.pkg.dev/$Project/kitab/search:latest"
$sa = "kitab-runner@$Project.iam.gserviceaccount.com"

function Step($msg) { Write-Host "`n== $msg" -ForegroundColor Cyan }
# "Continue" inside these: Windows PowerShell 5.1 otherwise treats anything gcloud
# writes to stderr as a fatal error when output is redirected.
function Run {
    $ErrorActionPreference = "Continue"
    & gcloud @args
    if ($LASTEXITCODE -ne 0) { throw ("gcloud $args failed" -replace 'KITAB_SERVICE_KEY=[^,\s]+', 'KITAB_SERVICE_KEY=(hidden)') }
}
function Exists {
    $ErrorActionPreference = "Continue"
    & gcloud @args *> $null
    return ($LASTEXITCODE -eq 0)
}

Step "Using project $Project in $Region"
Run config set project $Project --quiet

Step "Turning on the Google Cloud services Kitab uses"
Run services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com firestore.googleapis.com storage.googleapis.com iam.googleapis.com

Step "Shared secret between Vercel and the search service"
$keyFile = Join-Path $here ".service-key"
if (-not (Test-Path $keyFile)) {
    $bytes = New-Object byte[] 36; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    [Convert]::ToBase64String($bytes).Replace("+", "-").Replace("/", "_") | Set-Content -NoNewline $keyFile
}
$key = (Get-Content $keyFile -Raw).Trim()

Step "Service account with only the access it needs"
$found = Exists iam service-accounts describe $sa
if (-not $found) { Run iam service-accounts create kitab-runner --display-name "Kitab search and index" }
foreach ($role in "roles/storage.objectAdmin", "roles/datastore.user", "roles/run.developer") {
    Run projects add-iam-policy-binding $Project --member "serviceAccount:$sa" --role $role --condition None --quiet *> $null
}
Run iam service-accounts add-iam-policy-binding $sa --member "serviceAccount:$sa" --role roles/iam.serviceAccountUser --quiet *> $null

Step "Image store"
$found = Exists artifacts repositories describe kitab --location $Region
if (-not $found) { Run artifacts repositories create kitab --repository-format docker --location $Region }

Step "Building the image in Google Cloud (10 to 20 minutes the first time)"
Run builds submit $here --tag $image --timeout 3600s

# 8 CPUs: with 2, a 4-volume book needs about 80 minutes. Billed per CPU-second,
# so finishing sooner costs about the same.
Step "Index job"
Run run jobs deploy kitab-index --image $image --region $Region --service-account $sa `
    --memory 16Gi --cpu 8 --task-timeout 10800 --max-retries 0 `
    --command python "--args=-m,kitab.service.index_book,kanz-raghibin"

# --no-cpu-throttling: the model and new books load in background threads, which
# get almost no CPU between requests otherwise. Still scales to zero when idle.
Step "Search service"
Run run deploy kitab-search --image $image --region $Region --service-account $sa `
    --memory 4Gi --cpu 2 --cpu-boost --no-cpu-throttling --min-instances 0 --max-instances 1 --concurrency 4 --timeout 120 `
    --allow-unauthenticated `
    --set-env-vars "KITAB_SERVICE_KEY=$key,KITAB_ALLOWED_ORIGINS=$Origins,KITAB_INDEX_JOB=projects/$Project/locations/$Region/jobs/kitab-index"

$url = (& gcloud run services describe kitab-search --region $Region --format "value(status.url)").Trim()
Step "Done"
Write-Host "Search service URL:  $url"
Write-Host "Add these on Vercel (Project > Settings > Environment Variables):"
Write-Host "  KITAB_SERVICE_URL = $url"
Write-Host "  KITAB_SERVICE_KEY = (the text in kitab\.service-key)"
