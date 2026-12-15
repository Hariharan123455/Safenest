CATEGORIES = [
    ("Authentication", 40, "Critical"),
    ("Authorization", 40, "Critical"),
    ("Navigation", 30, "High"),
    ("UI Validation", 50, "Medium"),
    ("Forms", 50, "High"),
    ("CRUD Operations", 50, "Critical"),
    ("Input Validation", 40, "High"),
    ("Error Handling", 20, "High"),
    ("Session Management", 20, "Critical"),
    ("File Upload", 20, "Medium"),
    ("Accessibility", 20, "Medium"),
    ("Responsive Design", 20, "Medium"),
    ("Performance Smoke Tests", 20, "High"),
    ("Regression", 50, "High"),
]

def generate_test_cases():
    cases = []
    idx = 1
    for module, count, priority in CATEGORIES:
        for i in range(1, count + 1):
            cases.append({
                "test_id": f"TC_{idx:03d}",
                "module": module,
                "test_name": f"{module} - Scenario {i:02d}",
                "priority": priority,
                "preconditions": "Live GitHub Pages deployment is reachable via BASE_URL",
                "steps": f"1. Open BASE_URL\n2. Execute {module} check #{i}\n3. Assert expected DOM/HTTP state",
                "expected_result": f"{module} scenario #{i} completes without console or HTTP errors",
            })
            idx += 1
    return cases
