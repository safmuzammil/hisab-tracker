# Builds the search index for one book on Cloud Run (your PC can be off once it starts).
#   .\kitab\index-book.ps1 kanz-raghibin
# The book must be in kitab\books.yaml or added in the Kitab admin panel.
param([Parameter(Mandatory = $true)][string]$BookId, [string]$Region = "us-east1")
$ErrorActionPreference = "Stop"
& gcloud run jobs execute kitab-index --region $Region "--args=-m,kitab.service.index_book,$BookId" --wait
if ($LASTEXITCODE -ne 0) { throw "Indexing $BookId failed. See the job logs in Google Cloud console > Cloud Run > Jobs." }
Write-Host "Indexed $BookId. The search service picks it up within 2 minutes."
