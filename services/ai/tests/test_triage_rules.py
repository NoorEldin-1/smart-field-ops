from app.rules.triage_rules import detect_language, triage_by_rules


def test_breaker_smoke_is_critical_electrical():
    r = triage_by_rules("DB-04 میں 32 ایمپیئر کا بریکر جل گیا ہے، دھواں", "ur")
    assert r.category == "ELECTRICAL" and r.priority == "CRITICAL"
    assert r.form.fields["panel_id"] == "DB-04"
    assert r.form.fields["power_shutdown_needed"] is True
    assert any("32a" in p.search.lower() for p in r.parts)
    assert any("lug" in p.search.lower() and p.quantity == 4 for p in r.parts)


def test_ac_dripping_is_hvac_not_plumbing():
    r = triage_by_rules("aircon tumutulo ang tubig sa server room", "tl")
    assert r.category == "HVAC" and r.priority == "CRITICAL"
    assert r.form.fields["impact"] == "server room critical"
    assert any("condensate" in p.search for p in r.parts)


def test_burst_pipe_flooding_is_critical_plumbing():
    r = triage_by_rules("انفجار ماسورة المياه الرئيسية وغرفة المضخات تغرق", "ar")
    assert r.category == "PLUMBING" and r.priority == "CRITICAL"
    assert r.form.fields["main_valve_shutoff"] is True
    assert any("clamp" in p.search for p in r.parts)


def test_rules_mark_source_and_lower_confidence():
    r = triage_by_rules("door handle loose", "en")
    assert r.source == "rules" and r.confidence <= 0.7
    assert r.category == "GENERAL"


def test_short_latin_words_do_not_match_inside_other_words():
    r = triage_by_rules("please replace the paint in this place", "en")
    assert r.category == "GENERAL" and r.priority == "LOW"


def test_lift_goes_to_general():
    r = triage_by_rules("people trapped in the lift on floor 3", "en")
    assert r.category == "GENERAL" and r.priority == "CRITICAL"


def test_detects_languages():
    assert detect_language("DB-04 میں بریکر جل گیا ہے") == "ur"
    assert detect_language("المكيف يقطر ماء") == "ar"
    assert detect_language("बिजली नहीं है") == "hi"
    assert detect_language("বাতি নষ্ট") == "bn"
    assert detect_language("tumutulo ang tubig sa aircon") == "tl"
    assert detect_language("the light is broken") == "en"
