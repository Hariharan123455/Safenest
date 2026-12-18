import json
import os
import sys
from datetime import datetime, timezone
from html import escape
from pathlib import Path

import openpyxl
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

REPO_ROOT = Path(__file__).resolve().parents[2]
JSON_DIR = REPO_ROOT / "Test Results" / "JSON"
EXCEL_DIR = REPO_ROOT / "Test Results" / "Excel"
HTML_DIR = REPO_ROOT / "Test Results" / "HTML"

EXCEL_DIR.mkdir(parents=True, exist_ok=True)
HTML_DIR.mkdir(parents=True, exist_ok=True)

NAVY_FILL = PatternFill("solid", fgColor="1E293B")
SUBHEADER_FILL = PatternFill("solid", fgColor="334155")
ALT_ROW_FILL = PatternFill("solid", fgColor="F8FAFC")
PASS_FILL = PatternFill("solid", fgColor="DCFCE7")
FAIL_FILL = PatternFill("solid", fgColor="FEE2E2")
BLOCKED_FILL = PatternFill("solid", fgColor="FEF3C7")
SKIPPED_FILL = PatternFill("solid", fgColor="E2E8F0")

HEADER_FONT = Font(name="Calibri", size=11, bold=True, color="FFFFFF")
TITLE_FONT = Font(name="Calibri", size=16, bold=True, color="0F172A")
SECTION_FONT = Font(name="Calibri", size=12, bold=True, color="1E293B")
BODY_FONT = Font(name="Calibri", size=10, color="0F172A")
PASS_FONT = Font(name="Calibri", size=10, bold=True, color="166534")
FAIL_FONT = Font(name="Calibri", size=10, bold=True, color="991B1B")
BLOCKED_FONT = Font(name="Calibri", size=10, bold=True, color="92400E")
SKIPPED_FONT = Font(name="Calibri", size=10, bold=True, color="334155")

THIN_BORDER = Border(
    left=Side(style="thin", color="CBD5E1"),
    right=Side(style="thin", color="CBD5E1"),
    top=Side(style="thin", color="CBD5E1"),
    bottom=Side(style="thin", color="CBD5E1"),
)


def load_json(path: Path, default):
    if path.exists():
        try:
            with open(path, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            return default
    return default


def style_status_cell(cell, status: str):
    s = (status or "").strip().lower()
    if s == "passed":
        cell.fill = PASS_FILL
        cell.font = PASS_FONT
    elif s == "failed":
        cell.fill = FAIL_FILL
        cell.font = FAIL_FONT
    elif s == "blocked":
        cell.fill = BLOCKED_FILL
        cell.font = BLOCKED_FONT
    elif s == "skipped":
        cell.fill = SKIPPED_FILL
        cell.font = SKIPPED_FONT


def write_table_sheet(wb, title: str, headers: list, rows: list, status_col_idx: int = None):
    ws = wb.create_sheet(title=title)
    ws.views.sheetView[0].showGridLines = True

    ws.append(headers)
    for col_idx in range(1, len(headers) + 1):
        c = ws.cell(row=1, column=col_idx)
        c.fill = NAVY_FILL
        c.font = HEADER_FONT
        c.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        c.border = THIN_BORDER
    ws.row_dimensions[1].height = 24
    ws.freeze_panes = "A2"

    for row_offset, row_vals in enumerate(rows, start=2):
        ws.append(row_vals)
        for col_idx in range(1, len(headers) + 1):
            cell = ws.cell(row=row_offset, column=col_idx)
            cell.font = BODY_FONT
            cell.border = THIN_BORDER
            cell.alignment = Alignment(vertical="top", wrap_text=True)
            if row_offset % 2 == 1:
                cell.fill = ALT_ROW_FILL
            if status_col_idx and col_idx == status_col_idx:
                style_status_cell(cell, str(cell.value or ""))
                cell.alignment = Alignment(horizontal="center", vertical="top")

    # Auto-size columns within sensible bounds
    for col_idx, h in enumerate(headers, start=1):
        max_len = len(str(h))
        for r in rows[:250]:
            if col_idx - 1 < len(r):
                max_len = max(max_len, min(65, len(str(r[col_idx - 1] or ""))))
        ws.column_dimensions[get_column_letter(col_idx)].width = max(12, min(58, max_len + 4))
    return ws


def collect_all_datasets():
    backend = load_json(JSON_DIR / "backend-test-results.json", {"results": []})
    selenium = load_json(JSON_DIR / "execution-results.json", {"results": [], "base_url": ""})
    appium = load_json(JSON_DIR / "appium-results.json", {"results": [], "environment": {}})
    perf = load_json(JSON_DIR / "api-and-performance-results.json", {})
    if not perf:
        perf = load_json(REPO_ROOT / "ci-reports" / "api-and-performance-results.json", {})
    security = load_json(JSON_DIR / "security-results.json", {"checks": [], "auditSummary": {}})
    deploy = load_json(JSON_DIR / "deployment-readiness.json", {"checks": []})

    backend_rows = backend.get("results", [])
    selenium_rows = selenium.get("results", [])
    appium_rows = appium.get("results", [])
    sec_checks = security.get("checks", [])
    deploy_checks = deploy.get("checks", [])

    missing_suites = []

    def check_present(path: Path, suite_id: str, suite_label: str, has_data: bool):
        if not path.exists():
            missing_suites.append((suite_id, suite_label, f"Missing result artifact: {path.name} (upstream job failed or did not produce output)"))
        elif not has_data:
            missing_suites.append((suite_id, suite_label, f"Empty result payload in {path.name}"))

    check_present(JSON_DIR / "backend-test-results.json", "MISS_BACKEND", "Unit / API / Functional / Validation Backend Suite", bool(backend_rows))
    check_present(JSON_DIR / "execution-results.json", "MISS_SELENIUM", "Web Selenium E2E Suite", bool(selenium_rows))
    check_present(JSON_DIR / "appium-results.json", "MISS_APPIUM", "Android Appium Suite", bool(appium_rows))
    perf_path = (
        JSON_DIR / "api-and-performance-results.json"
        if (JSON_DIR / "api-and-performance-results.json").exists()
        else REPO_ROOT / "ci-reports" / "api-and-performance-results.json"
    )
    check_present(perf_path, "MISS_PERF", "API Smoke & 100-VU Performance Benchmark", bool(perf.get("performance")))
    check_present(JSON_DIR / "security-results.json", "MISS_SECURITY", "Security & Dependency Audit Checks", bool(sec_checks))
    check_present(JSON_DIR / "deployment-readiness.json", "MISS_DEPLOY", "Deployment & Build Readiness Checks", bool(deploy_checks))

    # Normalize every executed/defined item into unified master format
    # Columns: [ID, Suite, Category, Module, Test Name, Priority, Status, Duration (ms), Details]
    master = []

    for mid, mlabel, mreason in missing_suites:
        master.append([
            mid,
            "Pipeline Collector",
            "Deployment Readiness",
            "Missing Test Artifacts",
            f"Verify {mlabel} results generated",
            "Critical",
            "Blocked",
            0,
            mreason,
        ])

    for r in appium_rows:
        master.append([
            r.get("test_id"),
            "Android Appium",
            r.get("category", "Appium Testing"),
            r.get("module", ""),
            r.get("test_name", ""),
            r.get("priority", "Medium"),
            r.get("status", "Blocked"),
            r.get("execution_time_ms", 0),
            r.get("actual_result", ""),
        ])

    for r in selenium_rows:
        master.append([
            r.get("test_id"),
            "Web Selenium",
            r.get("category", "Selenium Testing"),
            r.get("module", ""),
            r.get("test_name", ""),
            r.get("priority", "Medium"),
            r.get("status", "Failed"),
            r.get("execution_time_ms", 0),
            r.get("actual_result", ""),
        ])

    for r in backend_rows:
        master.append([
            r.get("test_id"),
            "Backend / Node",
            r.get("module", "Functional Testing"),
            r.get("module", ""),
            r.get("test_name", ""),
            r.get("priority", "Medium"),
            r.get("status", "Failed"),
            r.get("execution_time_ms", 0),
            r.get("actual_result", ""),
        ])

    for c in sec_checks:
        master.append([
            c.get("test_id"),
            "Security Scan",
            "Security Testing",
            c.get("module", "Security"),
            c.get("test_name", ""),
            c.get("priority", "High"),
            c.get("status", "Blocked"),
            0,
            c.get("actual_result", ""),
        ])

    for d in deploy_checks:
        master.append([
            d.get("test_id"),
            "Deployment Check",
            "Deployment Readiness",
            d.get("area", ""),
            d.get("check_name", ""),
            d.get("priority", "High"),
            d.get("status", "Blocked"),
            0,
            d.get("actual_result", ""),
        ])

    # Performance threshold records
    perf_rows = []
    if perf and perf.get("performance"):
        p = perf["performance"]
        lat = p.get("latencyMs", {})
        thr = p.get("thresholds", {})
        perf_rows = [
            ["PERF_001", "Load Runner", "Performance Testing", "Latency P95", f"P95 latency < {thr.get('p95Ms', 500)}ms ({p.get('concurrency')} VUs, {p.get('durationSec')}s)", "Critical", "Passed" if lat.get("p95", 9999) < thr.get("p95Ms", 500) else "Failed", lat.get("p95", 0), f"p95={lat.get('p95')}ms, avg={lat.get('avg')}ms, p99={lat.get('p99')}ms, max={lat.get('max')}ms"],
            ["PERF_002", "Load Runner", "Performance Testing", "Error Rate", f"Error rate < {thr.get('errorRate', 0.01) * 100:.2f}%", "Critical", "Passed" if p.get("errorRate", 1) < thr.get("errorRate", 0.01) else "Failed", 0, f"failed={p.get('failedRequests')}/{p.get('totalRequests')} ({p.get('errorRate', 0) * 100:.2f}%)"],
            ["PERF_003", "Load Runner", "Performance Testing", "Throughput", "Sustained concurrent API throughput > 100 req/sec", "High", "Passed" if p.get("rps", 0) > 100 else "Failed", 0, f"rps={p.get('rps')} req/sec across {', '.join(p.get('endpoints', []))}"],
        ]
        master.extend(perf_rows)

    return {
        "backend": backend,
        "selenium": selenium,
        "appium": appium,
        "perf": perf,
        "perf_rows": perf_rows,
        "security": security,
        "deploy": deploy,
        "missing_suites": missing_suites,
        "master": master,
    }


def build_excel_report(data: dict):
    master = data["master"]
    wb = openpyxl.Workbook()
    # Rename default sheet to Executive Dashboard
    dash = wb.active
    dash.title = "Executive Dashboard"
    dash.views.sheetView[0].showGridLines = True

    master_headers = ["Test ID", "Runner / Suite", "Category", "Module", "Test Case Name", "Priority", "Status", "Duration (ms)", "Actual Result / Evidence"]

    # Create all 12 sheets in exact requested order (Executive Dashboard first, then 11 detail tabs)
    write_table_sheet(wb, "Master Test Cases", master_headers, master, status_col_idx=7)

    # Sheet 3: Selenium Results
    selenium_rows = [
        [r["test_id"], r.get("category", "Selenium Testing"), r["module"], r["test_name"], r["priority"], r["status"], r["execution_time_ms"], r["actual_result"], r.get("screenshot", "")]
        for r in data["selenium"].get("results", [])
    ]
    write_table_sheet(
        wb,
        "Selenium Results",
        ["Test ID", "Category", "Module", "Browser E2E Check", "Priority", "Status", "Duration (ms)", "Actual Result", "Failure Screenshot"],
        selenium_rows,
        status_col_idx=6,
    )

    # Sheet 4: Appium Results
    appium_rows = [
        [r["test_id"], r["module"], r["category"], r["test_name"], r["priority"], r["source_file"], r["status"], r["actual_result"], r.get("screenshot", "")]
        for r in data["appium"].get("results", [])
    ]
    write_table_sheet(
        wb,
        "Appium Results",
        ["Test ID", "Feature Module", "Category", "Android Test Case", "Priority", "Source Screen", "Status", "Actual Result / Blocker Reason", "Failure Screenshot"],
        appium_rows,
        status_col_idx=7,
    )

    # Helper to filter Master rows into category sheets
    def category_rows(cat_name: str):
        return [row for row in master if row[2] == cat_name]

    # Sheet 5: UI-UX Results (Excel forbids '/' in sheet titles)
    write_table_sheet(wb, "UI-UX Results", master_headers, category_rows("UI/UX Testing"), status_col_idx=7)
    # Sheet 6: Functional Testing
    write_table_sheet(wb, "Functional Testing", master_headers, category_rows("Functional Testing"), status_col_idx=7)
    # Sheet 7: Unit Testing
    write_table_sheet(wb, "Unit Testing", master_headers, category_rows("Unit Testing"), status_col_idx=7)
    # Sheet 8: API Testing
    write_table_sheet(wb, "API Testing", master_headers, category_rows("API Testing"), status_col_idx=7)
    # Sheet 9: Validation Testing
    write_table_sheet(wb, "Validation Testing", master_headers, category_rows("Validation Testing"), status_col_idx=7)

    # Sheet 10: Performance Testing
    perf_summary = data["perf"].get("performance", {})
    lat = perf_summary.get("latencyMs", {})
    perf_table = []
    for row in data["perf_rows"]:
        perf_table.append(row)
    if perf_summary:
        perf_table.append([
            "PERF_METRICS",
            "Load Runner",
            "Performance Testing",
            "Latency Distribution",
            f"Min={lat.get('min')}ms | P50={lat.get('p50')}ms | Avg={lat.get('avg')}ms | P95={lat.get('p95')}ms | P99={lat.get('p99')}ms | Max={lat.get('max')}ms",
            "Info",
            "Passed" if data["perf"].get("overallPassed") else "Failed",
            lat.get("avg", 0),
            f"Target={perf_summary.get('baseOrigin')} | Total Requests={perf_summary.get('totalRequests')} | RPS={perf_summary.get('rps')}",
        ])
    write_table_sheet(wb, "Performance Testing", master_headers, perf_table, status_col_idx=7)

    # Sheet 11: Security Testing
    write_table_sheet(wb, "Security Testing", master_headers, category_rows("Security Testing"), status_col_idx=7)

    # Sheet 12: Deployment Readiness
    write_table_sheet(wb, "Deployment Readiness", master_headers, category_rows("Deployment Readiness"), status_col_idx=7)

    # Populate Executive Dashboard with live Excel formulas
    now_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
    dash["A1"] = "SafeNest — Final QA & CI/CD Executive Dashboard"
    dash["A1"].font = TITLE_FONT
    dash.merge_cells("A1:G1")
    dash["A2"] = f"Generated: {now_str} | Selenium Target: {data['selenium'].get('base_url', 'N/A')} | Repo: Hariharan123455/Safenest"
    dash["A2"].font = Font(name="Calibri", size=10, italic=True, color="475569")
    dash.merge_cells("A2:G2")

    # Overall KPI Summary (rows 4-5)
    last_master_row = max(2, len(master) + 1)
    kpi_headers = ["Total Cases", "Passed", "Failed", "Blocked", "Skipped", "Executed Pass %", "Overall Suite Coverage %"]
    kpi_formulas = [
        f"=COUNTA('Master Test Cases'!A2:A{last_master_row})",
        f"=COUNTIF('Master Test Cases'!G2:G{last_master_row},\"Passed\")",
        f"=COUNTIF('Master Test Cases'!G2:G{last_master_row},\"Failed\")",
        f"=COUNTIF('Master Test Cases'!G2:G{last_master_row},\"Blocked\")",
        f"=COUNTIF('Master Test Cases'!G2:G{last_master_row},\"Skipped\")",
        "=IF((B5+C5)>0, ROUND(B5/(B5+C5)*100, 2), 0)",
        "=IF(A5>0, ROUND((B5+C5)/A5*100, 2), 0)",
    ]
    for col_idx, (kh, kf) in enumerate(zip(kpi_headers, kpi_formulas), start=1):
        hc = dash.cell(row=4, column=col_idx, value=kh)
        hc.fill = NAVY_FILL
        hc.font = HEADER_FONT
        hc.alignment = Alignment(horizontal="center", vertical="center")
        hc.border = THIN_BORDER
        vc = dash.cell(row=5, column=col_idx, value=kf)
        vc.font = Font(name="Calibri", size=13, bold=True, color="0F172A")
        vc.alignment = Alignment(horizontal="center", vertical="center")
        vc.border = THIN_BORDER
        if kh == "Passed":
            vc.fill = PASS_FILL
        elif kh == "Failed":
            vc.fill = FAIL_FILL
        elif kh == "Blocked":
            vc.fill = BLOCKED_FILL
    dash.row_dimensions[4].height = 24
    dash.row_dimensions[5].height = 28

    # Category breakdown table (row 7 header, rows 8..17)
    dash["A7"] = "Category / Sheet Breakdown"
    dash["A7"].font = SECTION_FONT
    cat_headers = ["Worksheet / Category", "Total", "Passed", "Failed", "Blocked", "Skipped", "Executed Pass %"]
    for col_idx, h in enumerate(cat_headers, start=1):
        c = dash.cell(row=8, column=col_idx, value=h)
        c.fill = SUBHEADER_FILL
        c.font = HEADER_FONT
        c.alignment = Alignment(horizontal="center", vertical="center")
        c.border = THIN_BORDER
    dash.row_dimensions[8].height = 22

    categories = [
        ("Selenium Results", "Selenium Results", "F"),
        ("Appium Results", "Appium Results", "G"),
        ("UI-UX Results", "UI-UX Results", "G"),
        ("Functional Testing", "Functional Testing", "G"),
        ("Unit Testing", "Unit Testing", "G"),
        ("API Testing", "API Testing", "G"),
        ("Validation Testing", "Validation Testing", "G"),
        ("Performance Testing", "Performance Testing", "G"),
        ("Security Testing", "Security Testing", "G"),
        ("Deployment Readiness", "Deployment Readiness", "G"),
    ]
    for offset, (label, sheet_name, status_col) in enumerate(categories, start=9):
        sheet_max = max(2, wb[sheet_name].max_row)
        rng_id = f"'{sheet_name}'!A2:A{sheet_max}"
        rng_st = f"'{sheet_name}'!{status_col}2:{status_col}{sheet_max}"
        row_formulas = [
            label,
            f"=COUNTA({rng_id})",
            f"=COUNTIF({rng_st},\"Passed\")",
            f"=COUNTIF({rng_st},\"Failed\")",
            f"=COUNTIF({rng_st},\"Blocked\")",
            f"=COUNTIF({rng_st},\"Skipped\")",
            f"=IF((C{offset}+D{offset})>0, ROUND(C{offset}/(C{offset}+D{offset})*100, 2), 0)",
        ]
        for col_idx, val in enumerate(row_formulas, start=1):
            cell = dash.cell(row=offset, column=col_idx, value=val)
            cell.font = BODY_FONT
            cell.border = THIN_BORDER
            cell.alignment = Alignment(horizontal="left" if col_idx == 1 else "center", vertical="center")
            if offset % 2 == 1:
                cell.fill = ALT_ROW_FILL

    # Environment notes
    note_row = 20
    dash.cell(row=note_row, column=1, value="Execution Environment Notes").font = SECTION_FONT
    appium_env = data["appium"].get("environment", {})
    appium_note = (
        f"Android Appium: Ready on {', '.join(appium_env.get('devices', []))}"
        if appium_env.get("ready")
        else "Android Appium Blocked: " + "; ".join(appium_env.get("reasons", ["Unavailable"]))
    )
    dash.cell(row=note_row + 1, column=1, value=appium_note).font = BODY_FONT
    dash.cell(row=note_row + 2, column=1, value="Execution Mode: Local Expo Web Dist + Express Backend + Android Emulator APK (GitHub Pages disabled)").font = BODY_FONT
    missing = data.get("missing_suites", [])
    missing_note = (
        "Missing Result Files: " + ", ".join(m[1] for m in missing)
        if missing
        else "All expected suite JSON artifacts present."
    )
    dash.cell(row=note_row + 3, column=1, value=missing_note).font = FAIL_FONT if missing else BODY_FONT

    for col_idx, width in enumerate([30, 14, 14, 14, 14, 14, 24], start=1):
        dash.column_dimensions[get_column_letter(col_idx)].width = width

    report_path = EXCEL_DIR / "Automation_Test_Report.xlsx"
    wb.save(report_path)

    # Also keep Summary_Report.xlsx, Passed_Test_Cases.xlsx, Failed_Test_Cases.xlsx updated
    total = len(master)
    passed_rows = [r for r in master if r[6] == "Passed"]
    failed_rows = [r for r in master if r[6] == "Failed"]
    blocked_rows = [r for r in master if r[6] == "Blocked"]
    skipped_rows = [r for r in master if r[6] == "Skipped"]
    exec_count = len(passed_rows) + len(failed_rows)
    exec_pass_pct = round((len(passed_rows) / exec_count) * 100, 2) if exec_count else 0.0

    wb_sum = openpyxl.Workbook()
    ws_sum = wb_sum.active
    ws_sum.title = "Summary"
    for row in [
        ["Metric", "Value"],
        ["Total Test Cases", total],
        ["Passed", len(passed_rows)],
        ["Failed", len(failed_rows)],
        ["Blocked", len(blocked_rows)],
        ["Skipped", len(skipped_rows)],
        ["Executed Pass Rate (%)", exec_pass_pct],
    ]:
        ws_sum.append(row)
    wb_sum.save(EXCEL_DIR / "Summary_Report.xlsx")

    wb_pass = openpyxl.Workbook()
    wb_pass.remove(wb_pass.active)
    write_table_sheet(wb_pass, "Passed Tests", master_headers, passed_rows, status_col_idx=7)
    wb_pass.save(EXCEL_DIR / "Passed_Test_Cases.xlsx")

    wb_fail = openpyxl.Workbook()
    wb_fail.remove(wb_fail.active)
    write_table_sheet(wb_fail, "Failed & Blocked Tests", master_headers, failed_rows + blocked_rows, status_col_idx=7)
    wb_fail.save(EXCEL_DIR / "Failed_Test_Cases.xlsx")

    def write_focused_workbook(filename: str, sheet_title: str, headers: list, rows: list, st_idx: int):
        wb_f = openpyxl.Workbook()
        ws_f = wb_f.active
        ws_f.title = "Summary"
        p_cnt = sum(1 for r in rows if r[st_idx - 1] == "Passed")
        f_cnt = sum(1 for r in rows if r[st_idx - 1] == "Failed")
        b_cnt = sum(1 for r in rows if r[st_idx - 1] == "Blocked")
        s_cnt = sum(1 for r in rows if r[st_idx - 1] == "Skipped")
        pct = round((p_cnt / (p_cnt + f_cnt)) * 100, 2) if (p_cnt + f_cnt) else 0.0
        for srow in [
            ["Suite", sheet_title],
            ["Total Cases", len(rows)],
            ["Passed", p_cnt],
            ["Failed", f_cnt],
            ["Blocked", b_cnt],
            ["Skipped", s_cnt],
            ["Executed Pass Rate (%)", pct],
        ]:
            ws_f.append(srow)
        write_table_sheet(wb_f, sheet_title, headers, rows, status_col_idx=st_idx)
        wb_f.save(EXCEL_DIR / filename)

    write_focused_workbook(
        "Appium_Test_Report.xlsx",
        "Appium Results",
        ["Test ID", "Feature Module", "Category", "Android Test Case", "Priority", "Source Screen", "Status", "Actual Result / Blocker Reason", "Failure Screenshot"],
        appium_rows,
        st_idx=7,
    )
    write_focused_workbook(
        "Selenium_E2E_Test_Report.xlsx",
        "Selenium & E2E Results",
        ["Test ID", "Category", "Module", "Browser E2E Check", "Priority", "Status", "Duration (ms)", "Actual Result", "Failure Screenshot"],
        selenium_rows,
        st_idx=6,
    )
    write_focused_workbook(
        "Security_Test_Report.xlsx",
        "Security Testing",
        master_headers,
        category_rows("Security Testing"),
        st_idx=7,
    )

    return {
        "report_path": str(report_path),
        "total": total,
        "passed": len(passed_rows),
        "failed": len(failed_rows),
        "blocked": len(blocked_rows),
        "skipped": len(skipped_rows),
        "exec_pass_pct": exec_pass_pct,
    }


def build_html_reports(data: dict, stats: dict):
    master = data["master"]
    perf = data["perf"].get("performance", {})
    lat = perf.get("latencyMs", {})
    audit = data["security"].get("auditSummary", {})
    now_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")

    suites = [
        ("Web Selenium & E2E Suite (E2E_*)", [r for r in master if r[1] == "Web Selenium"]),
        ("Android Appium Suite (APP_*)", [r for r in master if r[1] == "Android Appium"]),
        ("Security Testing (BE_*, SEC_*, E2E_*)", [r for r in master if r[2] == "Security Testing"]),
        ("Unit Testing", [r for r in master if r[2] == "Unit Testing"]),
        ("API Testing", [r for r in master if r[2] == "API Testing"]),
        ("Functional Testing", [r for r in master if r[2] == "Functional Testing"]),
        ("Validation Testing", [r for r in master if r[2] == "Validation Testing"]),
        ("UI/UX Testing", [r for r in master if r[2] == "UI/UX Testing"]),
        ("Performance Testing", [r for r in master if r[2] == "Performance Testing"]),
        ("Deployment Readiness", [r for r in master if r[2] == "Deployment Readiness"]),
    ]

    suite_rows_html = ""
    for name, rows in suites:
        p = sum(1 for r in rows if r[6] == "Passed")
        f = sum(1 for r in rows if r[6] == "Failed")
        b = sum(1 for r in rows if r[6] == "Blocked")
        s = sum(1 for r in rows if r[6] == "Skipped")
        t = len(rows)
        rate = f"{(p / (p + f) * 100):.1f}%" if (p + f) > 0 else "N/A (Blocked)"
        suite_rows_html += (
            f"<tr><td>{escape(name)}</td><td>{t}</td><td class='p'>{p}</td>"
            f"<td class='f'>{f}</td><td class='b'>{b}</td><td class='s'>{s}</td><td>{rate}</td></tr>\n"
        )

    issues = [r for r in master if r[6] in ("Failed", "Blocked", "Skipped")]
    issues_html = ""
    if not issues:
        issues_html = "<p class='ok-note'>0 failed, blocked, or skipped checks.</p>"
    else:
        issue_rows = []
        # Group identical Appium blocker lines to keep failure details concise and readable, while listing every individual failure
        failures = [r for r in issues if r[6] == "Failed"]
        non_appium_other = [r for r in issues if r[6] != "Failed" and r[1] != "Android Appium"]
        appium_blocked = [r for r in issues if r[6] == "Blocked" and r[1] == "Android Appium"]
        appium_skipped = [r for r in issues if r[6] == "Skipped" and r[1] == "Android Appium"]
        for r in failures + non_appium_other:
            issue_rows.append(
                f"<tr><td><code>{escape(str(r[0]))}</code></td><td>{escape(str(r[1]))}</td>"
                f"<td>{escape(str(r[4]))}</td><td><span class='badge {escape(str(r[6]).lower())}'>{escape(str(r[6]))}</span></td>"
                f"<td>{escape(str(r[8]))}</td></tr>"
            )
        if appium_blocked:
            issue_rows.append(
                f"<tr><td><code>APP_001–APP_{len(appium_blocked):03d}</code></td><td>Android Appium ({len(appium_blocked)} cases)</td>"
                f"<td>Full Android Mobile Suite</td><td><span class='badge blocked'>Blocked</span></td>"
                f"<td>{escape(str(appium_blocked[0][8]))}</td></tr>"
            )
        if appium_skipped:
            skipped_ids = ", ".join(str(r[0]) for r in appium_skipped[:6]) + (f", ... (+{len(appium_skipped) - 6} more)" if len(appium_skipped) > 6 else "")
            issue_rows.append(
                f"<tr><td><code>{escape(skipped_ids)}</code></td><td>Android Appium ({len(appium_skipped)} cases)</td>"
                f"<td>Non-automated / hardware-gated mobile scenarios</td><td><span class='badge skipped'>Skipped</span></td>"
                f"<td>{escape(str(appium_skipped[0][8]))}</td></tr>"
            )
        issues_html = (
            "<table><thead><tr><th>ID</th><th>Suite</th><th>Test Case</th><th>Status</th><th>Details / Blocker Reason</th></tr></thead>"
            f"<tbody>{''.join(issue_rows)}</tbody></table>"
        )

    master_rows_html = "\n".join(
        f"<tr data-status='{escape(str(r[6]).lower())}'>"
        f"<td><code>{escape(str(r[0]))}</code></td>"
        f"<td>{escape(str(r[1]))}</td>"
        f"<td>{escape(str(r[2]))}</td>"
        f"<td>{escape(str(r[4]))}</td>"
        f"<td>{escape(str(r[5]))}</td>"
        f"<td><span class='badge {escape(str(r[6]).lower())}'>{escape(str(r[6]))}</span></td>"
        f"<td>{escape(str(r[7]))}</td>"
        f"<td>{escape(str(r[8]))}</td></tr>"
        for r in master
    )

    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>SafeNest — Automation &amp; CI/CD Test Execution Report</title>
  <style>
    :root {{ --bg:#0f172a; --card:#1e293b; --ink:#f8fafc; --muted:#94a3b8; --border:#334155; --green:#10b981; --red:#ef4444; --amber:#f59e0b; --slate:#64748b; }}
    * {{ box-sizing:border-box; }}
    body {{ margin:0; font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif; background:var(--bg); color:var(--ink); line-height:1.5; }}
    .wrap {{ max-width:1280px; margin:0 auto; padding:28px 20px 56px; }}
    h1 {{ margin:0 0 6px; font-size:26px; }}
    .meta {{ color:var(--muted); font-size:13px; margin-bottom:24px; }}
    .grid {{ display:grid; grid-template-columns:repeat(auto-fit,minmax(160px,1fr)); gap:14px; margin-bottom:24px; }}
    .card {{ background:var(--card); border:1px solid var(--border); border-radius:12px; padding:16px; }}
    .kpi-label {{ font-size:12px; color:var(--muted); text-transform:uppercase; letter-spacing:.05em; }}
    .kpi-val {{ font-size:28px; font-weight:700; margin-top:4px; }}
    .p {{ color:var(--green); font-weight:600; }}
    .f {{ color:var(--red); font-weight:600; }}
    .b {{ color:var(--amber); font-weight:600; }}
    .s {{ color:var(--muted); font-weight:600; }}
    section {{ background:var(--card); border:1px solid var(--border); border-radius:12px; padding:18px; margin-bottom:20px; overflow-x:auto; }}
    h2 {{ margin:0 0 12px; font-size:18px; }}
    table {{ width:100%; border-collapse:collapse; font-size:13px; }}
    th, td {{ text-align:left; padding:9px 10px; border-bottom:1px solid var(--border); vertical-align:top; }}
    th {{ color:var(--muted); font-weight:600; font-size:12px; text-transform:uppercase; }}
    .badge {{ display:inline-block; padding:2px 8px; border-radius:999px; font-size:11px; font-weight:700; }}
    .badge.passed {{ background:rgba(16,185,129,.18); color:#34d399; }}
    .badge.failed {{ background:rgba(239,68,68,.18); color:#f87171; }}
    .badge.blocked {{ background:rgba(245,158,11,.18); color:#fbbf24; }}
    .badge.skipped {{ background:rgba(100,116,139,.25); color:#cbd5e1; }}
    .filters {{ display:flex; gap:8px; flex-wrap:wrap; margin-bottom:12px; }}
    button.flt {{ background:#0f172a; color:var(--ink); border:1px solid var(--border); border-radius:8px; padding:6px 12px; cursor:pointer; font-size:12px; }}
    button.flt.active {{ border-color:var(--green); color:var(--green); }}
    code {{ font-family:ui-monospace,SFMono-Regular,Menlo,monospace; font-size:12px; }}
    .ok-note {{ color:#34d399; margin:0; }}
  </style>
</head>
<body>
  <div class="wrap">
    <h1>SafeNest — Final Test Execution &amp; Readiness Report</h1>
    <div class="meta">Generated: {escape(now_str)} • Selenium Target: <code>{escape(str(data['selenium'].get('base_url', 'N/A')))}</code> • Repository: <code>Hariharan123455/Safenest</code></div>

    <div class="grid">
      <div class="card"><div class="kpi-label">Total Cataloged</div><div class="kpi-val">{stats['total']}</div></div>
      <div class="card"><div class="kpi-label">Passed</div><div class="kpi-val p">{stats['passed']}</div></div>
      <div class="card"><div class="kpi-label">Failed</div><div class="kpi-val f">{stats['failed']}</div></div>
      <div class="card"><div class="kpi-label">Blocked</div><div class="kpi-val b">{stats['blocked']}</div></div>
      <div class="card"><div class="kpi-label">Skipped</div><div class="kpi-val s">{stats['skipped']}</div></div>
      <div class="card"><div class="kpi-label">Executed Pass Rate</div><div class="kpi-val p">{stats['exec_pass_pct']}%</div></div>
    </div>

    <section>
      <h2>Suite &amp; Category Summary</h2>
      <table>
        <thead><tr><th>Category</th><th>Total</th><th>Passed</th><th>Failed</th><th>Blocked</th><th>Skipped</th><th>Executed Pass %</th></tr></thead>
        <tbody>{suite_rows_html}</tbody>
      </table>
    </section>

    <section>
      <h2>Performance &amp; Security Snapshot</h2>
      <p><strong>Baseline Load Test:</strong> {perf.get('totalRequests', 0)} requests at {perf.get('concurrency', 0)} concurrent workers over {perf.get('durationSec', 0)}s • <strong>Throughput:</strong> {perf.get('rps', 0)} req/s • <strong>P95 Latency:</strong> {lat.get('p95', 'N/A')} ms • <strong>Avg:</strong> {lat.get('avg', 'N/A')} ms • <strong>Error Rate:</strong> {perf.get('errorRate', 0) * 100:.2f}%</p>
      <p><strong>npm audit Summary:</strong> Critical={audit.get('critical', 'N/A')}, High={audit.get('high', 'N/A')}, Moderate={audit.get('moderate', 'N/A')}, Low={audit.get('low', 'N/A')}</p>
    </section>

    <section>
      <h2>Failure, Blocked &amp; Skipped Details</h2>
      {issues_html}
    </section>

    <section>
      <h2>Detailed Test Execution Log ({stats['total']} Cases)</h2>
      <div class="filters">
        <button class="flt active" onclick="filterRows('all', this)">All ({stats['total']})</button>
        <button class="flt" onclick="filterRows('passed', this)">Passed ({stats['passed']})</button>
        <button class="flt" onclick="filterRows('failed', this)">Failed ({stats['failed']})</button>
        <button class="flt" onclick="filterRows('blocked', this)">Blocked ({stats['blocked']})</button>
        <button class="flt" onclick="filterRows('skipped', this)">Skipped ({stats['skipped']})</button>
      </div>
      <table>
        <thead><tr><th>ID</th><th>Suite</th><th>Category</th><th>Test Case</th><th>Priority</th><th>Status</th><th>ms</th><th>Details</th></tr></thead>
        <tbody id="master-body">{master_rows_html}</tbody>
      </table>
    </section>
  </div>
  <script>
    function filterRows(status, btn) {{
      document.querySelectorAll('button.flt').forEach(b => b.classList.remove('active'));
      if (btn) btn.classList.add('active');
      document.querySelectorAll('#master-body tr').forEach(tr => {{
        tr.style.display = (status === 'all' || tr.dataset.status === status) ? '' : 'none';
      }});
    }}
  </script>
</body>
</html>"""

    for fname in ("execution-report.html", "dashboard.html"):
        with open(HTML_DIR / fname, "w", encoding="utf-8") as f:
            f.write(html)


def main():
    data = collect_all_datasets()
    stats = build_excel_report(data)
    build_html_reports(data, stats)
    print(
        f"Generated reports: {stats['report_path']} | total={stats['total']}, "
        f"passed={stats['passed']}, failed={stats['failed']}, blocked={stats['blocked']}, "
        f"skipped={stats['skipped']}, executed_pass_rate={stats['exec_pass_pct']}%"
    )


if __name__ == "__main__":
    main()
