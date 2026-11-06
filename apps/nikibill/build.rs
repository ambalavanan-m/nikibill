fn main() {
    #[cfg(windows)]
    {
        let out_dir = std::env::var("OUT_DIR").unwrap();
        let res_path = std::path::Path::new(&out_dir).join("app.res");
        let rc_path = std::path::Path::new(&out_dir).join("app.rc");

        let manifest_dir = std::path::Path::new(env!("CARGO_MANIFEST_DIR"));
        let ico_path = manifest_dir
            .parent()
            .and_then(|p| p.parent())
            .unwrap_or(manifest_dir)
            .join("assets")
            .join("icon.ico");

        if ico_path.exists() {
            let escaped_ico = ico_path.to_str().unwrap().replace('\\', "\\\\");
            let rc_content = format!("1 ICON \"{}\"\n", escaped_ico);
            let _ = std::fs::write(&rc_path, rc_content);

            // Locate rc.exe in standard Windows Kits path or PATH
            let candidate_paths = [
                r"C:\Program Files (x86)\Windows Kits\10\bin\10.0.26100.0\x64\rc.exe",
                r"C:\Program Files (x86)\Windows Kits\10\bin\10.0.22621.0\x64\rc.exe",
                r"C:\Program Files (x86)\Windows Kits\10\bin\10.0.19041.0\x64\rc.exe",
            ];

            let rc_bin = candidate_paths
                .iter()
                .find(|p| std::path::Path::new(p).exists())
                .copied()
                .unwrap_or("rc.exe");

            let status = std::process::Command::new(rc_bin)
                .arg("/fo")
                .arg(&res_path)
                .arg(&rc_path)
                .status();

            if let Ok(s) = status {
                if s.success() {
                    println!("cargo:rustc-link-arg={}", res_path.display());
                }
            }
        }
    }
}
