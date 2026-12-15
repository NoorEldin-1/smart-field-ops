"""Rules diagnosis: bilingual words per fault pattern. Numbers come only from the facts."""

from typing import Any

T: dict[str, dict[str, Any]] = {
    "bearing_wear": {
        "en": "Vibration is past its limit while the motor current is normal. This is the typical sign of worn bearings.",
        "ar": "الاهتزاز تجاوز حده بينما تيار المحرك طبيعي، وهذه العلامة المعتادة لتآكل المحامل.",
        "steps_en": [
            "Listen to the bearing housing for grinding or knocking.",
            "Check bearing temperature with an infrared thermometer.",
            "Check shaft alignment and mounting bolts.",
            "Replace the bearings and regrease.",
        ],
        "steps_ar": [
            "استمع إلى مبيت المحامل بحثًا عن طحن أو طرق.",
            "افحص حرارة المحامل بمقياس حرارة بالأشعة تحت الحمراء.",
            "افحص محاذاة العمود ومسامير التثبيت.",
            "استبدل المحامل وأعد التشحيم.",
        ],
        "safety_en": "Lock out the machine before touching rotating parts.",
        "safety_ar": "اعزل الجهاز وأقفله قبل لمس الأجزاء الدوّارة.",
    },
    "low_refrigerant": {
        "en": "Supply temperature is rising while pressure or compressor current is falling. The unit is most likely short of refrigerant.",
        "ar": "حرارة الإمداد ترتفع بينما الضغط أو تيار الضاغط ينخفض، والأرجح أن الوحدة ينقصها غاز التبريد.",
        "steps_en": [
            "Read suction and discharge pressures with gauges.",
            "Search for oil stains and use leak detection on joints.",
            "Repair the leak before recharging.",
            "Recharge to the nameplate quantity and check superheat.",
        ],
        "steps_ar": [
            "اقرأ ضغطي السحب والطرد بالمقاييس.",
            "ابحث عن بقع الزيت واستخدم كاشف التسرب على الوصلات.",
            "أصلح التسرب قبل إعادة الشحن.",
            "أعد الشحن بالكمية المدونة على اللوحة وافحص التحميص الزائد.",
        ],
        "safety_en": "Wear gloves and eye protection when handling refrigerant.",
        "safety_ar": "ارتدِ القفازات ونظارات الحماية عند التعامل مع غاز التبريد.",
    },
    "condenser_fouling": {
        "en": "Discharge pressure and compressor current are both high. The condenser is probably dirty and not rejecting heat.",
        "ar": "ضغط الطرد وتيار الضاغط مرتفعان معًا، والأرجح أن المكثف متسخ ولا يطرد الحرارة.",
        "steps_en": [
            "Inspect the condenser coil for dirt and debris.",
            "Check condenser fans run.",
            "Clean the coil with coil cleaner and rinse.",
        ],
        "steps_ar": ["افحص ملف المكثف بحثًا عن الأوساخ.", "تأكد من عمل مراوح المكثف.", "نظّف الملف بالمنظف واشطفه."],
        "safety_en": "Isolate power to the condenser fans before cleaning.",
        "safety_ar": "افصل الكهرباء عن مراوح المكثف قبل التنظيف.",
    },
    "electrical_overload": {
        "en": "Motor current is above its limit with normal vibration. The likely cause is electrical: contacts, supply or overload.",
        "ar": "تيار المحرك فوق حده مع اهتزاز طبيعي، والسبب المرجح كهربائي: التلامسات أو التغذية أو الحمل الزائد.",
        "steps_en": [
            "Measure current on each phase.",
            "Check the contactor for burnt contacts.",
            "Check supply voltage balance.",
            "Tighten terminals.",
        ],
        "steps_ar": [
            "قِس التيار على كل طور.",
            "افحص الكونتاكتور بحثًا عن تلامسات محترقة.",
            "افحص توازن جهد التغذية.",
            "اربط الأطراف جيدًا.",
        ],
        "safety_en": "Only a qualified electrician works inside the panel; isolate and test before touching.",
        "safety_ar": "لا يعمل داخل اللوحة إلا كهربائي مؤهل؛ افصل واختبر قبل اللمس.",
    },
    "clogged_filter": {
        "en": "Pressure drop across the filter is high and airflow is low. The filters are clogged.",
        "ar": "فرق الضغط على الفلتر مرتفع وتدفق الهواء منخفض، والفلاتر مسدودة.",
        "steps_en": [
            "Stop the unit and open the filter section.",
            "Replace the filters.",
            "Check the pressure drop after restart.",
        ],
        "steps_ar": ["أوقف الوحدة وافتح قسم الفلاتر.", "استبدل الفلاتر.", "افحص فرق الضغط بعد إعادة التشغيل."],
        "safety_en": "Switch the fan off before opening the filter door.",
        "safety_ar": "أوقف المروحة قبل فتح باب الفلاتر.",
    },
    "belt_slip": {
        "en": "Fan current and airflow fell together. The fan belt is most likely slipping or worn.",
        "ar": "انخفض تيار المروحة وتدفق الهواء معًا، والأرجح أن سير المروحة ينزلق أو تآكل.",
        "steps_en": [
            "Check belt tension and wear.",
            "Check pulley alignment.",
            "Replace the belt and set the tension.",
        ],
        "steps_ar": ["افحص شد السير وتآكله.", "افحص محاذاة البكرات.", "استبدل السير واضبط الشد."],
        "safety_en": "Lock out the fan; never touch a moving belt.",
        "safety_ar": "اعزل المروحة وأقفلها؛ لا تلمس سيرًا متحركًا.",
    },
    "drain_blocked": {
        "en": "The drain pan level is rising. Condensate is not draining and may overflow near the servers.",
        "ar": "منسوب حوض التصريف يرتفع، والمياه المتكثفة لا تُصرَّف وقد تفيض قرب الخوادم.",
        "steps_en": [
            "Check the condensate pump runs.",
            "Clear the drain line.",
            "Treat the drain pan.",
            "Check the floor around the unit for water.",
        ],
        "steps_ar": [
            "تأكد من عمل مضخة التكثيف.",
            "نظّف خط التصريف.",
            "عالج حوض التصريف.",
            "افحص الأرضية حول الوحدة بحثًا عن مياه.",
        ],
        "safety_en": "Water near servers: keep it away from power and cables; tell the data-center team.",
        "safety_ar": "مياه قرب الخوادم: أبعدها عن الكهرباء والكابلات وأبلغ فريق مركز البيانات.",
    },
    "pump_seal_leak": {
        "en": "Discharge pressure and flow both dropped. The mechanical seal is probably leaking.",
        "ar": "انخفض ضغط الطرد والتدفق معًا، والأرجح أن مانع التسرب الميكانيكي يسرّب.",
        "steps_en": [
            "Look for water under the pump.",
            "Isolate the pump with its valves.",
            "Replace the mechanical seal.",
        ],
        "steps_ar": ["ابحث عن مياه أسفل المضخة.", "اعزل المضخة بصماماتها.", "استبدل مانع التسرب الميكانيكي."],
        "safety_en": "Isolate power and close the valves before opening the pump.",
        "safety_ar": "افصل الكهرباء وأغلق الصمامات قبل فتح المضخة.",
    },
    "leak_rope_wet": {
        "en": "The leak-detection rope is wet. There is water on the floor.",
        "ar": "حبل كشف التسرب مبلل، وهناك مياه على الأرض.",
        "steps_en": [
            "Find the source of the water.",
            "Shut the nearest valve if a pipe is leaking.",
            "Dry the rope and the floor.",
        ],
        "steps_ar": ["حدد مصدر المياه.", "أغلق أقرب صمام إذا كانت هناك ماسورة تسرّب.", "جفف الحبل والأرضية."],
        "safety_en": "Keep water away from electrical equipment.",
        "safety_ar": "أبعد المياه عن المعدات الكهربائية.",
    },
    "hidden_leak": {
        "en": "Water kept flowing through the night when nobody uses it. There is a hidden leak after the meter.",
        "ar": "استمر تدفق المياه طوال الليل دون استخدام، وهناك تسرب خفي بعد العداد.",
        "steps_en": [
            "Close all taps and read the meter.",
            "Check toilets, tanks and irrigation.",
            "Isolate zones one by one to find the leak.",
        ],
        "steps_ar": [
            "أغلق جميع الحنفيات واقرأ العداد.",
            "افحص المراحيض والخزانات والري.",
            "اعزل المناطق واحدة تلو الأخرى لتحديد التسرب.",
        ],
        "safety_en": "No special hazard.",
        "safety_ar": "لا يوجد خطر خاص.",
    },
    "running_off_hours": {
        "en": "Power stays high at night when the floor should be empty. Equipment is being left running.",
        "ar": "يبقى استهلاك الكهرباء مرتفعًا ليلًا والدور يفترض أن يكون فارغًا، وهناك معدات تُترك تعمل.",
        "steps_en": [
            "Walk the floor after hours.",
            "Check lighting and AC schedules.",
            "Check for equipment without timers.",
        ],
        "steps_ar": ["تجوّل في الدور بعد الدوام.", "افحص جداول الإضاءة والتكييف.", "ابحث عن معدات بلا مؤقتات."],
        "safety_en": "No special hazard.",
        "safety_ar": "لا يوجد خطر خاص.",
    },
}

GENERIC = {
    "en": "A reading is outside its usual range.",
    "ar": "إحدى القراءات خارج نطاقها المعتاد.",
    "steps_en": [
        "Check the machine on site and confirm the reading.",
        "Compare with the local gauge.",
        "Record what you found.",
    ],
    "steps_ar": ["افحص الجهاز في الموقع وتأكد من القراءة.", "قارن مع المقياس المحلي.", "سجّل ما وجدته."],
    "safety_en": "Isolate power before opening any panel.",
    "safety_ar": "افصل الكهرباء قبل فتح أي لوحة.",
}


def template_diagnosis(asset: dict, findings: list[dict], patterns: list[str]) -> dict:
    p = next((x for x in patterns if x in T), None)
    t = T.get(p, GENERIC) if p else GENERIC
    lead = findings[0]["titleEn"] if findings else ""
    return {
        "summaryEn": f"{asset.get('nameEn', '')} ({asset.get('tag', '')}): {lead}. {t['en']}".strip(),
        "summaryAr": f"{asset.get('nameAr', '')} ({asset.get('tag', '')}): {t['ar']}".strip(),
        "causes": [p] if p else [],
        "stepsEn": t["steps_en"][:5],
        "stepsAr": t["steps_ar"][:5],
        "safetyEn": t["safety_en"],
        "safetyAr": t["safety_ar"],
        "source": "rules",
    }
