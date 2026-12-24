#!/usr/bin/env python3
"""
Export the proposed seed data to an Excel workbook for the manager to revise
before we load it into Supabase.

One sheet per entity. Every row has a `status` column (keep / change / remove
/ add) and a `notes` column for the manager to write corrections. The first
sheet ("README") explains how to revise.

Sources:
  - Lookup data (departments, roles, places, event codes) — from this script
    (mirrors supabase/seed.sql + supabase/design-notes.md §2).
  - People, buses, rosters, visitor book, vehicle book, agency workers —
    hand-typed in apps/gate/app.js lines 99–158 and 106. Copied here verbatim.

Run:
    python3 scripts/export_seed_for_review.py

Output:
    supabase/seed-review/seed-for-review.xlsx
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

try:
    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Font, PatternFill
    from openpyxl.utils import get_column_letter
except ImportError:
    sys.exit(
        "openpyxl not installed. Run: pip3 install --user --break-system-packages openpyxl"
    )

REPO = Path(__file__).resolve().parent.parent
OUT_DIR = REPO / "supabase" / "seed-review"
OUT_FILE = OUT_DIR / "seed-for-review.xlsx"


# =============================================================================
# DATA — mirrors supabase/seed.sql and the gate app's hand-typed arrays.
# =============================================================================

DEPARTMENTS = [
    ("GM",  "الإدارة العامة"),
    ("PRD", "الإنتاج"),
    ("QA",  "الجودة"),
    ("MNT", "الصيانة"),
    ("WHS", "المخازن"),
    ("PLN", "التخطيط"),
    ("PUR", "المشتريات"),
    ("SLS", "المبيعات"),
    ("ACC", "الحسابات"),
    ("HR",  "الموارد البشرية"),
    ("SEC", "الأمن"),
]

# code, name_ar, level, can_see_money
ROLES = [
    ("GM-1-GM",       "المدير العام",                     1, True),
    ("HR-2-MGR",      "مدير الموارد البشرية",             2, True),
    ("SLS-2-MGR",     "مدير المبيعات",                    2, True),
    ("ACC-2-MGR",     "مدير الحسابات",                    2, True),
    ("ACC-3-ACC",     "محاسب",                            3, True),
    ("PRD-2-MGR",     "مدير الإنتاج",                     2, False),
    ("PRD-3-ENG",     "مهندس خط",                         3, False),
    ("PRD-4-SUP",     "مشرف إنتاج",                       4, False),
    ("PRD-5-MIX",     "معجن",                             5, False),
    ("PRD-5-OPR",     "مشغل ماكينة",                      5, False),
    ("PRD-6-WRK",     "عامل إنتاج",                       6, False),
    ("PRD-6-PK",      "عامل تعبئة",                       6, False),
    ("QA-2-MGR",      "مدير الجودة",                      2, False),
    ("QA-4-SUP",      "مشرف جودة",                        4, False),
    ("QA-5-INS",      "مفتش جودة",                        5, False),
    ("MNT-2-MGR",     "مدير الصيانة",                     2, False),
    ("MNT-5-MEC",     "فني ميكانيكا",                     5, False),
    ("MNT-5-ELC",     "فني كهرباء",                       5, False),
    ("WHS-2-MGR",     "مدير المخازن",                     2, False),
    ("WHS-5-KEP",     "أمين مخزن",                        5, False),
    ("WHS-5-AKP",     "مساعد أمين مخزن",                  5, False),
    ("PLN-2-MGR",     "مدير التخطيط",                     2, False),
    ("PUR-2-MGR",     "مدير المشتريات",                   2, False),
    ("SEC-5-GRD",     "فرد الأمن",                        5, False),
    ("SEC-5-GRD-SUB", "بديل فرد الأمن",                   5, False),
]

# code, name_ar, department_code
PLACES = [
    ("S1",      "خط سادة 1",                  "PRD"),
    ("S1-MIX",  "معاجن خط سادة 1",            "PRD"),
    ("S1-OVN",  "فرن خط سادة 1",              "PRD"),
    ("S2",      "خط سادة 2",                  "PRD"),
    ("S2-MIX",  "معاجن خط سادة 2",            "PRD"),
    ("S2-OVN",  "فرن خط سادة 2",              "PRD"),
    ("WF",      "خط الويفر",                  "PRD"),
    ("WF-CRM",  "كريمة الويفر",               "PRD"),
    ("PK-S",    "صالة تعبئة السادة",          "PRD"),
    ("PK-W",    "تعبئة الويفر",               "PRD"),
    ("PREP",    "غرفة التحضير",               "PRD"),
    ("WEIGH",   "غرفة الوزن",                 "PRD"),
    ("MILL",    "طحن السكر",                  "PRD"),
    ("FG-WH",   "مخزن المنتج التام",          "WHS"),
    ("RM-WH",   "مخزن الخامات",               "WHS"),
    ("GATE-P",  "بوابة الموظفين",             "SEC"),
    ("GATE-T1", "بوابة العربيات 1",           "SEC"),
    ("GATE-T2", "بوابة العربيات 2",           "SEC"),
    ("MAINT",   "ورشة الصيانة",               "MNT"),
    ("QC-LAB",  "معمل الجودة",                "QA"),
    ("OFFICE",  "المكاتب الإدارية",           None),
]

# Event codes — reference only; manager does not revise.
# (code, category, description_ar)
EVENT_CODES = [
    ("EVT-SEC-SUB",     "security",   "بديل فرد الأمن دخل على جهاز الأمن"),
    ("EVT-SEC-REG",     "security",   "جهاز الأمن اتسجل باسم فرد الأمن أول مرة"),
    ("EVT-BUS-ARR",     "bus",        "عربية الموظفين وصلت"),
    ("EVT-BUS-FM",      "bus",        "عذر قهري متسجل على عربية"),
    ("EVT-BUS-DEP",     "bus",        "عربية الموظفين انصرفت"),
    ("EVT-BUS-NOCHK",   "bus",        "عربية ما سجلتش انصرافها"),
    ("EVT-ATT-ARR",     "attendance", "موظف حضر"),
    ("EVT-ATT-ABS",     "attendance", "موظف غايب"),
    ("EVT-ATT-OUT",     "attendance", "موظف انصرف"),
    ("EVT-ATT-OT",      "attendance", "موظف فضل أوفرتايم"),
    ("EVT-ATT-STOP",    "attendance", "موظف اتعلّم متوقف عن الحضور"),
    ("EVT-ATT-RES",     "attendance", "موظف رجع للشغل بعد توقف"),
    ("EVT-ATT-CHG",     "attendance", "موظف غيّر ورديته النهارده"),
    ("EVT-ATT-BRK",     "attendance", "موظف طلع في بريك أو بإذن"),
    ("EVT-ATT-BRK-END", "attendance", "موظف رجع من البريك أو الإذن"),
    ("EVT-AG-ARR",      "agency",     "عامل مكتب البراء حضر"),
    ("EVT-AG-OUT",      "agency",     "عامل مكتب البراء انصرف"),
    ("EVT-AG-BRK",      "agency",     "عامل مكتب البراء طلع بإذن"),
    ("EVT-AG-BRK-END",  "agency",     "عامل مكتب البراء رجع من الإذن"),
    ("EVT-AG-OUT-ALL",  "agency",     "انصراف كل عمال مكتب البراء دفعة واحدة"),
    ("EVT-VIS-IN",      "visitor",    "زائر دخل"),
    ("EVT-VIS-OUT",     "visitor",    "زائر خرج"),
    ("EVT-VEH-IN",      "vehicle",    "عربية نقل دخلت"),
    ("EVT-VEH-OUT",     "vehicle",    "عربية نقل خرجت"),
    ("EVT-HR-HIRE",     "hr",         "موظف جديد اتضاف من الأمن (مستني تأكيد الـ HR)"),
    ("EVT-CANCEL",      "meta",       "عملية اتلغت في مدة الـ 3 دقايق"),
]

# Buses + riders — verbatim from apps/gate/app.js lines 106–117.
# Each rider: (name_ar, job_ar, place_ar, shift_g, stopped_at_or_none)
# shift_g: 's' = plain (سادة), 'w' = wafer (ويفر)
# Suggested role mappings are applied per-row.

MGR = [
    ("م. أحمد قطب",       "مدير الإنتاج",            "الإنتاج",             "s"),
    ("م. إكرامي",         "نائب مدير الإنتاج",       "الإنتاج",             "s"),
    ("م. نبيل",           "مهندس خطوط السادة",       "الإنتاج",             "s"),
    ("م. محمد عطية",      "مدير التخطيط",            "التخطيط",             "s"),
    ("هدير خالد",         "مديرة الجودة",            "الجودة",              "s"),
    ("متولي أبو رجب",     "مدير الصيانة",            "الصيانة",             "s"),
    ("محمد عبد اللطيف",   "مدير المخازن",            "المخازن",             "s"),
    ("ياسمين أشرف",       "مسؤولة الموارد البشرية",  "الموارد البشرية",     "s"),
    ("أحمد فاروق",        "مدير المشتريات",          "المشتريات",           "s"),
    ("حسام خفاجة",        "مدير المبيعات",           "المبيعات",            "s"),
    ("محمد مصطفى",        "مدير الحسابات",           "الحسابات",            "s"),
    ("كرم سيد",           "محاسب الموردين",          "الحسابات",            "s"),
]

BUSES = [
    {
        "code": "BUS-SHKMOS", "name_ar": "الشيخ مصطفى", "origin": "الفيوم",
        "shift_g": "s", "self": False, "stay": False, "roster_status": "complete",
        "riders": [
            ("أدهم محمد عبد التواب", "مشرف ويفر", "الويفر", "s", None),
            ("زياد رضا كمال", "معجن", "الإنتاج", "s", None),
            ("أمير تامر كمال", "معجن", "الإنتاج", "s", None),
            ("طه أحمد سلطان", "رصاص", "الإنتاج", "s", None),
            ("مصطفى منصور عبد العزيز", "رصاص", "الإنتاج", "s", None),
            ("يوسف عوض عبد العزيز", "رصاص", "الإنتاج", "s", None),
            ("محمد عوض عبد العزيز", "رصاص", "الإنتاج", "s", None),
            ("مصطفى عوف عبد الناصر", "طحن سكر + معجن", "الإنتاج", "s", None),
            ("ممدوح أحمد عبد المنعم", "اسانسير", "الإنتاج", "s", None),
            ("محمود مدحت رمضان", "قادوس + رصاص + سير", "الإنتاج", "s", None),
            ("أحمد محمد رزق", "رصاص + معجن + سير", "الإنتاج", "s", None),
            ("أحمد سلومة", "مخزن", "المخازن", "s", None),
            ("محمد عبد الله عبد الحليم", "طحن سكر", "الإنتاج", "s", None),
            ("محمود عيد عبد الباري", "تغليف", "الإنتاج", "s", None),
            ("يوسف محمد جمعة", "تغليف", "الإنتاج", "s", None),
            ("إيمان ماجد محمود", "تغليف", "الإنتاج", "s", "21/12"),
            ("سما شعبان جمعة", "تغليف", "الإنتاج", "s", "21/12"),
            ("جنى خميس فاروق", "تغليف", "الإنتاج", "s", None),
            ("ملك محمود عبد التواب", "تغليف", "الإنتاج", "s", None),
            ("ريم ياسر", "تغليف + رصاص", "الإنتاج", "s", None),
        ],
    },
    {
        "code": "BUS-ABSHWAY", "name_ar": "ابشواي بنات", "origin": "الفيوم",
        "shift_g": "s", "self": False, "stay": False, "roster_status": "complete",
        "riders": [
            ("شروق عطية", "قادوس + سير + تعبئة", "الإنتاج", "s", None),
            ("حبيبة عبد التواب", "قادوس + سير + تعبئة + رصاص", "الإنتاج", "s", None),
            ("بسمة عوض", "قادوس + سير + تعبئة", "الإنتاج", "s", None),
            ("فاطمة ناصر", "مشرفة إنتاج وتعبئة", "صالة التعبئة", "s", None),
            ("ابتسام شريف السيد", "تعبئة + تقفيل علب", "الإنتاج", "s", None),
            ("مريم طلبة", "قادوس + سير + تعبئة + رصاص", "الإنتاج", "s", None),
            ("أميرة جمعة", "قادوس + سير + تعبئة", "الإنتاج", "s", None),
            ("شروق نصر الله", "قادوس + سير + تعبئة", "الإنتاج", "s", None),
            ("ندى هاني", "قادوس + سير + تعبئة", "الإنتاج", "s", None),
            ("شهد هاني", "قادوس + سير + تعبئة", "الإنتاج", "s", None),
            ("نعمة ناصر", "قادوس + سير + تعبئة + رصاص", "الإنتاج", "s", None),
            ("حنين عبد التواب", "قادوس + سير + تعبئة", "الإنتاج", "s", None),
            ("ياسمين عجمي", "تعبئة + سير", "الإنتاج", "s", None),
            ("ليلى عبد التواب", "تقفيل علب + اسكارتة", "الإنتاج", "s", None),
            ("هاجر محمود عطية", "تعبئة + تقفيل علب", "الإنتاج", "s", None),
        ],
    },
    {
        "code": "BUS-RUBI", "name_ar": "الروبي", "origin": "الفيوم",
        "shift_g": "w", "self": False, "stay": False, "roster_status": "complete",
        "riders": [
            ("أحمد أيمن عويس", "تقفيل كراتين", "الويفر", "w", None),
            ("أمير رمضان عبد الرحيم", "قادوس + سير + تعبئة + رصاص", "الويفر", "w", None),
            ("محمد لطفي طحاوي", "معجن", "الويفر", "w", None),
            ("محمد أحمد سيد", "تعبئة + سير + تقفيل علب", "الويفر", "w", None),
            ("حسن ياسر شحاتة", "تعبئة + سير + تقفيل علب", "الويفر", "w", None),
            ("كريم أحمد دياب", "تقفيل كرتون + علب", "الويفر", "w", None),
            ("أحمد عبد اللاه فتحي", "رصاص + قادوس + سير", "الويفر", "w", None),
            ("محمد عبد الرحيم عبد الصمد", "تعبئة + تقفيل علب + سير + تقفيل كرتون", "الويفر", "w", None),
            ("أحمد حسين عبد العال", "نظافة ساحة", "الويفر", "w", None),
            ("مروان سيد فخري", "تقفيل كراتين + تعبئة", "الويفر", "w", None),
            ("محمد أبو بكر قرني", "تقفيل كرتون + علب", "الويفر", "w", None),
            ("أحمد محمد فتحي", "رصاص + قادوس + سير", "الويفر", "w", None),
            ("محمود محمد محمود", "تقفيل علب + كرتون", "الويفر", "w", None),
            ("محمود أحمد عبد الرحيم", "مخازن", "المخازن", "w", None),
            ("محمد سلام حلمي", "رصاص + قادوس + سير + تعبئة", "الويفر", "w", None),
            ("أحمد سيد عبد الرحيم", "رصاص + قادوس + سير + تعبئة", "الويفر", "w", None),
            ("محمد مجدي يوسف", "معجن + حشاية ويفر", "الويفر", "w", None),
            ("سعد محمد عبد العزيز", "ختامة + تقفيل علب (طباعة)", "الويفر", "w", None),
        ],
    },
    {
        "code": "BUS-SMIR", "name_ar": "سمير رجب", "origin": "الفيوم",
        "shift_g": "s", "self": False, "stay": False, "roster_status": "complete",
        "riders": [
            ("علي سالم عبد الرازق", "معجن", "الإنتاج", "s", None),
            ("عبد الله سالم عبد الرازق", "معجن", "الإنتاج", "s", None),
            ("أحمد محمود عوض", "تغليف (تعبئة)", "الإنتاج", "s", None),
            ("مصطفى محمود عوض", "تغليف", "الإنتاج", "s", None),
            ("محمد حجاج عبد الهادي", "تغليف", "الإنتاج", "s", None),
            ("عبد الرحمن جمال عبد العظيم", "تغليف", "الإنتاج", "s", None),
            ("محمود وليد سلطان", "مخزن", "المخازن", "s", None),
            ("عمر عوض محمد", "مخزن", "المخازن", "s", None),
            ("ندى محمد عبد الله", "تغليف", "الإنتاج", "s", None),
            ("ملك ممدوح أحمد", "تغليف", "الإنتاج", "s", None),
            ("ملك سيد جابر", "تغليف", "الإنتاج", "s", None),
            ("حبيبة حجاج عيد", "تغليف", "الإنتاج", "s", None),
            ("رحمة علاء شعبان", "تغليف", "الإنتاج", "s", None),
            ("صابرين مصطفى سلومة", "تغليف", "الإنتاج", "s", None),
            ("مريم ثابت", "تغليف", "الإنتاج", "s", None),
            ("هند محمود عبد الحافظ", "تغليف", "الإنتاج", "s", None),
        ],
    },
    {
        "code": "BUS-BLTN", "name_ar": "إبراهيم", "origin": "بلتان",
        "shift_g": "w", "self": False, "stay": False, "roster_status": "pending",
        "riders": [
            ("م. أحمد خالد", "مهندس خط الويفر", "الويفر", "w", None),
            ("سامح زينهم الطوخي", "عامل", "الويفر", "w", None),
            ("الأسطى حمدان عبد المنعم", "عجان", "الويفر", "w", None),
            ("أمير طلعت عبد المنعم", "عامل", "الويفر", "w", None),
            ("إيمان علي حسن", "عاملة", "الويفر", "w", None),
            ("عبد المنعم سعد", "عامل", "الويفر", "w", None),
            ("محمد زكي محمد زكي", "عامل", "الويفر", "w", None),
        ],
    },
    {
        "code": "BUS-H6", "name_ar": "الحي السادس", "origin": "6 أكتوبر",
        "shift_g": "s", "self": False, "stay": False, "roster_status": "pending",
        "riders": [
            ("محمد أحمد ناصر", "عامل", "الإنتاج", "s", None),
            ("حازم عثمان عبد العاطي", "عامل", "الإنتاج", "s", None),
            ("إسلام علي", "فريق الجودة", "الجودة", "s", None),
            ("محمد عبد الناصر", "فريق الجودة", "الجودة", "s", None),
            ("عصام الدين قنديل", "عامل", "الإنتاج", "s", None),
            ("أحمد محسن حسين", "عامل", "الإنتاج", "s", None),
            ("محمود سلامة", "عامل", "الإنتاج", "s", None),
            ("ياسر ناجي", "عامل", "الإنتاج", "s", None),
            ("سعد البحراوي", "مشرف الجودة", "الجودة", "s", None),
            ("محمد سيد رضوان", "عامل", "الإنتاج", "s", None),
            ("نادر عبد العليم", "عامل", "الإنتاج", "s", None),
            ("إسلام كمال عبد الفتاح", "عامل", "الإنتاج", "s", None),
            ("آية محمد أبو المعاطي", "عاملة", "الإنتاج", "s", None),
            ("سهام عبد العاطي «أم أحمد»", "مشرفة تعبئة", "تعبئة الويفر", "s", None),
            ("نور محمد أبو المعاطي", "عاملة", "الإنتاج", "s", None),
            ("محمد نصر", "أمين مخزن", "المخازن", "s", None),
        ],
    },
    {
        "code": "BUS-H12", "name_ar": "الحي الاتناشر", "origin": "6 أكتوبر",
        "shift_g": "s", "self": False, "stay": False, "roster_status": "pending",
        "riders": [
            ("رجب خليفة", "مساعد أمين المخازن", "المخازن", "s", None),
            ("محمد أيمن عبد العزيز", "عامل", "الإنتاج", "s", None),
            ("أحمد صلاح سالم", "عامل", "الإنتاج", "s", None),
            ("محمد رفعت سعيد", "عامل", "الإنتاج", "s", None),
            ("محمد مصطفى محمد", "عامل", "الإنتاج", "s", None),
            ("سمير علي يونس", "عامل", "الإنتاج", "s", None),
            ("فتحي عبد العزيز", "عامل", "الإنتاج", "s", None),
            ("نبيل ياسر", "عامل", "الإنتاج", "s", None),
            ("رميساء أيمن عبد العزيز", "عاملة", "الإنتاج", "s", None),
            ("أميرة فتحي توفيق", "عاملة", "الإنتاج", "s", None),
            ("لطيفة حماد", "عاملة", "الإنتاج", "s", None),
            ("فايزة أحمد", "عاملة", "الإنتاج", "s", None),
            ("شيماء فتحي", "عاملة", "الإنتاج", "s", None),
        ],
    },
    {
        "code": "BUS-STAY", "name_ar": "بيات في المصنع", "origin": "بيباتوا في المصنع",
        "shift_g": "s", "self": True, "stay": True, "roster_status": "complete",
        "riders": [
            ("محمود سلومة", "رئيس وردية", "الإنتاج", "s", None),
            ("محمود عبد الحليم", "مشرف المعاجن", "سادة 1", "s", None),
            ("عماد شوقي", "عجان", "الويفر", "w", None),
            ("إبراهيم ربيع", "عامل طباعة التواريخ", "صالة التعبئة", "s", None),
            ("سيد خميس", "عجان", "سادة 1", "s", None),
            ("رجب حامد", "فرد الأمن", "الأمن", "s", None),
            ("إبراهيم طلعت", "عجان", "سادة 2", "s", None),
        ],
    },
    {
        "code": "BUS-MGMT", "name_ar": "إدارة ومهندسين", "origin": "بيجوا لوحدهم",
        "shift_g": "s", "self": True, "stay": False, "roster_status": "complete",
        "riders": [(name, job, place, shift, None) for (name, job, place, shift) in MGR],
    },
]

# Guards — PINs here are plaintext for review; they'll be hashed via pgcrypto before loading.
GUARDS = [
    ("رجب حامد",   "45678", "فرد الأمن",      "SEC-5-GRD"),
    ("رجب خليفة",  "56789", "بديل فرد الأمن", "SEC-5-GRD-SUB"),
]

AGENCY_WORKERS = [
    ("أحمد عبد المنعم حسن", "إنتاج"),
    ("عبد الله منصور أبو الفتوح", "إنتاج"),
    ("عبد العال عبد السلام محمد", "إنتاج"),
    ("عبد الرحمن عبد الله سعيد", "إنتاج"),
    ("تامر إبراهيم موسى", "إنتاج"),
    ("محمد سعد صفتي", "إنتاج"),
    ("شعبان عيد أحمد", "إنتاج"),
    ("زياد عماد سيد", "إنتاج"),
    ("خالدة علي يوسف", "نظافة"),
    ("حليمة علي إدريس", "نظافة"),
    ("صفاء عبد اللازم عبد الرحمن", "نظافة"),
]

VISITOR_BOOK = [
    ("أحمد كمال",       "شركة السكر والتقطير",   "مورد",          "أحمد فاروق (المشتريات)"),
    ("محمود الشريف",    "شركة السكر والتقطير",   "مورد",          "محمد عبد اللطيف (المخازن)"),
    ("م. هشام فؤاد",    "شركة الأفران الحديثة",  "فني صيانة من برة", "متولي أبو رجب (الصيانة)"),
    ("د. سامية علي",    "مكتب الصحة",            "جهة حكومية",    "هدير خالد (الجودة)"),
    ("وائل منير",       "النور للتوزيع",         "عميل",          "المدير العام"),
]

VEHICLE_BOOK = [
    ("ن ص ر 4821", "مطاحن مصر الوسطى",      "توريد خامة",       "دقيق", "سعيد، عبد الحميد"),
    ("م ط ح 3310", "مطاحن مصر الوسطى",      "توريد خامة",       "دقيق", "جمال"),
    ("س ك ر 7720", "شركة السكر والتقطير",   "توريد خامة",       "سكر",  "فوزي"),
    ("ن و ر 1505", "النور للتوزيع",         "تحميل منتج تام",   "",     "خالد، رضا"),
    ("ن و ر 1588", "النور للتوزيع",         "تحميل منتج تام",   "",     "خالد"),
    ("ب ت ج 902",  "بتروجاس",               "توريد خامة",       "غاز",  "ممدوح"),
]

AGENCY_REQUIREMENTS_TODAY = [
    ("إنتاج", 8),
    ("نظافة", 3),
    ("مخازن", 0),
]


# =============================================================================
# ROLE SUGGESTION — maps a free-text job_ar to a role_code best guess.
# Manager will correct in the "role_code_suggested" column.
# =============================================================================

def suggest_role(job_ar: str, place_ar: str) -> str:
    j = job_ar or ""
    p = place_ar or ""
    if "المدير العام" in j: return "GM-1-GM"
    if "نائب مدير" in j and "الإنتاج" in j: return "PRD-2-MGR"
    if j.startswith("مدير الإنتاج"): return "PRD-2-MGR"
    if j.startswith("مدير التخطيط"): return "PLN-2-MGR"
    if j.startswith("مدير الصيانة"): return "MNT-2-MGR"
    if j.startswith("مدير المخازن"): return "WHS-2-MGR"
    if j.startswith("مدير المشتريات"): return "PUR-2-MGR"
    if j.startswith("مدير المبيعات"): return "SLS-2-MGR"
    if j.startswith("مدير الحسابات"): return "ACC-2-MGR"
    if "مديرة الجودة" in j or "مدير الجودة" in j: return "QA-2-MGR"
    if "مسؤولة الموارد البشرية" in j or "مدير الموارد" in j: return "HR-2-MGR"
    if "محاسب" in j: return "ACC-3-ACC"
    if j.startswith("مهندس"): return "PRD-3-ENG"
    if "مشرف الجودة" in j or "مشرف جودة" in j: return "QA-4-SUP"
    if "مشرف" in j or "مشرفة" in j or "رئيس وردية" in j: return "PRD-4-SUP"
    if "فني كهرب" in j: return "MNT-5-ELC"
    if "فني ميكانيكا" in j or j.startswith("فني"): return "MNT-5-MEC"
    if "فريق الجودة" in j or "مفتش جودة" in j: return "QA-5-INS"
    if "أمين مخزن" in j and "مساعد" not in j: return "WHS-5-KEP"
    if "مساعد أمين" in j or "مساعد أمين المخازن" in j: return "WHS-5-AKP"
    if "مخزن" in j or "مخازن" in p or "المخازن" in p: return "WHS-5-KEP"
    if "فرد الأمن" in j and "بديل" not in j: return "SEC-5-GRD"
    if "بديل فرد الأمن" in j: return "SEC-5-GRD-SUB"
    if "معجن" in j or "عجان" in j: return "PRD-5-MIX"
    if "تعبئة" in j or "تغليف" in j or "تقفيل" in j or "ختامة" in j: return "PRD-6-PK"
    if "مشغل" in j: return "PRD-5-OPR"
    return "PRD-6-WRK"


def suggest_home_dept(job_ar: str, place_ar: str) -> str:
    j = job_ar or ""
    p = place_ar or ""
    if "المدير العام" in j: return "GM"
    if "الموارد" in p or "الموارد" in j: return "HR"
    if "التخطيط" in p or "التخطيط" in j: return "PLN"
    if "الصيانة" in p or "صيانة" in j or "ميكانيكا" in j or "كهرب" in j: return "MNT"
    if "الجودة" in p or "جودة" in j: return "QA"
    if "المخازن" in p or "مخزن" in j: return "WHS"
    if "المشتريات" in p or "مشتريات" in j: return "PUR"
    if "المبيعات" in p or "مبيعات" in j: return "SLS"
    if "الحسابات" in p or "محاسب" in j: return "ACC"
    if "الأمن" in p or "أمن" in j: return "SEC"
    return "PRD"


def suggest_home_place(place_ar: str) -> str:
    # Attempts to match a people table place to a seeded place code.
    mapping = {
        "سادة 1": "S1",
        "سادة 2": "S2",
        "الويفر": "WF",
        "تعبئة الويفر": "PK-W",
        "صالة التعبئة": "PK-S",
        "غرفة التحضير": "PREP",
        "المخازن": "RM-WH",
        "الأمن": "GATE-P",
        "الصيانة": "MAINT",
        "الجودة": "QC-LAB",
    }
    return mapping.get(place_ar, "")


# =============================================================================
# EXCEL BUILD
# =============================================================================

HEADER_FILL = PatternFill("solid", fgColor="1F4E78")
HEADER_FONT = Font(bold=True, color="FFFFFF", size=11)
REF_FILL    = PatternFill("solid", fgColor="E7E6E6")
NOTE_FILL   = PatternFill("solid", fgColor="FFF2CC")


def add_sheet(wb: Workbook, title: str, headers: list[str], rows: list[list], *,
              note: str | None = None, ref_only: bool = False) -> None:
    ws = wb.create_sheet(title)
    r = 1
    if note:
        ws.cell(row=r, column=1, value=note).fill = NOTE_FILL
        ws.cell(row=r, column=1).font = Font(italic=True, size=10)
        ws.merge_cells(start_row=r, start_column=1, end_row=r, end_column=max(len(headers), 6))
        r += 1
    for c, h in enumerate(headers, start=1):
        cell = ws.cell(row=r, column=c, value=h)
        cell.fill = REF_FILL if ref_only else HEADER_FILL
        cell.font = HEADER_FONT if not ref_only else Font(bold=True, size=11)
        cell.alignment = Alignment(horizontal="center", vertical="center")
    r += 1
    for row in rows:
        for c, v in enumerate(row, start=1):
            ws.cell(row=r, column=c, value=v)
        r += 1
    # Column widths
    for c, h in enumerate(headers, start=1):
        col = get_column_letter(c)
        widths = {"name_ar": 28, "job_ar": 28, "place_ar": 20, "company": 26,
                  "description_ar": 40, "notes": 30, "drivers": 24, "home_place": 14}
        ws.column_dimensions[col].width = widths.get(h.split(" ")[0], 18)
    # Freeze header
    ws.freeze_panes = f"A{3 if note else 2}"
    # RTL for Arabic readability
    ws.sheet_view.rightToLeft = True


def build_workbook() -> Workbook:
    wb = Workbook()
    wb.remove(wb.active)

    # 1. README --------------------------------------------------------------
    ws = wb.create_sheet("README")
    ws.sheet_view.rightToLeft = True
    readme_lines = [
        ("ملف مراجعة الـ Seed قبل التحميل على Supabase", True, 14),
        ("", False, 10),
        ("الهدف: المدير يراجع البيانات الأولية اللي هتدخل على قاعدة بيانات المصنع، ويعدل اللي محتاج تعديل، قبل ما نبدأ التشغيل.", False, 11),
        ("", False, 10),
        ("طريقة المراجعة:", True, 12),
        ("1. افتح كل تاب على حدة. كل تاب ليه نوع بيانات (أقسام، مسميات وظيفية، أماكن، موظفين، عربيات، إلخ.).", False, 11),
        ("2. في عمود «status»: اكتب «keep» لو صح، «change» لو محتاج تعديل، «remove» لو مفروض يتشال، «add» للصفوف الجديدة اللي بتضيفها.", False, 11),
        ("3. في عمود «notes»: اكتب التعديل أو السبب بالعربي.", False, 11),
        ("4. للصفوف الجديدة: ضيف صف جديد وسيب «status = add».", False, 11),
        ("", False, 10),
        ("ملاحظات:", True, 12),
        ("- تاب «Event_Codes» مرجعي فقط (مش محتاج مراجعة؛ ده كود تقني).", False, 11),
        ("- عمود «role_code_suggested» في تاب People: اقتراح تلقائي حسب الوظيفة. صححه لو محتاج.", False, 11),
        ("- الـ PIN للأفراد الأمن بياني صريح هنا؛ قبل التحميل على Supabase هيتعمله تشفير bcrypt ما حدش يقدر يشوفه.", False, 11),
        ("- 3 عربيات متعلّم عليها «roster_status = pending»: الحي السادس، الحي الاتناشر، إبراهيم (بلتان). كشف الركاب فيها مبدئي من بيانات الأمن وممكن يحتاج تعديل.", False, 11),
        ("", False, 10),
        ("لما تخلص المراجعة، ابعتلي الملف وهكمّل التحميل على Supabase.", True, 11),
    ]
    for i, (text, bold, size) in enumerate(readme_lines, start=1):
        cell = ws.cell(row=i, column=1, value=text)
        cell.font = Font(bold=bold, size=size)
        cell.alignment = Alignment(wrap_text=True, vertical="center")
    ws.column_dimensions["A"].width = 120

    # 2. Departments ---------------------------------------------------------
    add_sheet(wb, "Departments",
        ["code", "name_ar", "status", "notes"],
        [[c, n, "keep", ""] for (c, n) in DEPARTMENTS])

    # 3. Roles ---------------------------------------------------------------
    add_sheet(wb, "Roles",
        ["code", "name_ar", "level", "can_see_money", "status", "notes"],
        [[c, n, lvl, "yes" if m else "no", "keep", ""] for (c, n, lvl, m) in ROLES])

    # 4. Places --------------------------------------------------------------
    add_sheet(wb, "Places",
        ["code", "name_ar", "department_code", "status", "notes"],
        [[c, n, d or "", "keep", ""] for (c, n, d) in PLACES])

    # 5. People --------------------------------------------------------------
    people_rows: list[list] = []
    # Guards first
    for (name, pin, job, role) in GUARDS:
        people_rows.append([
            name, job, "guard", role,
            "SEC", "GATE-P", "", "s",
            pin, "", "keep", ""
        ])
    # MGR (management & engineers virtual bus)
    for (name, job, place, shift) in MGR:
        role = suggest_role(job, place)
        dept = suggest_home_dept(job, place)
        home_place = suggest_home_place(place) or ""
        kind = "manager" if role.endswith("-2-MGR") or role == "GM-1-GM" else (
               "engineer" if role == "PRD-3-ENG" else
               "admin" if role in ("ACC-3-ACC",) else "employee")
        people_rows.append([
            name, job, kind, role, dept, home_place, "BUS-MGMT", shift,
            "", "", "keep", ""
        ])
    # Bus riders (everyone else)
    for bus in BUSES:
        if bus["code"] == "BUS-MGMT":
            continue  # already added via MGR
        for (name, job, place, shift, stopped) in bus["riders"]:
            # Skip guard (already added)
            if name in ("رجب حامد", "رجب خليفة"):
                continue
            role = suggest_role(job, place)
            dept = suggest_home_dept(job, place)
            home_place = suggest_home_place(place) or ""
            kind = "manager" if role.endswith("-2-MGR") else (
                   "engineer" if role == "PRD-3-ENG" else
                   "supervisor" if role.endswith("-4-SUP") else
                   "employee")
            note = f"متوقف من {stopped}" if stopped else ""
            people_rows.append([
                name, job, kind, role, dept, home_place, bus["code"], shift,
                "", "", "keep", note
            ])

    add_sheet(wb, "People",
        ["name_ar", "job_ar", "kind", "role_code_suggested",
         "home_department", "home_place", "bus_code", "shift",
         "pin_plain (guards only)", "email (managers)", "status", "notes"],
        people_rows,
        note=f"عدد الأشخاص: {len(people_rows)} · عمود role_code_suggested اقتراح تلقائي – صححه في notes لو مش مظبوط")

    # 6. Buses ---------------------------------------------------------------
    bus_rows = []
    for b in BUSES:
        bus_rows.append([
            b["code"], b["name_ar"], b["origin"],
            "plain" if b["shift_g"] == "s" else "wafer",
            "",  # driver name (unknown)
            "",  # daily fare (stakeholder input pending)
            b["roster_status"],
            "yes" if b["self"] else "no",
            "yes" if b["stay"] else "no",
            "keep", ""
        ])
    add_sheet(wb, "Buses",
        ["code", "name_ar", "origin", "shift", "driver_name", "daily_fare_egp",
         "roster_status", "is_self_transport", "is_stay_at_factory", "status", "notes"],
        bus_rows,
        note="daily_fare_egp فاضي – مستني من المدير. roster_status = pending للعربيات اللي كشفها مبدئي.")

    # 7. Bus_Riders ----------------------------------------------------------
    rider_rows = []
    for b in BUSES:
        for r in b["riders"]:
            name, job, place, shift, stopped = r
            rider_rows.append([name, b["name_ar"], b["code"], "today", "keep",
                               f"متوقف من {stopped}" if stopped else ""])
    add_sheet(wb, "Bus_Riders",
        ["person_name", "bus_name", "bus_code", "since", "status", "notes"],
        rider_rows,
        note=f"عدد التخصيصات: {len(rider_rows)}")

    # 8. Agency_Workers ------------------------------------------------------
    add_sheet(wb, "Agency_Workers",
        ["name_ar", "role", "status", "notes"],
        [[n, r, "keep", ""] for (n, r) in AGENCY_WORKERS])

    # 9. Visitor_Book --------------------------------------------------------
    add_sheet(wb, "Visitor_Book",
        ["name_ar", "company", "kind", "last_host", "status", "notes"],
        [[n, c, k, h, "keep", ""] for (n, c, k, h) in VISITOR_BOOK])

    # 10. Vehicle_Book -------------------------------------------------------
    add_sheet(wb, "Vehicle_Book",
        ["plate", "company", "kind", "material", "drivers", "status", "notes"],
        [[p, c, k, m, d, "keep", ""] for (p, c, k, m, d) in VEHICLE_BOOK])

    # 11. Agency_Requirements_Today -----------------------------------------
    add_sheet(wb, "Agency_Requirements_Today",
        ["date", "role", "required_count", "status", "notes"],
        [["today", r, n, "keep", ""] for (r, n) in AGENCY_REQUIREMENTS_TODAY],
        note="الأرقام دي هي الافتراضيات اللي اتفقنا عليها. المدير أو الـ HR ممكن يغيرها كل يوم.")

    # 12. Event_Codes (reference only) --------------------------------------
    add_sheet(wb, "Event_Codes (reference)",
        ["code", "category", "description_ar"],
        [[c, cat, d] for (c, cat, d) in EVENT_CODES],
        note="مرجعي فقط – كود تقني مش محتاج مراجعة.",
        ref_only=True)

    return wb


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    wb = build_workbook()
    wb.save(OUT_FILE)
    print(f"Wrote {OUT_FILE.relative_to(REPO)}")
    print(f"Sheets: {wb.sheetnames}")


if __name__ == "__main__":
    main()
