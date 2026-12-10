# NikiBill Windows MSI & Setup Guide

## 1. Why Windows Shows "Windows protected your PC" / "Don't run"

When you double-click `nikibill-0.0.1.msi` (or `nikibill-0.0.1-setup.exe`), Windows Defender SmartScreen may display a blue popup saying **"Windows protected your PC"** with only a **"Don't run"** button.

This happens because the installer is **not yet signed with a paid Microsoft/CA Authenticode code-signing certificate** (Windows shows this warning for any new unsigned `.msi` / `.exe`).

### How to Install Safely Right Now

**Option A — Run via SmartScreen (GUI):**
1. Double-click `nikibill-0.0.1.msi`.
2. When **"Windows protected your PC"** appears, click **More info** (underlined text).
3. Click **Run anyway** at the bottom.
4. Follow the NikiBill Setup Wizard to complete installation.

**Option B — Unblock Downloaded File (if copied via Browser / WhatsApp / Email):**
1. Right-click `nikibill-0.0.1.msi` and select **Properties**.
2. At the bottom of the **General** tab, check **Unblock** and click **OK**.
   *(Or in PowerShell: `Unblock-File -Path .\nikibill-0.0.1.msi`)*
3. Double-click `nikibill-0.0.1.msi` to launch the setup wizard.

**Option C — Install via Windows Installer CLI:**
```powershell
msiexec /i "dist\nikibill-0.0.1.msi"
```

---

## 2. How to Remove the "Don't run" Warning Permanently

### For Your Own Shop / Internal PCs (Free Self-Signed Certificate)
1. **Generate a code-signing certificate (PowerShell as Administrator):**
   ```powershell
   $cert = New-SelfSignedCertificate -Type CodeSigningCert -Subject "CN=NikiBill ERP" -CertStoreLocation "Cert:\CurrentUser\My"
   $pwd = ConvertTo-SecureString -String "ChangeMe123!" -Force -AsPlainText
   Export-PfxCertificate -Cert $cert -FilePath "D:\Documents\nikibill\nikibill-cert.pfx" -Password $pwd
   ```
2. **Trust the certificate on each shop PC** (import `nikibill-cert.pfx` public `.cer` into **Trusted Root Certification Authorities** and **Trusted Publishers**).
3. **Build & sign the MSI/EXE:**
   ```powershell
   $env:CSC_LINK="D:\Documents\nikibill\nikibill-cert.pfx"
   $env:CSC_KEY_PASSWORD="ChangeMe123!"
   pnpm build:win
   ```

### For Public / Customer Distribution
- Sign the `.msi` and `.exe` using a commercial **Authenticode Code Signing Certificate** (OV/EV) or **Microsoft Azure Trusted Signing** (`CSC_LINK` / `WIN_CSC_LINK`) so Windows SmartScreen recognizes your publisher identity automatically.

---

## 3. Building the MSI Installer (`dist\nikibill-0.0.1.msi`)

```powershell
pnpm install
pnpm typecheck
pnpm build:win
```

Outputs are created in `dist\`:
- `dist\nikibill-0.0.1.msi` — Windows MSI Setup Wizard (creates Desktop & Start Menu shortcuts)
- `dist\nikibill-0.0.1-setup.exe` — NSIS Setup Installer
- `dist\win-unpacked\NikiBill.exe` — Portable unpacked application

---

## 4. First-Launch Setup Checklist

1. **System Requirements:** Windows 10 / 11 (64-bit), 4 GB+ RAM.
2. **Company & GST Setup:** Open **Settings → Firm Profile & Staff** to enter your Business Name, GSTIN, Home State (e.g., `33 - Tamil Nadu`), UPI ID, and Logo.
3. **Import Existing Items:** Go to **Utilities → Import / Export Items** and import your `Export Items.xlsx` spreadsheet.
4. **Printer & Cash Drawer:** Go to **Settings → Thermal & Regular Print** to select Regular A4 or Thermal (`58mm` / `68-80mm` / `88mm`), Tamil language printing, and optional COM-port Auto-Cut / Cash Drawer kick.
5. **Database & Backups:** Your local SQLite database is stored at:
   `%APPDATA%\nikibill\nikibill.db`
   Daily auto-backups are saved under `%APPDATA%\nikibill\auto-backups\`.
