#!/usr/bin/env python3
"""
DayZeroAI - Autonomous Codebase Scanner Agent
Scans the entire repository for:
- Architecture & Project Structure
- Security Vulnerabilities & Hardcoded Secrets
- FastAPI Routes & Frontend Integration
- Database Schema & RLS Policies
- Gemini AI SDK Usage & Configuration
- Dependency and Configuration Hygiene
"""

import os
import re
import sys
import json
import ast
from pathlib import Path
from typing import Dict, List, Any, Optional

WORKSPACE_ROOT = Path(__file__).resolve().parent

class CodebaseScannerAgent:
    def __init__(self, root_dir: Path = WORKSPACE_ROOT):
        self.root_dir = root_dir
        self.findings: List[Dict[str, Any]] = []
        self.stats = {
            "files_scanned": 0,
            "lines_of_code": 0,
            "file_types": {},
            "routes": [],
            "secrets_detected": 0,
        }

    def log_finding(self, severity: str, category: str, file_path: str, line_no: Optional[int], message: str, suggestion: str = ""):
        self.findings.append({
            "severity": severity,  # CRITICAL, HIGH, MEDIUM, LOW, INFO
            "category": category,
            "file": str(file_path),
            "line": line_no,
            "message": message,
            "suggestion": suggestion
        })

    def scan_file_tree(self):
        """Walk and index files, ignoring standard noise directories."""
        ignore_dirs = {".git", "node_modules", ".site-packages", "venv", ".venv", "__pycache__", "dist", "build"}
        files_to_scan = []

        for p in self.root_dir.rglob("*"):
            if any(part in ignore_dirs for part in p.parts):
                continue
            if p.is_file():
                files_to_scan.append(p)
                ext = p.suffix or p.name
                self.stats["file_types"][ext] = self.stats["file_types"].get(ext, 0) + 1

        self.stats["files_scanned"] = len(files_to_scan)
        return files_to_scan

    def scan_for_secrets(self, file_path: Path, content: str):
        """Scan for hardcoded API keys, JWTs, Supabase secrets, etc."""
        rel_path = file_path.relative_to(self.root_dir)

        # Allow .env files since they are meant to store local secrets
        if rel_path.name.startswith(".env") or "node_modules" in rel_path.parts:
            return

        patterns = [
            (r'sb_publishable_[A-Za-z0-9_-]{20,}', "Hardcoded Supabase Publishable/Anon Key", "HIGH"),
            (r'AIzaSy[A-Za-z0-9_-]{33}', "Hardcoded Google/Gemini API Key", "CRITICAL"),
            (r'(?i)(?:secret|password|api_key|service_role)\s*[:=]\s*["\']([^"\']{10,})["\']', "Potential Hardcoded Credential", "HIGH"),
            (r'https:\/\/[a-z0-9-]+\.supabase\.co', "Hardcoded Supabase Project URL", "MEDIUM")
        ]

        lines = content.splitlines()
        for idx, line in enumerate(lines, 1):
            # Exclude lines that only refer to process.env or os.environ
            if "process.env" in line or "os.environ" in line or "import.meta.env" in line:
                continue

            for pattern, desc, severity in patterns:
                match = re.search(pattern, line)
                if match:
                    # Filter out obvious templates/placeholders
                    matched_str = match.group(0)
                    if any(dummy in matched_str.lower() for dummy in ["your_", "placeholder", "example", "<", "xxxx"]):
                        continue

                    self.stats["secrets_detected"] += 1
                    self.log_finding(
                        severity=severity,
                        category="Security / Secrets",
                        file_path=str(rel_path),
                        line_no=idx,
                        message=f"{desc} detected: `{matched_str[:15]}...`",
                        suggestion="Extract this sensitive configuration into environment variables (.env / VITE_*)."
                    )

    def scan_fastapi_backend(self, file_path: Path):
        """Analyze FastAPI backend architecture in main.py."""
        rel_path = file_path.relative_to(self.root_dir)
        try:
            content = file_path.read_text(encoding="utf-8")
        except Exception:
            return

        # Check CORS
        if 'allow_origins=["*"]' in content and 'allow_credentials=True' in content:
            self.log_finding(
                severity="HIGH",
                category="Security / CORS",
                file_path=str(rel_path),
                line_no=content.splitlines().index(next(l for l in content.splitlines() if 'allow_origins=["*"]' in l)) + 1,
                message="CORS misconfiguration: `allow_origins=['*']` with `allow_credentials=True`.",
                suggestion="Specify explicit allowed frontend origins (e.g., http://localhost:5173, production domain) when allowing credentials."
            )

        # Parse AST for routes
        try:
            tree = ast.parse(content)
            for node in ast.walk(tree):
                if isinstance(node, ast.AsyncFunctionDef) or isinstance(node, ast.FunctionDef):
                    for decorator in node.decorator_list:
                        if isinstance(decorator, ast.Call) and isinstance(decorator.func, ast.Attribute):
                            if decorator.func.attr in {"get", "post", "put", "delete", "patch"}:
                                endpoint = decorator.args[0].value if decorator.args and isinstance(decorator.args[0], ast.Constant) else "dynamic"
                                self.stats["routes"].append(f"{decorator.func.attr.upper()} {endpoint} -> {node.name}()")
        except Exception as e:
            self.log_finding(
                severity="MEDIUM",
                category="Code Quality",
                file_path=str(rel_path),
                line_no=None,
                message=f"Failed to parse AST in {rel_path}: {e}"
            )

        # Check Gemini integration
        if "gemini-2.5-flash" in content:
            self.log_finding(
                severity="INFO",
                category="AI / LLM Integration",
                file_path=str(rel_path),
                line_no=None,
                message="Uses Google GenAI SDK with model 'gemini-2.5-flash'.",
                suggestion="Consider testing with gemini-2.5-pro or setting the model via an environment variable for runtime flexibility."
            )

    def scan_frontend(self, files: List[Path]):
        """Analyze Frontend configuration and React components."""
        frontend_dir = self.root_dir / "frontend"
        if not frontend_dir.exists():
            return

        supabase_client_path = frontend_dir / "src" / "supabaseClient.ts"
        if supabase_client_path.exists():
            client_content = supabase_client_path.read_text(encoding="utf-8")
            if "Hardcoding for the hackathon bypass" in client_content:
                self.log_finding(
                    severity="HIGH",
                    category="Configuration / Secrets",
                    file_path="frontend/src/supabaseClient.ts",
                    line_no=3,
                    message="Hardcoded Supabase credentials found in hackathon bypass comment.",
                    suggestion="Replace hardcoded URL and Anon key with `import.meta.env.VITE_SUPABASE_URL` and `import.meta.env.VITE_SUPABASE_ANON_KEY`."
                )

        # Check for out.txt compiler errors
        out_txt = frontend_dir / "out.txt"
        if out_txt.exists():
            out_content = out_txt.read_text(encoding="utf-8", errors="ignore")
            if "TS6133" in out_content:
                self.log_finding(
                    severity="LOW",
                    category="Frontend Build",
                    file_path="frontend/out.txt",
                    line_no=1,
                    message="Stale TypeScript compile error output detected in repository.",
                    suggestion="Clean up out.txt or add out.txt to .gitignore."
                )

    def scan_database_migrations(self, files: List[Path]):
        """Analyze Supabase migrations and RLS policies."""
        migrations_dir = self.root_dir / "supabase" / "migrations"
        if not migrations_dir.exists():
            return

        migration_files = list(migrations_dir.glob("*.sql"))
        has_rls_enable = False
        policies_found = []

        for mf in sorted(migration_files):
            sql = mf.read_text(encoding="utf-8")
            if "ENABLE ROW LEVEL SECURITY" in sql.upper():
                has_rls_enable = True
            for match in re.finditer(r'CREATE\s+POLICY\s+["\']?([^"\']+)["\']?', sql, re.IGNORECASE):
                policies_found.append((mf.name, match.group(1)))

        if has_rls_enable:
            # Check if INSERT policy exists
            all_sql = "\n".join(mf.read_text(encoding="utf-8") for mf in migration_files)
            if "FOR INSERT" not in all_sql.upper() and "FOR ALL" not in all_sql.upper():
                self.log_finding(
                    severity="MEDIUM",
                    category="Database / RLS",
                    file_path="supabase/migrations",
                    line_no=None,
                    message="RLS is enabled on `startup_ideas`, but only SELECT policy was declared.",
                    suggestion="Add an INSERT policy (e.g. `FOR INSERT WITH CHECK (auth.uid() = user_id)`) so authenticated clients can insert records without RLS permission errors."
                )

    def run(self) -> Dict[str, Any]:
        """Execute full scan."""
        files = self.scan_file_tree()

        for f in files:
            try:
                content = f.read_text(encoding="utf-8", errors="ignore")
                self.stats["lines_of_code"] += len(content.splitlines())
                self.scan_for_secrets(f, content)
            except Exception:
                continue

        backend_main = self.root_dir / "main.py"
        if backend_main.exists():
            self.scan_fastapi_backend(backend_main)

        self.scan_frontend(files)
        self.scan_database_migrations(files)

        return {
            "stats": self.stats,
            "findings": self.findings
        }

    def generate_markdown_report(self, results: Dict[str, Any]) -> str:
        """Format findings into a readable Markdown report."""
        stats = results["stats"]
        findings = results["findings"]

        severity_counts = {}
        for f in findings:
            sev = f["severity"]
            severity_counts[sev] = severity_counts.get(sev, 0) + 1

        md = []
        md.append("# 🛡️ DayZeroAI - Automated Codebase Scan Report\n")
        md.append("## 📊 Summary Statistics\n")
        md.append(f"- **Total Files Scanned:** {stats['files_scanned']}")
        md.append(f"- **Total Lines of Code:** {stats['lines_of_code']}")
        md.append(f"- **Critical Findings:** {severity_counts.get('CRITICAL', 0)}")
        md.append(f"- **High Findings:** {severity_counts.get('HIGH', 0)}")
        md.append(f"- **Medium Findings:** {severity_counts.get('MEDIUM', 0)}")
        md.append(f"- **Low/Info Findings:** {severity_counts.get('LOW', 0) + severity_counts.get('INFO', 0)}\n")

        md.append("### 🔌 Detected Backend API Routes\n")
        for r in stats["routes"]:
            md.append(f"- `{r}`")
        md.append("")

        md.append("## 🔍 Detailed Findings & Recommendations\n")
        if not findings:
            md.append("No critical issues detected.")
        else:
            for idx, item in enumerate(findings, 1):
                icon = {
                    "CRITICAL": "🔴",
                    "HIGH": "🟠",
                    "MEDIUM": "🟡",
                    "LOW": "🔵",
                    "INFO": "⚪"
                }.get(item["severity"], "⚪")

                line_str = f":{item['line']}" if item["line"] else ""
                md.append(f"### {icon} [{item['severity']}] {item['category']} - `{item['file']}{line_str}`")
                md.append(f"**Issue:** {item['message']}")
                if item["suggestion"]:
                    md.append(f"**Recommendation:** {item['suggestion']}")
                md.append("")

        return "\n".join(md)

if __name__ == "__main__":
    scanner = CodebaseScannerAgent()
    print("🚀 Running Codebase Scanner Agent on DayZeroAI...")
    results = scanner.run()
    report_md = scanner.generate_markdown_report(results)

    report_path = WORKSPACE_ROOT / "CODEBASE_SCAN_REPORT.md"
    report_path.write_text(report_md, encoding="utf-8")
    print(f"✅ Scan completed! Report generated at: {report_path}")
    print("\n" + report_md)

