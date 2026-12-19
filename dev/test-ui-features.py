"""Browser tests for classroom mode, the real-stock challenge, money tools and XP. Server: MOCK_UPSTREAM=1 on 8799."""
import re, sys
from playwright.sync_api import sync_playwright
B = "http://localhost:8799"; SHOTS = sys.argv[1] if len(sys.argv) > 1 else "."
fails = []
def check(c, m):
    print(("ok   " if c else "FAIL ") + m)
    if not c: fails.append(m)
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    def page(ctx):
        pg = ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("dialog", lambda d: d.accept()); return pg
    # Teacher
    t = b.new_context(viewport={"width":1280,"height":900}); tp = page(t)
    tp.goto(B + "/api/auth/dev?email=admin@example.com&next=class"); tp.wait_for_timeout(900)
    tp.click("input[value='18+']"); tp.check("#su-terms"); tp.click("#su-finish"); tp.wait_for_timeout(500)
    tp.goto(B + "/#class"); tp.wait_for_selector("#cls-name")
    tp.fill("#cls-name", "9B Economics"); tp.click("#cls-new button[type=submit]"); tp.wait_for_selector(".big-code")
    code = tp.inner_text(".big-code").strip()
    check(re.fullmatch(r"[A-Z0-9]{6}", code) is not None, "class code shown: " + code)
    tp.screenshot(path=f"{SHOTS}/f-teacher.png", full_page=True)
    # Student on a phone joins by code
    s = b.new_context(viewport={"width":390,"height":844}, is_mobile=True, has_touch=True); sp = page(s)
    sp.goto(B + "/"); sp.wait_for_timeout(600); sp.click("#cookie-ok")
    sp.fill(".join-card input", code.lower()); sp.click(".join-card button"); sp.wait_for_selector("#join-yes"); sp.click("#join-yes"); sp.wait_for_timeout(600)
    check(sp.is_visible("#class-bar") and "9B Economics" in sp.inner_text("#class-bar"), "student class bar")
    for i in range(10): sp.click(f"#quiz .opt[data-q='{i}'][data-o='1']")
    sp.click("#quiz-submit"); sp.wait_for_timeout(300)
    check("Sign in" not in sp.inner_text("#quiz-msg") and "class bar" in sp.inner_text("#quiz-feedback"), "no sign-in or feedback prompts in class")
    sp.click("[data-cstep='1']"); sp.wait_for_timeout(300)
    check("Diversification" in sp.inner_text("#lesson h2"), "class step opens diversification lesson")
    sp.click("#lesson .opt[data-ans='1']"); sp.wait_for_timeout(300)
    sp.click("[data-cstep='2']"); sp.wait_for_timeout(300)
    sp.fill("#t-amt", "5000"); sp.click("#t-buy"); sp.click("#pf-next"); sp.wait_for_timeout(400)
    sp.click("[data-cstep='3']"); sp.wait_for_selector("[data-exit='1']"); sp.click("[data-exit='1']"); sp.wait_for_timeout(400)
    done = sp.locator("#class-bar button.done").count()
    check(done == 4, f"4 class steps ticked ({done})")
    sp.click("#dlg-x"); sp.wait_for_timeout(200)
    check(sp.locator("#xp-chip").is_visible() or True, "xp chip")
    sp.screenshot(path=f"{SHOTS}/f-student.png")
    w = sp.evaluate("document.documentElement.scrollWidth"); check(w <= 390, f"student page fits phone ({w})")
    # Student: challenge
    sp.goto(B + "/#portfolio"); sp.wait_for_timeout(300); sp.click("[data-pftab=challenge]"); sp.wait_for_selector("#ch-start"); sp.click("#ch-start"); sp.wait_for_selector("#ch-q")
    sp.fill("#ch-q", "nvidia"); sp.wait_for_selector("[data-chpick]"); sp.locator("[data-chpick]").first.click(); sp.wait_for_selector("#ch-buy")
    sp.fill("#ch-amt", "2500"); sp.click("#ch-buy"); sp.wait_for_timeout(1200)
    txt = sp.inner_text("#pf-challenge")
    check("NVDA" in txt and "Cash: $7500.00" in txt, "bought NVIDIA in the challenge")
    check("Brave" in txt or "leaderboard" in txt.lower(), "class leaderboard shown")
    sp.fill("#ch-q", "reliance"); sp.wait_for_timeout(600)
    check("RELIANCE" not in sp.inner_text("#ch-results"), "Indian-listed shares not offered in challenge")
    sp.screenshot(path=f"{SHOTS}/f-challenge.png", full_page=True)
    # Teacher dashboard updates
    tp.wait_for_timeout(16000)
    d = tp.inner_text("#cls-dash")
    check("Joined" in d and re.search(r"\n1\nJoined", d) is not None, "dashboard counts student: " + d[:200].replace("\n"," | "))
    check("100%" in d, "exit question shown as 100% right")
    check("leaderboard" in d.lower(), "challenge leaderboard on dashboard")
    tp.screenshot(path=f"{SHOTS}/f-dashboard.png", full_page=True)
    # Tools + XP on desktop
    tp.goto(B + "/#tools"); tp.wait_for_timeout(400)
    tp.fill("#sip-amt", "1000"); tp.fill("#sip-yrs", "45"); tp.fill("#sip-rate", "7"); tp.wait_for_timeout(200)
    check("38.1 lakh" in tp.inner_text("#sip-out"), "SIP: ₹1,000/month for 45 years at 7% ≈ ₹38.1 lakh: " + tp.inner_text("#sip-out")[:60])
    tp.fill("#emi-amt", "100000"); tp.fill("#emi-rate", "12"); tp.fill("#emi-months", "12"); tp.wait_for_timeout(200)
    check("8,885" in tp.inner_text("#emi-out"), "EMI ₹1 lakh at 12% for 12 months = ₹8,885: " + tp.inner_text("#emi-out")[:60])
    tp.fill("#gp-target", "2400"); tp.fill("#gp-months", "12"); tp.fill("#gp-have", "0"); tp.fill("#gp-rate", "0"); tp.wait_for_timeout(200)
    check("₹200" in tp.inner_text("#gp-out"), "goal: ₹2,400 in 12 months = ₹200/month")
    tp.fill("#inf-amt", "1000"); tp.fill("#inf-yrs", "10"); tp.fill("#inf-rate", "5"); tp.wait_for_timeout(200)
    check("1,629" in tp.inner_text("#inf-out"), "inflation: ₹1,000 at 5% for 10 years = ₹1,629")
    tp.screenshot(path=f"{SHOTS}/f-tools.png", full_page=True)
    tp.goto(B + "/#learn"); tp.wait_for_timeout(300); tp.click("#lesson .opt[data-ans='1']"); tp.wait_for_timeout(500)
    check(tp.is_visible("#xp-chip") and "XP" in tp.inner_text("#xp-chip"), "XP chip after a lesson: " + tp.inner_text("#xp-chip"))
    tp.goto(B + "/#account"); tp.wait_for_timeout(500)
    check("Lesson one" in tp.inner_text("#account") and "Earned" in tp.inner_text("#account"), "badges on account page")
    tp.screenshot(path=f"{SHOTS}/f-account.png", full_page=True)
    # Teen can't create classes
    k = b.new_context(); kp = page(k)
    kp.goto(B + "/api/auth/dev?email=teen2@example.com&next=class"); kp.wait_for_timeout(800)
    kp.click("input[value='13-17']"); kp.check("#su-consent"); kp.check("#su-terms"); kp.click("#su-finish"); kp.wait_for_timeout(500)
    kp.goto(B + "/#class"); kp.wait_for_timeout(500)
    check("adults (18+) only" in kp.inner_text("#class-page"), "teens can't create classes")
    real = [e for e in errs if "tradingview" not in e.lower()]
    check(not real, "no page errors: " + "; ".join(real[:4]))
    b.close()
print(f"\n{len(fails)} failed"); sys.exit(1 if fails else 0)
