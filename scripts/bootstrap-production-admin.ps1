Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

function ConvertFrom-SecurePrompt {
  param([Security.SecureString]$Value)

  $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($Value)
  try {
    [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
  } finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
  }
}

$projectRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
$environmentNames = @(
  "DATABASE_URL",
  "OTP_ENCRYPTION_KEY",
  "BOOTSTRAP_ADMIN_EMAIL",
  "BOOTSTRAP_ADMIN_PHONE",
  "BOOTSTRAP_ADMIN_PASSWORD"
)
$previousEnvironment = @{}
foreach ($name in $environmentNames) {
  $previousEnvironment[$name] = [Environment]::GetEnvironmentVariable($name, "Process")
}

Push-Location $projectRoot

try {
  $databaseUrl = ConvertFrom-SecurePrompt (Read-Host "Paste the Neon PostgreSQL URL (input hidden)" -AsSecureString)
  $otpKey = ConvertFrom-SecurePrompt (Read-Host "Paste the matching Vercel OTP_ENCRYPTION_KEY (input hidden)" -AsSecureString)

  if ($databaseUrl -notmatch "^postgres(?:ql)?://") {
    throw "The database URL must use the postgres:// or postgresql:// scheme."
  }
  if ($databaseUrl -match "@(localhost|127\.0\.0\.1|\[::1\])(?=[:/])") {
    throw "The database URL points to a local database; use the hosted Neon URL."
  }
  if ($otpKey -notmatch "^[a-fA-F0-9]{64}$") {
    throw "OTP_ENCRYPTION_KEY must be exactly 64 hexadecimal characters."
  }

  $adminEmail = Read-Host "Initial super-admin email"
  $adminPhone = Read-Host "Initial super-admin phone in E.164 format (for example +233...)"
  $adminPassword = ConvertFrom-SecurePrompt (Read-Host "Initial super-admin password (hidden)" -AsSecureString)

  Write-Host "This creates one Main Branch and one super-admin in the hosted database. No demo customers are seeded."
  if ((Read-Host "Type CREATE ADMIN to continue") -cne "CREATE ADMIN") {
    throw "Bootstrap cancelled."
  }

  $env:DATABASE_URL = $databaseUrl
  $env:OTP_ENCRYPTION_KEY = $otpKey
  $env:BOOTSTRAP_ADMIN_EMAIL = $adminEmail
  $env:BOOTSTRAP_ADMIN_PHONE = $adminPhone
  $env:BOOTSTRAP_ADMIN_PASSWORD = $adminPassword

  $tsxCommand = Join-Path $projectRoot "node_modules\.bin\tsx.cmd"
  if (-not (Test-Path -LiteralPath $tsxCommand)) {
    throw "Project dependencies are missing. Run pnpm install in the app directory, then retry."
  }

  & $tsxCommand "prisma/bootstrap-admin.ts"
  if ($LASTEXITCODE -ne 0) {
    throw "Super-admin bootstrap failed with exit code $LASTEXITCODE. Review the error above without sharing any secrets."
  }
} finally {
  foreach ($name in $environmentNames) {
    $previousValue = $previousEnvironment[$name]
    if ($null -eq $previousValue) {
      Remove-Item -Path "Env:$name" -ErrorAction SilentlyContinue
    } else {
      Set-Item -Path "Env:$name" -Value $previousValue
    }
  }
  $databaseUrl = $null
  $otpKey = $null
  $adminPassword = $null
  Pop-Location
}
