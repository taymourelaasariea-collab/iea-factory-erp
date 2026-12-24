/* تطبيق العجان
 * Logic for index.html: data, state and renderVals(), which feeds the template. */
(function () {

// المنتجات والتركيبات من ملف التركيبات (master-data.json، 17 ديسمبر 2026) · الكمية بالكيلو للعجنة الواحدة
// مؤقت لحد ما تيجي المواصفات: عدد الإسطمبة 20، السماحية ±0.3 جم، حرارة الزونات والسرعة
// مركز البرتقال (المالك 17 ديسمبر): بيجي براميل، بيتحضّر في غرفة التحضير وبيتوزن لكل عجنة بالكيلو
// العبوات (تأكيد المالك): دقيق شيكارة 50 كجم، شورتنج وزبدة كرتونة 25 كجم، دقيق ذرة شيكارة 50 كجم، عسل أسود بالكيلو، السمنة صفيحة 11 كجم
var PRODUCTS = {"RB-BTR": {"code": "FG-RB-BTR", "name": "ريتش بيك زبدة", "rows": 16, "target": 6.4, "tol": 0.1, "guessW": false, "zones": [220, 240, 235, 210], "speed": 45, "recipe": {"flour": 3.0, "sugar": 50, "short": 0.72, "fruc": 6, "ghee": 1.636, "butter": 0.2, "honey": 0, "corn": 0.0, "orc": 0}, "rcode": "SF-DGH-RB-BTR", "net": 222.278, "total": 255.2, "ing": [["دقيق", 150, 1], ["شورتنج", 18, 1], ["سكر", 50, 1], ["ملح طعام", 0.83, 0], ["بيكربونات صوديوم", 1, 0], ["بيكربونات أمونيوم", 2.3, 0], ["فركتوز", 6, 1], ["فانيليا بودر", 0.02, 0], ["إسنس زبدة", 0.25, 0], ["لبن منزوع الدسم", 3, 0], ["لسيثين", 0.15, 0], ["سمنة جنة", 18, 1], ["زبدة", 5, 1], ["بيض بودر", 0.65, 0]]}, "RB-ORG": {"code": "FG-RB-ORG", "name": "ريتش بيك برتقال", "rows": 20, "target": 5.9, "tol": 0.1, "guessW": false, "zones": [220, 240, 235, 210], "speed": 45, "recipe": {"flour": 3.0, "sugar": 49, "short": 1.32, "fruc": 6, "ghee": 0.0, "butter": 0.0, "honey": 0, "corn": 0.0, "orc": 2.5}, "rcode": "SF-DGH-RB-ORG", "net": 212.144, "total": 245.665, "ing": [["دقيق", 150, 1], ["شورتنج", 33, 1], ["سكر", 49, 1], ["ملح طعام", 0.45, 0], ["بيكربونات صوديوم", 1, 0], ["بيكربونات أمونيوم", 2.75, 0], ["فركتوز", 6, 1], ["مكسب طعم برتقال", 0.515, 0], ["مركز برتقال", 2.5, 1], ["لسيثين", 0.15, 0], ["ملح ليمون", 0.3, 0]]}, "RB-CNT": {"code": "FG-RB-CNT", "name": "ريتش بيك جوز هند", "rows": 20, "target": 5.9, "tol": 0.1, "guessW": false, "zones": [220, 240, 235, 210], "speed": 45, "recipe": {"flour": 3.0, "sugar": 39, "short": 1.24, "fruc": 9, "ghee": 0.0, "butter": 0.0, "honey": 0, "corn": 0.0, "orc": 0}, "rcode": "SF-DGH-RB-CNT", "net": 204.163, "total": 237.25, "ing": [["دقيق", 150, 1], ["شورتنج", 31, 1], ["سكر", 39, 1], ["ملح طعام", 0.1, 0], ["بيكربونات صوديوم", 1, 0], ["بيكربونات أمونيوم", 2.3, 0], ["فركتوز", 9, 1], ["فانيليا بودر", 0.1, 0], ["مكسب طعم جوز هند", 0.45, 0], ["لسيثين", 0.2, 0], ["بيروفوسفات صوديوم", 0.1, 0], ["جوز هند مبشور", 4, 0]]}, "RB-MLK": {"code": "FG-RB-MLK", "name": "ريتش بيك حليب", "rows": 20, "target": 5.9, "tol": 0.1, "guessW": false, "zones": [220, 240, 235, 210], "speed": 45, "recipe": {"flour": 3.0, "sugar": 39, "short": 1.28, "fruc": 6, "ghee": 0.0, "butter": 0.0, "honey": 0, "corn": 0.0, "orc": 0}, "rcode": "SF-DGH-RB-MLK", "net": 207.359, "total": 239.38, "ing": [["دقيق", 150, 1], ["شورتنج", 32, 1], ["سكر", 39, 1], ["ملح طعام", 0.23, 0], ["بيكربونات صوديوم", 1, 0], ["بيكربونات أمونيوم", 2.3, 0], ["فركتوز", 6, 1], ["فانيليا بودر", 0.1, 0], ["إسنس زبدة", 0.1, 0], ["إسنس لبن", 0.25, 0], ["شرش لبن", 4, 0], ["لبن منزوع الدسم", 4, 0], ["لسيثين", 0.2, 0], ["بيروفوسفات صوديوم", 0.2, 0]]}, "KK": {"code": "FG-KK", "name": "كوكا", "rows": 20, "target": 5, "tol": 0.1, "guessW": false, "zones": [220, 240, 235, 210], "speed": 45, "recipe": {"flour": 3.0, "sugar": 45, "short": 1.04, "fruc": 6, "ghee": 0.0, "butter": 0.0, "honey": 0, "corn": 0.0, "orc": 0}, "rcode": "SF-DGH-KK", "net": 199.915, "total": 231.43, "ing": [["دقيق", 150, 1], ["شورتنج", 26, 1], ["سكر", 45, 1], ["ملح طعام", 0.23, 0], ["بيكربونات صوديوم", 1, 0], ["بيكربونات أمونيوم", 2.3, 0], ["فركتوز", 6, 1], ["فانيليا بودر", 0.25, 0], ["إسنس زبدة", 0.25, 0], ["لسيثين", 0.2, 0], ["بيروفوسفات صوديوم", 0.2, 0]]}, "SB-PLN": {"code": "FG-SB-PLN", "name": "سايب سادة", "rows": 20, "target": 6.0, "tol": 0.1, "guessW": true, "noW": true, "zones": [220, 240, 235, 210], "speed": 45, "recipe": {"flour": 3.0, "sugar": 39, "short": 1.04, "fruc": 10, "ghee": 0.0, "butter": 0.0, "honey": 0, "corn": 0.0, "orc": 0}, "rcode": "SF-DGH-SB-PLN", "net": 197.899, "total": 228.6, "ing": [["دقيق", 150, 1], ["شورتنج", 26, 1], ["سكر", 39, 1], ["ملح طعام", 0.1, 0], ["بيكربونات صوديوم", 1, 0], ["بيكربونات أمونيوم", 2.3, 0], ["فركتوز", 10, 1], ["فانيليا بودر", 0.2, 0]]}, "SB-CCO": {"code": "FG-SB-CCO", "name": "سايب كاكاو", "rows": 20, "target": 6.0, "tol": 0.1, "guessW": true, "noW": true, "zones": [220, 240, 235, 210], "speed": 45, "recipe": {"flour": 3.0, "sugar": 44, "short": 1.04, "fruc": 10, "ghee": 0.0, "butter": 0.0, "honey": 0, "corn": 0.0, "orc": 0}, "rcode": "SF-DGH-SB-CCO", "net": 205.556, "total": 239.5, "ing": [["دقيق", 150, 1], ["شورتنج", 26, 1], ["سكر", 44, 1], ["ملح طعام", 0.2, 0], ["بيكربونات صوديوم", 1, 0], ["بيكربونات أمونيوم", 2.3, 0], ["فركتوز", 10, 1], ["لون كراميل", 3, 0], ["كاكاو شعبي", 3, 0]]}, "PL-BTR": {"code": "FG-PL-BTR", "name": "بلانيت زبدة", "rows": 20, "target": 6.0, "tol": 0.1, "guessW": false, "zones": [220, 240, 235, 210], "speed": 45, "recipe": {"flour": 3.0, "sugar": 41.5, "short": 1.4, "fruc": 8, "ghee": 0.0, "butter": 0.256, "honey": 0, "corn": 0.192, "orc": 0}, "rcode": "SF-DGH-PL-BTR", "net": null, "total": 259.55, "ing": [["دقيق", 150, 1], ["شورتنج", 35, 1], ["سكر", 41.5, 1], ["ملح طعام", 0.3, 0], ["بيكربونات صوديوم", 1.12, 0], ["بيكربونات أمونيوم", 2.25, 0], ["فركتوز", 8, 1], ["إسنس زبدة", 0.375, 0], ["شرش لبن", 2.15, 0], ["لبن منزوع الدسم", 2.15, 0], ["لسيثين", 0.48, 0], ["بيروفوسفات صوديوم", 0.225, 0], ["زبدة", 6.4, 1], ["دقيق ذرة", 9.6, 1]]}, "SML-VAN": {"code": "FG-SML-VAN", "name": "سماش محلي فانيليا", "rows": 15, "target": 6.85, "tol": 0.1, "guessW": false, "zones": [220, 240, 235, 210], "speed": 45, "recipe": {"flour": 3.0, "sugar": 41, "short": 1.08, "fruc": 7.5, "ghee": 0.0, "butter": 0.0, "honey": 0, "corn": 0.0, "orc": 0}, "rcode": "SF-DGH-SML-VAN", "net": 199.6, "total": 231.35, "ing": [["دقيق", 150, 1], ["شورتنج", 27, 1], ["سكر", 41, 1], ["ملح طعام", 0.2, 0], ["بيكربونات صوديوم", 1, 0], ["بيكربونات أمونيوم", 3.5, 0], ["فركتوز", 7.5, 1], ["فانيليا بودر", 0.25, 0], ["إسنس فانيليا", 0.15, 0], ["شرش لبن", 0.6, 0], ["بيروفوسفات صوديوم", 0.15, 0]]}, "SML-BTR": {"code": "FG-SML-BTR", "name": "سماش محلي زبدة", "rows": 15, "target": 6.85, "tol": 0.1, "guessW": false, "zones": [220, 240, 235, 210], "speed": 45, "recipe": {"flour": 3.0, "sugar": 41, "short": 1.08, "fruc": 7.5, "ghee": 0.0, "butter": 0.0, "honey": 0, "corn": 0.0, "orc": 0}, "rcode": "SF-DGH-SML-BTR", "net": 199.4, "total": 231.275, "ing": [["دقيق", 150, 1], ["شورتنج", 27, 1], ["سكر", 41, 1], ["ملح طعام", 0.2, 0], ["بيكربونات صوديوم", 1, 0], ["بيكربونات أمونيوم", 3.5, 0], ["فركتوز", 7.5, 1], ["إسنس فانيليا", 0.05, 0], ["إسنس زبدة", 0.275, 0], ["شرش لبن", 0.6, 0], ["بيروفوسفات صوديوم", 0.15, 0]]}, "SML-CIN": {"code": "FG-SML-CIN", "name": "سماش محلي قرفة", "rows": 15, "target": 6.85, "tol": 0.1, "guessW": false, "zones": [220, 240, 235, 210], "speed": 45, "recipe": {"flour": 3.0, "sugar": 36.5, "short": 1.08, "fruc": 7.5, "ghee": 0.0, "butter": 0.0, "honey": 5, "corn": 0.0, "orc": 0}, "rcode": "SF-DGH-SML-CIN", "net": 199.747, "total": 232.25, "ing": [["دقيق", 150, 1], ["شورتنج", 27, 1], ["سكر", 36.5, 1], ["ملح طعام", 0.05, 0], ["بيكربونات صوديوم", 1, 0], ["بيكربونات أمونيوم", 3.5, 0], ["فركتوز", 7.5, 1], ["إسنس قرفة", 0.15, 0], ["قرفة", 0.8, 0], ["شرش لبن", 0.6, 0], ["بيروفوسفات صوديوم", 0.15, 0], ["عسل أسود", 5, 1]]}, "SME-VAN": {"code": "FG-SME-VAN", "name": "سماش تصدير فانيليا", "rows": 15, "target": 6.85, "tol": 0.1, "guessW": false, "zones": [220, 240, 235, 210], "speed": 45, "recipe": {"flour": 3.0, "sugar": 34.5, "short": 1.26, "fruc": 7.5, "ghee": 0.0, "butter": 0.0, "honey": 0, "corn": 0.0, "orc": 0}, "rcode": "SF-DGH-SME-VAN", "net": 197.6, "total": 228.75, "ing": [["دقيق", 150, 1], ["شورتنج", 31.5, 1], ["سكر", 34.5, 1], ["ملح طعام", 0.1, 0], ["بيكربونات صوديوم", 1, 0], ["بيكربونات أمونيوم", 3, 0], ["فركتوز", 7.5, 1], ["فانيليا بودر", 0.25, 0], ["إسنس فانيليا", 0.15, 0], ["شرش لبن", 0.6, 0], ["بيروفوسفات صوديوم", 0.15, 0]]}, "SME-BTR": {"code": "FG-SME-BTR", "name": "سماش تصدير زبدة", "rows": 15, "target": 6.85, "tol": 0.1, "guessW": false, "zones": [220, 240, 235, 210], "speed": 45, "recipe": {"flour": 3.0, "sugar": 34.5, "short": 1.26, "fruc": 7.5, "ghee": 0.0, "butter": 0.0, "honey": 0, "corn": 0.0, "orc": 0}, "rcode": "SF-DGH-SME-BTR", "net": 197.4, "total": 228.675, "ing": [["دقيق", 150, 1], ["شورتنج", 31.5, 1], ["سكر", 34.5, 1], ["ملح طعام", 0.1, 0], ["بيكربونات صوديوم", 1, 0], ["بيكربونات أمونيوم", 3, 0], ["فركتوز", 7.5, 1], ["إسنس فانيليا", 0.05, 0], ["إسنس زبدة", 0.275, 0], ["شرش لبن", 0.6, 0], ["بيروفوسفات صوديوم", 0.15, 0]]}, "SME-CIN": {"code": "FG-SME-CIN", "name": "سماش تصدير قرفة", "rows": 15, "target": 6.85, "tol": 0.1, "guessW": false, "zones": [220, 240, 235, 210], "speed": 45, "recipe": {"flour": 3.0, "sugar": 30, "short": 1.24, "fruc": 7.5, "ghee": 0.0, "butter": 0.0, "honey": 5, "corn": 0.0, "orc": 0}, "rcode": "SF-DGH-SME-CIN", "net": 197.247, "total": 229.25, "ing": [["دقيق", 150, 1], ["شورتنج", 31, 1], ["سكر", 30, 1], ["ملح طعام", 0.05, 0], ["بيكربونات صوديوم", 1, 0], ["بيكربونات أمونيوم", 3, 0], ["فركتوز", 7.5, 1], ["إسنس قرفة", 0.15, 0], ["قرفة", 0.8, 0], ["شرش لبن", 0.6, 0], ["بيروفوسفات صوديوم", 0.15, 0], ["عسل أسود", 5, 1]]}, "MX-VAN": {"code": "FG-MX-VAN", "name": "ماكسيمام ويفر فانيليا", "rows": 15, "target": 6.5, "tol": 0.1, "guessW": true, "zones": [180, 185, 185, 180], "speed": 30, "recipe": {"flour": 1.0, "sugar": 0, "short": 0.0, "fruc": 0, "ghee": 0.0, "butter": 0.0, "honey": 0, "corn": 0.0, "orc": 0}, "rcode": "SF-BAT-WF", "net": 36, "total": 51.68, "ing": [["دقيق", 50, 1], ["ملح طعام", 0.15, 0], ["بيكربونات صوديوم", 0.18, 0], ["بيكربونات أمونيوم", 0.05, 0], ["لسيثين", 0.5, 0], ["زيت أولين", 0.8, 0]], "ccode": "SF-CRM-MX-VAN", "cname": "كريمة ماكسيمام فانيليا", "cnet": 82.144, "cing": [["شورتنج", 30], ["سكر", 45], ["فانيليا بودر", 0.12], ["لبن منزوع الدسم", 6], ["لسيثين", 0.2], ["نشا ذرة", 2.5]]}, "MX-CHO": {"code": "FG-MX-CHO", "name": "ماكسيمام ويفر شيكولاتة", "rows": 15, "target": 6.5, "tol": 0.1, "guessW": true, "zones": [180, 185, 185, 180], "speed": 30, "recipe": {"flour": 1.0, "sugar": 0, "short": 0.0, "fruc": 0, "ghee": 0.0, "butter": 0.0, "honey": 0, "corn": 0.0, "orc": 0}, "rcode": "SF-BAT-WF", "net": 36, "total": 51.68, "ing": [["دقيق", 50, 1], ["ملح طعام", 0.15, 0], ["بيكربونات صوديوم", 0.18, 0], ["بيكربونات أمونيوم", 0.05, 0], ["لسيثين", 0.5, 0], ["زيت أولين", 0.8, 0]], "ccode": "SF-CRM-MX-CHO", "cname": "كريمة ماكسيمام شيكولاتة", "cnet": 94.648, "cing": [["شورتنج", 33], ["سكر", 55], ["ملح طعام", 0.2], ["إسنس لبن", 0.18], ["شرش لبن", 1.5], ["لبن منزوع الدسم", 1.5], ["لسيثين", 0.18], ["كاكاو تيبكو", 5], ["فانيليا كريستال", 0.02]]}, "KW-VAN": {"code": "FG-KW-VAN", "name": "كوكا ويفر فانيليا", "rows": 15, "target": 6.5, "tol": 0.1, "guessW": true, "zones": [180, 185, 185, 180], "speed": 30, "recipe": {"flour": 1.0, "sugar": 0, "short": 0.0, "fruc": 0, "ghee": 0.0, "butter": 0.0, "honey": 0, "corn": 0.0, "orc": 0}, "rcode": "SF-BAT-WF", "net": 36, "total": 51.68, "ing": [["دقيق", 50, 1], ["ملح طعام", 0.15, 0], ["بيكربونات صوديوم", 0.18, 0], ["بيكربونات أمونيوم", 0.05, 0], ["لسيثين", 0.5, 0], ["زيت أولين", 0.8, 0]], "ccode": "SF-CRM-KW-VAN", "cname": "كريمة كوكا ويفر فانيليا", "cnet": 129.703, "cing": [["شورتنج", 37.5], ["سكر", 93.75], ["فانيليا بودر", 0.3], ["إسنس لبن", 0.3], ["لسيثين", 0.5]]}, "KW-STR": {"code": "FG-KW-STR", "name": "كوكا ويفر فراولة", "rows": 15, "target": 6.5, "tol": 0.1, "guessW": true, "zones": [180, 185, 185, 180], "speed": 30, "recipe": {"flour": 1.0, "sugar": 0, "short": 0.0, "fruc": 0, "ghee": 0.0, "butter": 0.0, "honey": 0, "corn": 0.0, "orc": 0}, "rcode": "SF-BAT-WF", "net": 36, "total": 51.68, "ing": [["دقيق", 50, 1], ["ملح طعام", 0.15, 0], ["بيكربونات صوديوم", 0.18, 0], ["بيكربونات أمونيوم", 0.05, 0], ["لسيثين", 0.5, 0], ["زيت أولين", 0.8, 0]], "ccode": "SF-CRM-KW-STR", "cname": "كريمة كوكا ويفر فراولة", "cnet": 130.144, "cing": [["شورتنج", 37.5], ["سكر", 93.75], ["فانيليا بودر", 0.2], ["مكسب طعم فراولة", 0.3], ["إسنس لبن", 0.3], ["لون أحمر", 0.25], ["لسيثين", 0.5]]}, "KW-CHO": {"code": "FG-KW-CHO", "name": "كوكا ويفر شيكولاتة", "rows": 15, "target": 6.5, "tol": 0.1, "guessW": true, "zones": [180, 185, 185, 180], "speed": 30, "recipe": {"flour": 1.0, "sugar": 0, "short": 0.0, "fruc": 0, "ghee": 0.0, "butter": 0.0, "honey": 0, "corn": 0.0, "orc": 0}, "rcode": "SF-BAT-WF", "net": 36, "total": 51.68, "ing": [["دقيق", 50, 1], ["ملح طعام", 0.15, 0], ["بيكربونات صوديوم", 0.18, 0], ["بيكربونات أمونيوم", 0.05, 0], ["لسيثين", 0.5, 0], ["زيت أولين", 0.8, 0]], "ccode": "SF-CRM-KW-CHO", "cname": "كريمة كوكا ويفر شيكولاتة", "cnet": 134.726, "cing": [["شورتنج", 37.5], ["سكر", 93.75], ["ملح طعام", 0.05], ["فانيليا بودر", 0.125], ["مكسب طعم كاكاو", 0.25], ["كاكاو شعبي", 3], ["إسنس لبن", 0.3], ["لسيثين", 0.5], ["كاكاو تيبكو", 2]]}};
var BIS_PRODUCTS = ["RB-BTR", "RB-ORG", "RB-CNT", "RB-MLK", "KK", "SB-PLN", "SB-CCO", "PL-BTR", "SML-VAN", "SML-BTR", "SML-CIN", "SME-VAN", "SME-BTR", "SME-CIN"], WF_PRODUCTS = ["MX-VAN", "MX-CHO", "KW-VAN", "KW-STR", "KW-CHO"];
var LINES = [
  { id: 's1', code: 'S1', name: 'سادة 1', sub: 'خط البسكويت السادة الأول', products: BIS_PRODUCTS, start: [7, 30] },
  { id: 's2', code: 'S2', name: 'سادة 2', sub: 'خط البسكويت السادة التاني', products: BIS_PRODUCTS, start: [7, 30] },
  { id: 'w', code: 'WF', name: 'ويفر', sub: 'خط الويفر', products: WF_PRODUCTS, start: [7, 0] }
];
var MATS = { flour: { name: 'دقيق', unit: 'شيكارة', step: 1 }, sugar: { name: 'سكر', unit: 'كجم', step: 50 }, short: { name: 'شورتنج', unit: 'كرتونة', step: 1 }, fruc: { name: 'فركتوز', unit: 'كجم', step: 25 }, ghee: { name: 'سمنة جنة', unit: 'صفيحة', step: 1 }, butter: { name: 'زبدة', unit: 'كرتونة', step: 1 }, honey: { name: 'عسل أسود', unit: 'كجم', step: 5 }, corn: { name: 'دقيق ذرة', unit: 'شيكارة', step: 1 }, orc: { name: 'مركز برتقال', unit: 'كجم', step: 10 } };
var MAT_KEYS = ['flour', 'sugar', 'short', 'fruc', 'ghee', 'butter', 'honey', 'corn', 'orc'];
// وزن السكرتة والكنسة: بعد بداية الوردية بـ 4 و8 و12 ساعة (3 مرات)
// قاعدة المالك 24 ديسمبر: أي حاجة بتتوزن لازم معاها صورة قراية الميزان · العبوات الكاملة (شيكارة، كرتونة، صفيحة) بتتعد ومش بتتوزن
var PACK_KG = { flour: 50, corn: 50, short: 25, butter: 25, ghee: 11 };
function shotsText(n) { return n === 1 ? 'صورة ميزان' : n === 2 ? 'صورتين ميزان' : n + (n <= 10 ? ' صور ميزان' : ' صورة ميزان'); }
// بداية الوردية: سادة 1 و2 الساعة 7:30، الويفر 7:00
function isWeighHour(h, start) { var d = (h - start + 24) % 24; return d > 0 && d <= 12 && d % 4 === 0; }
// سكرتة العجين بتترجع في الشغل، فبتتوزن مرة واحدة في آخر لفة، واللي فاضل هو رصيد بداية اليوم اللي بعده (المالك 18 ديسمبر)
function isLastHour(h, start) { return (h - start + 24) % 24 === 12; }
// الفرن: 4 زونات علوي + 4 سفلي (السفلي مؤقتاً أقل بـ 20 درجة لحد ما توصل الأرقام الحقيقية)
// المرجع: متوسط تسجيلات العجانين لكل منتج على المدى الطويل (المالك 17 ديسمبر)؛ القيم الأولى للتجربة بس
function refOf(s, key) { var P = PRODUCTS[key], o = s.ref && s.ref[key]; return o || { z: allZones(P), sp: P.speed, n: 40 }; }
function allZones(P) { return P.zones.concat(P.zones.map(function (t) { return t - 20; })); }
function zoneName(i) { return i < 4 ? 'علوي ' + (i + 1) : 'سفلي ' + (i - 3); }
var REASONS = ['خطة الإنتاج', 'خامة ناقصة', 'طلب عميل', 'أخرى'];
// المستخدمين الحقيقيين (المالك 20 ديسمبر): العجانين تحت مشرف المعاجن، والمشرف يقدر يسجل اللي العجان بيسجله · الأرقام السرية للتجربة بس
var USERS = [{ name: 'سيد خميس', job: 'عجان سادة 1', code: 'E-0012', pin: '12345', device: 'this' }, { name: 'إبراهيم طلعت', job: 'عجان سادة 2', code: 'E-0013', pin: '23456', device: 'other' }, { name: 'عماد شوقي', job: 'عجان ويفر (العجين والأفران)', code: 'E-0014', pin: '34567', device: null }, { name: 'الأسطى حمدان عبد المنعم', job: 'عجان ويفر (الكريمة)', code: 'E-0015', pin: '45678', device: null }, { name: 'محمود عبد الحليم', job: 'مشرف المعاجن', code: 'E-0041', pin: '56789', device: null }];
// الورديات: 12 ساعة · وردية النهار بس دلوقتي (وردية الليل اختيار جاهز لما تتفتح)
function shiftText(L) { var st = L.start, h = st[0], m = st[1] < 10 ? '0' + st[1] : st[1]; return 'وردية النهار ' + h + ':' + m + ' ص–' + h + ':' + m + ' م'; }
// ===== أكواد الأحداث وتوجيه التنبيهات (حسب جدول التوجيه في الدليل) =====
var FK = {
  MEC: { name: 'ميكانيكا', code: 'EVT-FLT-MEC', to: 'فنيين الميكانيكا، مدير الصيانة (متولي أبو رجب)، مدير الإنتاج (م. أحمد قطب)، مدير التخطيط (م. محمد عطية)' },
  ELC: { name: 'كهربا', code: 'EVT-FLT-ELC', to: 'فنيين الكهربا، مدير الصيانة (متولي أبو رجب)، مدير الإنتاج (م. أحمد قطب)، مدير التخطيط (م. محمد عطية)' },
  CTL: { name: 'تحكم (شاشة أو حساس)', code: 'EVT-FLT-CTL', to: 'فنيين الكهربا، مدير الصيانة (متولي أبو رجب)، مدير الإنتاج (م. أحمد قطب)، مدير التخطيط (م. محمد عطية)' },
  GAS: { name: 'غاز', code: 'EVT-FLT-GAS', to: 'مدير الصيانة (متولي أبو رجب)، السلامة والصحة المهنية، مدير الإنتاج (م. أحمد قطب)، المدير العام' },
  UNK: { name: 'مش متأكد', code: 'EVT-FLT-UNK', to: 'مدير الصيانة متولي أبو رجب (يحدد النوع ويبعته للفني)، مدير الإنتاج (م. أحمد قطب)' }
};
// نوع الأعطال اللي ممكن تحصل في كل ماكينة (مبدئي لحد ما ييجي إكسل الماكينات)
function machKinds(mach, line) {
  var k = { 'الفرن': line === 'w' ? ['MEC', 'ELC', 'CTL', 'GAS'] : ['MEC', 'ELC', 'CTL'], 'رأس التشكيل': ['MEC', 'ELC', 'CTL'], 'كاشف المعادن': ['ELC', 'CTL'], 'الفراكة': ['MEC', 'ELC', 'CTL'], 'السير الناقل': ['MEC', 'ELC'], 'الكمبروسر': ['MEC', 'ELC', 'CTL'], 'التغليف': ['MEC', 'ELC', 'CTL'], 'أخرى': ['MEC', 'ELC', 'CTL', 'GAS'] }[mach] || ['MEC', 'ELC'];
  return k.concat(['UNK']);
}
var EVT = {
  STOP: { code: 'EVT-LINE-STOP', to: 'مدير الإنتاج (م. أحمد قطب)، مدير التخطيط (م. محمد عطية)، المشرف (محمود عبد الحليم)' },
  OOR: { code: 'EVT-QC-OOR', to: 'مهندس الخط (م. نبيل للسادة · م. أحمد خالد للويفر)، الجودة (هدير خالد)، المشرف (محمود عبد الحليم)' },
  LOW: { code: 'EVT-STK-LOW', to: 'مسؤول غرفة التوزين، مدير المخازن (محمد عبد اللطيف)، مدير الإنتاج (م. أحمد قطب)' },
  ABS: { code: 'EVT-ATT-ABS', to: 'المشرف المباشر (محمود عبد الحليم)، الموارد البشرية (ياسمين أشرف)' },
  LV: { code: 'EVT-LV-REQ', to: 'المشرف المباشر (محمود عبد الحليم)' },
  PN: { code: 'EVT-PN-REQ', to: 'مدير الإنتاج (م. أحمد قطب)، الموارد البشرية (ياسمين أشرف)' },
  NOP: { code: 'EVT-ATT-NOP', to: 'المشرف المباشر (محمود عبد الحليم)، مدير الإنتاج (م. أحمد قطب)، الموارد البشرية (ياسمين أشرف)' },
  BRK: { code: 'EVT-ATT-BRK', to: 'المشرف المباشر (محمود عبد الحليم)، الموارد البشرية (ياسمين أشرف)' },
  RED: { code: 'EVT-PN-RED', to: 'مدير الإنتاج (م. أحمد قطب)، الموارد البشرية (ياسمين أشرف)' },
  LABREQ: { code: 'EVT-LAB-REQ', to: 'م. أحمد قطب مدير الإنتاج (أو نائبه م. إكرامي)، رئيس الوردية (محمود سلومة)' },
  LABMOV: { code: 'EVT-LAB-MOV', to: 'المشرفين الاتنين، رئيس الوردية (محمود سلومة)، الموارد البشرية (ياسمين أشرف)' },
  STKREQ: { code: 'EVT-STK-REQ', to: 'مدير المخازن (محمد عبد اللطيف)، غرفة الوزن (للوزنات)، غرفة التحضير، مدير الإنتاج (م. أحمد قطب)' },
  PLNNEW: { code: 'EVT-PLN-NEW', to: 'العجان، مشرف الخط (محمود عبد الحليم)' },
  PLNACK: { code: 'EVT-PLN-ACK', to: 'مدير الإنتاج (م. أحمد قطب)' },
  PLNLAG: { code: 'EVT-PLN-LAG', to: 'مدير الإنتاج (م. أحمد قطب)، مدير التخطيط (م. محمد عطية)، مشرف الخط (محمود عبد الحليم)' },
  CLN: { code: 'EVT-CLN-NOK', to: 'مشرف المعاجن محمود عبد الحليم، مهندس الخط (لو فضلت ساعة: م. إكرامي)' }
};
// النضافة: العجان مسئول عن نضافة المعجن ومكانه، وبيأكدها في جولة كل ساعة (المالك، 20 ديسمبر)
var CLN_WHAT = ['دقيق أو سكر على الأرض', 'عجين أو سكرتة', 'زيت أو سمنة', 'أكياس وكراتين فاضية', 'العجانة نفسها من بره'];
// ===== خطة الإنتاج (من مدير الإنتاج PRD-2-MGR؛ الأسبوعية من مدير الإنتاج أو مدير التخطيط PLN-2-MGR) =====
// كل الأرقام للعرض بس لحد ما المدير يبعت الخطة الحقيقية: زمن العجنة ومدد الغسيل وتغيير الإسطمبة تخمين
// مدد التوقفات (المالك 19 ديسمبر): غسيل 15 د، تغيير إسطمبة 25 د، وبيحصلوا في نفس الوقت (التوقف = الأطول)
// لو المنتج الجاي على نفس الإسطمبة: غسيل بس. نضافة آخر اليوم 15 د (المالك 19 ديسمبر)
var CHG = { clean: { name: 'نضافة', min: 15 }, wash: { name: 'غسيل المعجن', min: 15 }, mold: { name: 'تغيير إسطمبة', min: 25 }, endc: { name: 'نضافة آخر اليوم', min: 15 } };
// الإسطمبات (المالك 19 ديسمبر)
var MOULDS = { 'MLD-RB-RND': 'ريتش مدور صغير', 'MLD-RB-RCT': 'ريتش بيك مستطيل', 'MLD-SM': 'سماش', 'MLD-MX-RCT': 'ماكس مستطيل', 'MLD-SB-VAR': 'السايب (إسطمبات متنوعة)', 'MLD-KZ': 'كيميتزو', 'MLD-KK': 'كوكا' };
var MOULD_OF = { 'KK': 'MLD-KK', 'RB-BTR': 'MLD-RB-RND', 'RB-ORG': 'MLD-RB-RCT', 'RB-CNT': 'MLD-RB-RCT', 'RB-MLK': 'MLD-RB-RCT', 'SML-VAN': 'MLD-SM', 'SML-BTR': 'MLD-SM', 'SML-CIN': 'MLD-SM', 'SME-VAN': 'MLD-SM', 'SME-BTR': 'MLD-SM', 'SME-CIN': 'MLD-SM', 'PL-BTR': 'MLD-MX-RCT', 'SB-PLN': 'MLD-SB-VAR', 'SB-CCO': 'MLD-SB-VAR' };
// التوقف بين منتجين بيتحسب لوحده من الإسطمبات
function autoChg(a, b, line) {
  if (line === 'w') return { chg: ['wash'], why: 'تغيير المنتج' };
  var ma = MOULD_OF[a], mb = MOULD_OF[b], nm = function (m, p) { return m ? MOULDS[m] : 'إسطمبة ' + ((PRODUCTS[p] || {}).name || p) + ' (لسه مش متحددة)'; };
  if (ma && ma === mb && ma !== 'MLD-SB-VAR') return { chg: ['wash'], why: 'نفس الإسطمبة (' + MOULDS[ma] + ') · غسيل بس' };
  return { chg: ['mold', 'wash'], par: true, why: 'إسطمبة ' + nm(ma, a) + ' ← ' + nm(mb, b) };
}
var PLAN = {
  s1: { by: 'م. أحمد قطب · مدير الإنتاج PRD-2-MGR', ver: 2, sent: '6:50 ص', change: 'زوّد ريتش بيك برتقال من 16 لـ 20 عجنة',
    items: [
      { p: 'RB-BTR', n: 30, cyc: 11, note: '' },
      { chg: 'auto' },
      { p: 'RB-ORG', n: 20, cyc: 11, note: 'مركز البرتقال 2.5 كجم في كل عجنة · اتأكد من رصيد غرفة التحضير' },
      { chg: 'auto' },
      { p: 'RB-CNT', n: 5, cyc: 11, note: 'تشغيلة صغيرة تكمّل طلبية' },
      { chg: ['endc'], why: 'آخر اليوم' }
    ] },
  s2: { by: 'م. أحمد قطب · مدير الإنتاج PRD-2-MGR', ver: 1, sent: '6:45 ص', change: '',
    items: [
      { p: 'SML-VAN', n: 28, cyc: 12, note: '' },
      { chg: 'auto' },
      { p: 'SML-CIN', n: 22, cyc: 12, note: '' },
      { chg: 'auto' },
      { p: 'KK', n: 3, cyc: 12, note: 'تجربة تشغيل' }
    ] },
  w: { by: 'م. أحمد قطب · مدير الإنتاج PRD-2-MGR', ver: 1, sent: '6:30 ص', change: '',
    items: [
      { p: 'MX-VAN', n: 24, cyc: 15, note: '' },
      { chg: 'auto' },
      { p: 'MX-CHO', n: 20, cyc: 15, note: '' },
      { chg: ['endc'], why: 'آخر اليوم' }
    ] }
};
var WEEK = {
  by: 'م. محمد عطية · مدير التخطيط PLN-2-MGR · اعتمدها م. أحمد قطب', days: [
    { d: 'السبت', s1: 'ريتش بيك زبدة 55', s2: 'سماش محلي فانيليا 50', w: 'ماكسيمام فانيليا 44' },
    { d: 'الأحد', s1: 'ريتش بيك زبدة 30 · برتقال 20 · جوز هند 5', s2: 'سماش محلي فانيليا 28 · قرفة 22 · كوكا 3', w: 'ماكسيمام فانيليا 24 · شيكولاتة 20', today: true },
    { d: 'الاتنين', s1: 'ريتش بيك حليب 40 · زبدة 15', s2: 'كوكا 50', w: 'كوكا ويفر فانيليا 40' },
    { d: 'التلات', s1: 'بلانيت زبدة 50 (طلبية فرايداي)', s2: 'سماش تصدير فانيليا 50', w: 'كوكا ويفر شيكولاتة 40' },
    { d: 'الأربع', s1: 'بلانيت زبدة 25 · ريتش بيك زبدة 25', s2: 'سايب سادة 30 · كاكاو 20', w: 'كوكا ويفر فراولة 40' },
    { d: 'الخميس', s1: 'ريتش بيك زبدة 55', s2: 'سماش محلي زبدة 50', w: 'ماكسيمام فانيليا 44' },
    { d: 'الجمعة', s1: 'راحة', s2: 'راحة', w: 'راحة', off: true }
  ] };
// أوقات العجنات اللي اتسجلت النهارده (للعرض: 14 عجنة لحد 10:35)
var DEMO_TIMES = [462, 473, 484, 495, 506, 517, 543, 565, 576, 587, 598, 609, 620, 635];
var LAG_N = 3; // لو التأخير وصل 3 عجنات بيروح تنبيه
function fmtAP(m) { m = ((m % 1440) + 1440) % 1440; return fmtMin(m) + (m < 720 ? ' ص' : ' م'); }
function chgMin(c) { return c.par ? Math.max.apply(null, c.chg.map(function (k) { return CHG[k].min; })) : c.chg.reduce(function (a, k) { return a + CHG[k].min; }, 0); }
function planSegs(pl, start, line) {
  var t = start, out = [];
  pl.items.forEach(function (it, i) {
    if (it.chg === 'auto') it = autoChg((pl.items[i - 1] || {}).p, (pl.items[i + 1] || {}).p, line);
    if (it.chg) { var m = chgMin(it); out.push({ i: i, chg: true, from: t, to: t + m, it: it }); t += m; }
    else { out.push({ i: i, chg: false, from: t, to: t + it.n * it.cyc, it: it }); t += it.n * it.cyc; }
  });
  return out;
}
function expAt(segs, t) {
  return segs.reduce(function (a, g) { if (g.chg || t <= g.from) return a; return a + Math.min(g.it.n, Math.floor((t - g.from) / g.it.cyc)); }, 0);
}

function evtTxt(e) { return ' · تنبيه ' + e.code + ' ← ' + e.to; }
var INIT_LOG = [
  { t: '10:35', text: 'اتسجلت عجنة 14 · سكرتة بسكوت 10 كجم · سكرتة عجين 0 كجم', sent: true },
  { t: '10:19', text: 'اتسجلت عجنة 13 · سكرتة بسكوت 10 كجم · سكرتة عجين 5 كجم', sent: true },
  { t: '10:36', text: 'اتسجلت جولة الساعة 10:30 · علوي 3 عالي 247°', sent: true },
  { t: '10:02', text: 'اتسجلت عجنة 12 · سكرتة بسكوت 10 كجم · سكرتة عجين 0 كجم', sent: true },
  { t: '9:36', text: 'اتسجلت جولة الساعة 9:30', sent: true }
];
// ===== التنبيه الصوتي =====
var AC = null;
function unlockAudio() { try { if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); } catch (e) {} }
function beep(freqs, dur, gap) {
  unlockAudio(); if (!AC) return;
  var t0 = AC.currentTime + 0.05;
  freqs.forEach(function (f, i) {
    var o = AC.createOscillator(), g = AC.createGain(), st = t0 + i * (dur + gap);
    o.type = 'square'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, st); g.gain.exponentialRampToValueAtTime(0.25, st + 0.02);
    g.gain.setValueAtTime(0.25, st + dur - 0.05); g.gain.exponentialRampToValueAtTime(0.0001, st + dur);
    o.connect(g); g.connect(AC.destination); o.start(st); o.stop(st + dur + 0.02);
  });
  try { if (navigator.vibrate) navigator.vibrate([300, 150, 300, 150, 300]); } catch (e) {}
}
// الجولة: 3 صفارات قصيرة · الجرد: نغمة أطول طالعة ونازلة مرتين
function soundRound() { beep([1000, 1000, 1000], 0.22, 0.12); }
function soundCount() { beep([700, 1050, 700, 1050], 0.4, 0.08); }
// ===== التوقفات =====
var STOP_TYPES = ['عطل', 'غسيل', 'تغيير منتج', 'تغيير إسطمبة', 'نقص خامات', 'انقطاع كهربا', 'صيانة مخططة', 'أخرى'];
var MACHS = {
  s: ['طاحونة السكر', 'طاحونة البسكوت', 'طاحونة السكارتة', 'المنخل', 'العجانة', 'الفراكة', 'السير الناقل', 'رأس التشكيل', 'الفرن', 'الرصاص', 'التغليف', 'كاشف المعادن', 'الكمبروسر', 'المولد', 'أخرى'],
  w: ['طاحونة الريورك', 'طاحونة الكريمة', 'الفرن', 'الكمبروسر', 'المولد', 'أخرى']
};
function nowMin() { var d = new Date(); return d.getHours() * 60 + d.getMinutes(); }
function fmtMin(m) { m = ((m % 1440) + 1440) % 1440; var h = Math.floor(m / 60), mm = m % 60; return (h % 12 || 12) + ':' + (mm < 10 ? '0' : '') + mm; }
function fmtDur(m) { m = Math.max(0, Math.round(m)); var h = Math.floor(m / 60), mm = m % 60; return h ? h + ' س ' + mm + ' د' : mm + ' د'; }
var COUNT_NAMES = ['جرد أول اليوم', 'جرد نص اليوم', 'جرد آخر اليوم'];
// الأرقام دايماً عربية 0-9: أي رقم هندي من كيبورد الموبايل بيتحول
function toEn(v) { return toDig(v).replace(/[\u066B\u060C,]/g, '.'); }
function toDig(v) { return String(v).replace(/[\u0660-\u0669]/g, function (c) { return String(c.charCodeAt(0) - 0x0660); }).replace(/[\u06F0-\u06F9]/g, function (c) { return String(c.charCodeAt(0) - 0x06F0); }); }
function sel(on) { return on ? { bg: '#0E6B63', fg: '#FFFFFF', bd: '#0E6B63', on: 'true' } : { bg: '#FFFFFF', fg: '#1B1B18', bd: '#D9D7D0', on: 'false' }; }
// ===== العمالة: أسماء حقيقية من كشوف العربيات (المالك 21 ديسمبر)، والوظيفة ومكان الشغل للعرض لحد ما يتحدد التوزيع · البراء من كشف مكتب أسامة =====
// كل عامل جنبه عربيته · التأخير بييجي من البوابة (الأمن)، العجان بيسجل حاضر أو غايب بس (المالك 17 ديسمبر)
var CREW = [
  { name: 'أدهم محمد عبد التواب', role: 'عامل تعبئة', bus: 'الشيخ مصطفى', svc: 84, pat: 3 }, { name: 'علي سالم عبد الرازق', role: 'مساعد عجان', bus: 'سمير رجب' }, { name: 'عبد الله سالم عبد الرازق', role: 'عامل فرن', bus: 'سمير رجب' },
  { name: 'محمد أحمد ناصر', role: 'عامل تشكيل', bus: 'الحي السادس' }, { name: 'زياد رضا كمال', role: 'عامل تعبئة', bus: 'الشيخ مصطفى', gateLate: 12 }, { name: 'محمد أيمن عبد العزيز', role: 'عامل تعبئة', bus: 'الحي الاتناشر' },
  { name: 'شروق عطية', role: 'عاملة تعبئة', bus: 'ابشواي بنات', ann: 4 }, { name: 'حليمة علي إدريس', role: 'عاملة نظافة', bus: 'مكتب البراء' }, { name: 'أحمد محمود عوض', role: 'مساعد عجان', bus: 'سمير رجب', svc: 4 },
  { name: 'حازم عثمان عبد العاطي', role: 'عامل تشكيل', bus: 'الحي السادس' }, { name: 'طه أحمد سلطان', role: 'عامل فرن', bus: 'الشيخ مصطفى' }, { name: 'أحمد صلاح سالم', role: 'عامل ستاكر', bus: 'الحي الاتناشر', ann: 0, cas: 0 },
  { name: 'بسمة عوض', role: 'عاملة تعبئة', bus: 'ابشواي بنات' }, { name: 'مصطفى محمود عوض', role: 'عامل خامات', bus: 'سمير رجب' }, { name: 'صفاء عبد اللازم عبد الرحمن', role: 'عاملة نظافة', bus: 'مكتب البراء' }
];
// ركاب العربيات اللي مش في قايمة المعجن (من شاشة الأمن، أسماء للعرض) · العجان يضيف منهم
var BUS_POOL = {
  'الشيخ مصطفى': [{ name: 'مصطفى منصور عبد العزيز', role: 'عامل تعبئة' }, { name: 'يوسف عوض عبد العزيز', role: 'عامل خامات' }, { name: 'محمد عوض عبد العزيز', role: 'عامل تعبئة' }],
  'ابشواي بنات': [{ name: 'حبيبة عبد التواب', role: 'عاملة تعبئة' }, { name: 'ابتسام شريف السيد', role: 'عاملة تعبئة' }],
  'سمير رجب': [{ name: 'محمد حجاج عبد الهادي', role: 'عامل تشكيل' }, { name: 'عبد الرحمن جمال عبد العظيم', role: 'عامل تعبئة' }],
  'الحي السادس': [{ name: 'عصام الدين قنديل', role: 'مساعد عجان' }, { name: 'أحمد محسن حسين', role: 'عامل ستاكر' }],
  'الحي الاتناشر': [{ name: 'محمد رفعت سعيد', role: 'عامل تعبئة' }, { name: 'محمد مصطفى محمد', role: 'عامل نظافة' }],
  'مكتب البراء': [{ name: 'خالدة علي يوسف', role: 'عاملة نظافة' }, { name: 'عبد الله منصور أبو الفتوح', role: 'عامل إنتاج' }]
};
// الخروج أثناء الوردية (المالك 17 ديسمبر): العجان بيسجل الخروج والرجوع بس
// البريك ساعة في اليوم مقسمة براحتهم + صلاتين 10 دقايق + الحمام 10 دقايق في المرة (المالك)، والزيادة بتتحسب تأخير
var NOPERM = 'بدون إذن'; // المالك 24 ديسمبر: اللي يمشي ويسيب المكان من غير إذن، كل مدته بتتحسب تأخير
var OUT_KINDS = ['بريك', 'حمام', 'صلاة', 'سيجارة'], BREAK_MAX = 60, PRAY_MAX = 10, PRAY_N = 2, WC_MAX = 10, CIG_MAX = 5, CIG_N = 3; // السيجارة 5 دقايق في المرة و3 مرات في اليوم (المالك 17 ديسمبر)، اللي بعد التالتة كلها تأخير
// تخفيف أو إلغاء الجزاء: بعد أسبوعين من غير ما المخالفة تتكرر والأداء يتحسن، والطلب بيروح للاعتماد
var PN_CLEAN_DAYS = 14;
// ===== توزيع العمال «مجمّع العمالة» (المالك 18 ديسمبر · هيكل مبدئي، الأرقام والأسماء للعرض لحد ما تيجي الإكسيلات) =====
// كل عامل له عنبر أصلي · اللي زيادة أو خطه خلص أو من البراء من غير تخصيص بيدخل المجمّع
// المشرف بيطلب عمال ← مدير الإنتاج (أو نائبه لو غايب) يوافق ويختار مين ← المشرف الأول يسلّم والتاني يستلم، والساعات تتحسب على العنبر الجديد
var LAB = { boss: 'م. أحمد قطب · مدير الإنتاج PRD-2-MGR', deputy: 'م. إكرامي (نائب مدير الإنتاج)', chief: 'رئيس الوردية محمود سلومة' };
var WARD_NEED = { s1: { need: 15, min: 12 }, s2: { need: 15, min: 12 }, w: { need: 12, min: 10 } };
var LAB_REASONS = ['غياب', 'ضغط شغل', 'صنف جديد', 'تنضيف أو صيانة'];
var LAB_DURS = ['الوردية كلها', '4 ساعات', 'ساعتين'];
var POOL = [
  { name: 'محمود وليد سلطان', role: 'مساعد عجان', skills: ['معجن'], src: 'خطه خلص · سادة 2' },
  { name: 'كريم أحمد دياب', role: 'عامل ستاكر', skills: ['معجن', 'تغليف'], src: 'زيادة واحد في الويفر' },
  { name: 'أحمد عبد المنعم حسن', role: 'عامل إنتاج', skills: ['تغليف', 'نظافة'], src: 'مكتب البراء · مش متخصص لعنبر' }
];
// الساعات (المالك 17 ديسمبر): يوم الشغل 8 ساعات، الوردية 12 ساعة فالباقي إضافي · ساعة الإضافي = 1.35 ساعة على الأساسي
// الأساسي = 70% من الراتب الكلي، والراتب على 30 يوم مدفوعة · العجان بيشوف الساعات بس، الفلوس عند الموارد البشرية والإدارة
var DAY_MIN = 480, SHIFT_MIN = 720, OT_RATE = 1.35;
function hm(m) { m = Math.max(0, Math.round(m)); return Math.floor(m / 60) + ':' + (m % 60 < 10 ? '0' : '') + (m % 60); }
// أنواع الإجازات من لايحة الإجازات في المصنع
var LV_TYPES = ['سنوية', 'عارضة', 'مرضية', 'وفاة', 'أبوة', 'امتحانات', 'حج', 'مخالطة مريض معدي', 'بدون أجر'];
// شروط لايحة الإجازات (البند التاني والرابع): الطلب اللي مش مستوفي الشروط مايتبعتش أصلاً (المالك 17 ديسمبر)
// الجمعة يوم الراحة (تأكيد المالك) · السنوية يوم واحد ينفع تتطلب لبكره (المالك 17 ديسمبر) · بيانات الخدمة والأرصدة للعرض لحد ما تيجي من الموارد البشرية
var LV_MAX = { 'عارضة': 2, 'وفاة': 3, 'أبوة': 1, 'حج': 30, 'مخالطة مريض معدي': 90, 'مرضية': 30, 'سنوية': 30, 'امتحانات': 15, 'بدون أجر': 30 };
var LV_TODAY = ['عارضة', 'مرضية', 'وفاة', 'أبوة', 'مخالطة مريض معدي']; // طارئة: بتتبلغ في نفس اليوم قبل الوردية
var LV_DOCS = { 'سنوية': 'نموذج طلب الإجازة قبل ما تبدأ', 'عارضة': 'النموذج في أول يوم بعد الرجوع، وإلا اليوم يتحسب غياب', 'مرضية': 'تقرير طبي معتمد خلال يومين من الرجوع', 'وفاة': 'ما يثبت الوفاة خلال أسبوع من الرجوع (3 أيام للدرجة الأولى، يوم للتانية)', 'أبوة': 'شهادة الميلاد خلال أسبوع من الرجوع', 'امتحانات': 'جدول الامتحانات أو إفادة من جهة الدراسة قبل ما تبدأ', 'حج': 'ما يثبت قبول الحج قبل السفر', 'مخالطة مريض معدي': 'قرار الجهة الطبية بالمخالطة', 'بدون أجر': 'طلب مكتوب بالسبب والمدة' };
function workDaysBefore(start) { var n = 0, d = new Date(); for (var k = 0; k < start; k++) { var x = new Date(d); x.setDate(d.getDate() + k); if (x.getDay() !== 5) n++; } return n; }
function lvNoticeErr(type, days, start) {
  if (LV_TODAY.indexOf(type) >= 0) return start === 0 ? '' : 'إجازة ' + type + ' بتتبلغ في نفس اليوم قبل الوردية، مش بتتطلب مقدماً';
  var sd = new Date(); sd.setDate(sd.getDate() + start); if (sd.getDay() === 5) return 'الجمعة يوم الراحة، الإجازة تبدأ من يوم شغل';
  if (type === 'سنوية' && days === 1 && start < 1) return 'السنوية يوم واحد تتطلب من النهارده لبكره على الأقل، مش لنفس اليوم';
  if (type === 'سنوية' && days > 1 && days <= 3 && workDaysBefore(start) < 3) return 'السنوية من يومين لـ 3 أيام لازم تتطلب قبلها بـ 3 أيام عمل على الأقل';
  if (type === 'سنوية' && days > 3 && start < 15) return 'السنوية أكتر من 3 أيام لازم تتطلب قبلها بـ 15 يوم على الأقل';
  if (type === 'امتحانات' && start < 10) return 'الامتحانات لازم تتطلب قبلها بـ 10 أيام على الأقل';
  if (type === 'حج' && start < 60) return 'الحج لازم يتطلب قبلها بشهرين على الأقل';
  if (type === 'بدون أجر' && start < 15) return 'بدون أجر لازم تتطلب قبلها بـ 15 يوم على الأقل';
  return '';
}
function lvPathOf(type, days) {
  var a = 'المشرف المباشر ← مدير الإنتاج', hr = ' ← الموارد البشرية', gm = ' ← المدير العام';
  if (type === 'عارضة') return a + ' (اعتماد نهائي)' + hr + ' للتسجيل';
  if (type === 'سنوية') return days <= 3 ? a + ' (اعتماد نهائي)' + hr + ' للتسجيل' : a + hr + gm + ' (اعتماد نهائي)';
  if (type === 'مرضية') return days <= 3 ? a + hr + ' (اعتماد نهائي بعد التقرير الطبي)' : a + hr + gm + ' (اعتماد نهائي)';
  if (type === 'وفاة') return a + ' (اعتماد نهائي)' + hr + ' وإبلاغ المدير العام فوراً';
  return a + hr + gm + ' (اعتماد نهائي)';
}
// مخالفات وجزاءات (مبدئي لحد ما توصل لايحة الجزاءات بتاعة المصنع)
var PN_TYPES = ['تأخير', 'غياب من غير إذن', 'ساب مكانه في الشغل', 'ما لبسش مهمات الوقاية', 'مخالفة النظافة وسلامة الغذا', 'إهمال عمل هالك', 'تدخين في مكان ممنوع', 'استخدام التليفون جوه الصالة', 'رفض تعليمات', 'أخرى'];
var PN_LADDER = ['لفت نظر شفهي', 'إنذار كتابي', 'خصم ربع يوم', 'خصم نص يوم', 'خصم يوم', 'تحويل للتحقيق'];
var PN_PAST = [{ who: 5, type: 'ما لبسش مهمات الوقاية', day: -16, pen: 'إنذار كتابي', state: 'اتعتمد' }, { who: 2, type: 'تأخير', day: -9, pen: 'لفت نظر شفهي', state: 'اتعتمد' }, { who: 2, type: 'تأخير', day: -3, pen: 'إنذار كتابي', state: 'اتعتمد' }];
function dayLabel(off) { var d = new Date(); d.setDate(d.getDate() + off); return off === 0 ? 'النهارده' : off === 1 ? 'بكره' : DAYS[d.getDay()] + ' ' + d.getDate(); }
var DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
var MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
function dateText(d) { return DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear(); }
function timeText(d) { var h = d.getHours(), m = d.getMinutes(), h12 = h % 12 === 0 ? 12 : h % 12; return h12 + ':' + (m < 10 ? '0' + m : m) + (h < 12 ? ' ص' : ' م'); }
function clock() { var d = new Date(); var m = d.getMinutes(); return d.getHours() + ':' + (m < 10 ? '0' + m : m); }

class MixerApp extends AppRuntime.View {
  constructor(props) {
    super(props);
    this.state = {
      screen: 'login', user: 0, pin: '', pinErr: '', devices: USERS.map(function (u) { return u.device; }), online: true, log: INIT_LOG.slice(),
      product: 'RB-BTR', batch: 14, lastTime: '10:35', scrap: 10, batchTimes: DEMO_TIMES.slice(), planTab: 'day', planAck: '', planAckAt: '', planReqAt: '',
      stock: { flour: 36, sugar: 518, short: 9, fruc: 186, ghee: 7, butter: 1, honey: 0, corn: 0, orc: 60 }, ref: {}, barrels: { 'RB-BTR': 4, 'MX-VAN': 4 }, line: null,
      toast: '', prev: null, scrapD: 0, stops: [{ type: 'تغيير إسطمبة', mach: '', from: 8 * 60 + 40, to: 8 * 60 + 58 }, { type: 'عطل', mach: 'الرصاص', from: 9 * 60 + 12, to: 9 * 60 + 21 }], stopType: '', stopMach: '', faultKind: '', stopAgo: 0, stopErr: '', faults: [], faultStops: '', zoneSel: -1, zoneFresh: true,
      addOpen: false, addBus: '',
      labN: 1, labReason: '', labDur: '', labErr: '', labReqs: [{ n: 1, reason: 'غياب', dur: 'الوردية كلها', t: '7:50', state: 'wait' }],
      labMoves: [{ dir: 'out', who: 12, to: 'التغليف', why: 'التغليف عنده 2 غايبين', by: 'مدير الإنتاج', done: false }], att: ['غايب', 'غايب', 'غايب', 'غايب', 'غايب', 'غايب', null, 'غايب', 'غايب', 'غايب', 'غايب', 'غايب', 'غايب', 'غايب', 'غايب'], attSaved: false,
      outs: [], attErr: '', crewTab: 'att',
      leaves: [{ who: 6, type: 'سنوية', start: 0, days: 2, state: 'اتوافق عليها' }, { who: 3, type: 'سنوية', start: 5, days: 3, state: 'مستنية مدير الإنتاج' }],
      lvWho: -1, lvType: '', lvStart: -1, lvDays: 1, lvErr: '',
      pens: PN_PAST.slice(), pnWho: -1, pnType: '', pnDay: 0, pnPen: '', pnNote: '', pnErr: '', fixKind: '', fixIdx: -1, fixAgo: 0,
      roundHour: 11, alertMsg: '', alertTo: '', alertKey: '', sakOpen: 18, sakClose: '', wSak: '', wWaste: '', roundErr: '', addMat: 'flour', addStr: '', addErr: '', adjMode: 'add', subReason: '',
      newProduct: 'SML-VAN', reason: 'خطة الإنتاج', back: true,
      zones: ['221', '238', '247', '212', '203', '219', '214', '192'], speed: '46', weight: '', rows: '20', ovenShot: false, formShot: false, roundDone: false, cln: '', clnWhat: [], shots: {}, batErr: '', countErr: '',
      count: { flour: '', sugar: '', short: '', fruc: '', ghee: '', butter: '', honey: '', corn: '', orc: '' }
    };
  }
  snap() { var s = this.state; return JSON.parse(JSON.stringify({ batchTimes: s.batchTimes, batch: s.batch, lastTime: s.lastTime, stock: s.stock, barrels: s.barrels, product: s.product, stops: s.stops, faults: s.faults })); }
  componentDidMount() {
    var self = this;
    this.timer = setInterval(function () { self.checkAlerts(); self.forceUpdate(); }, 10000);
    this.onNet = function () { self.setNet(navigator.onLine !== false); };
    window.addEventListener('online', this.onNet);
    window.addEventListener('offline', this.onNet);
    this.onNet();
  }
  componentWillUnmount() {
    clearInterval(this.timer);
    window.removeEventListener('online', this.onNet);
    window.removeEventListener('offline', this.onNet);
  }
  setNet(on) {
    var s = this.state;
    if (on === s.online) return;
    if (!on) { this.setState({ online: false, toast: 'النت فصل · سجّل عادي وهيتبعت لما النت يرجع' }); return; }
    var n = s.log.filter(function (l) { return !l.sent; }).length;
    this.setState({ online: true, log: s.log.map(function (l) { return Object.assign({}, l, { sent: true }); }),
      toast: n ? 'رجع النت · اتبعت ' + n + ' تسجيلات' : s.toast });
  }
  checkAlerts() {
    var s = this.state;
    if (s.screen === 'login' || s.screen === 'register' || s.screen === 'line' || !s.line) return;
    var L = LINES.filter(function (l) { return l.id === s.line; })[0];
    var d = new Date(), now = d.getHours() * 60 + d.getMinutes(), start = L.start[0] * 60 + L.start[1];
    var since = (now - start + 1440) % 1440, key = d.toDateString() + ' ' + now;
    if (key === s.alertKey) return;
    var ci = [0, 360, 720].indexOf(since);
    var h12 = (d.getHours() % 12 || 12) + ':' + (d.getMinutes() < 10 ? '0' : '') + d.getMinutes();
    if (ci >= 0) { soundCount(); this.setState({ alertMsg: 'جه ميعاد ' + COUNT_NAMES[ci] + (ci > 0 ? ' وجولة الساعة ' + h12 : ''), alertTo: 'count', alertKey: key }); }
    else if (since > 0 && since <= 720 && since % 60 === 0) { soundRound(); this.setState({ alertMsg: 'جه ميعاد جولة الساعة ' + h12, alertTo: 'round', alertKey: key }); }
  }
  quickStop(type, nm) {
    var s = this.state;
    if (s.stops.some(function (x) { return x.to == null; })) return;
    this.commit({ prev: this.snap(), stops: s.stops.concat([{ type: type, mach: '', from: nm, to: null }]) },
      'الخط وقف الساعة ' + fmtMin(nm) + ' · ' + type + ' · دوس «رجع الشغل» لما الإنتاج يبدأ');
  }
  go(screen) { this.setState({ screen: screen, roundErr: '', toast: screen === 'home' ? this.state.toast : '' }); }
  componentDidUpdate(pp, ps) {
    // الصفحة بتطلع لفوق بس لما شاشة جديدة تتفتح، مش مع كل اختيار
    if (ps && ps.screen !== this.state.screen) { try { window.scrollTo(0, 0); } catch (e) {} }
  }
  commit(patch, text, toHome) {
    // بعد الحفظ الشاشة بتفضل مكانها عشان اللي بعده يتسجل على طول (قاعدة الدليل)
    var s = this.state, entry = { t: clock(), text: text, sent: s.online };
    this.setState(Object.assign({}, patch, { log: [entry].concat(s.log).slice(0, 40), screen: toHome ? 'home' : s.screen,
      toast: s.online ? text : text + ' · اتحفظ على الموبايل' }));
  }
  renderVals() {
    var s = this.state, self = this, P = PRODUCTS[s.product];
    var go = function (n) { return function () { self.go(n); }; };
    var noStopFault = s.stopType === 'عطل' && s.faultStops === 'no';
    var leaveOf = function (i) { return s.leaves.filter(function (r) { return r.who === i && r.state.indexOf('اتوافق') === 0 && r.start <= 0 && r.start + r.days > 0; })[0]; };
    var onLeaveToday = CREW.filter(function (c, i) { return !!leaveOf(i); });
    var live = function (r) { return r.state.indexOf('اترفض') < 0; };
    var lvCheck = function (who, type, start, days) {
      var e = [], c = CREW[who], svc = c.svc == null ? 36 : c.svc;
      var mine = s.leaves.filter(function (r) { return r.who === who && live(r); });
      var usedAnn = mine.filter(function (r) { return r.type === 'سنوية' || r.type === 'عارضة'; }).reduce(function (a, r) { return a + r.days; }, 0);
      var usedCas = mine.filter(function (r) { return r.type === 'عارضة'; }).reduce(function (a, r) { return a + r.days; }, 0);
      var ann = (c.ann == null ? 12 : c.ann) - usedAnn, cas = Math.min(c.cas == null ? 5 : c.cas, 7) - usedCas;
      var n = lvNoticeErr(type, days, start); if (n) e.push(n);
      if (days > (LV_MAX[type] || 30)) e.push('أقصى مدة لـ ' + type + ' ' + LV_MAX[type] + ' يوم');
      if ((type === 'سنوية' || type === 'عارضة') && svc < 6) e.push(c.name + ' لسه ماكملش 6 شهور في الشغل، فمالوش رصيد سنوي');
      else if ((type === 'سنوية' || type === 'عارضة') && days > ann) e.push('رصيده السنوي ' + Math.max(0, ann) + ' يوم بس');
      if (type === 'عارضة' && days > cas) e.push('رصيد العارضة ' + Math.max(0, cas) + ' يوم بس (7 في السنة)');
      if (type === 'أبوة' && (c.pat || 0) >= 3) e.push('خد إجازة الأبوة 3 مرات قبل كده، وده الحد الأقصى');
      if (type === 'حج' && svc < 60) e.push('الحج بعد 5 سنين خدمة متصلة');
      if (type === 'حج' && c.hajj) e.push('الحج مرة واحدة بس طول الخدمة');
      if (type === 'بدون أجر' && ann > 0) e.push('بدون أجر بس بعد ما رصيده السنوي يخلص (فاضله ' + ann + ' يوم)');
      if (mine.some(function (r) { return r.start < start + days && start < r.start + r.days; })) e.push('عنده إجازة تانية في نفس الأيام');
      if (type === 'سنوية' || type === 'بدون أجر') {
        var cap = Math.max(1, Math.floor(CREW.length * 0.1));
        for (var d = start; d < start + days; d++) {
          var off = s.leaves.filter(function (r) { return r.who !== who && live(r) && r.start <= d && d < r.start + r.days; });
          if (off.length >= cap) { e.push('يوم ' + dayLabel(d) + ' فيه ' + off.map(function (r) { return CREW[r.who].name; }).join('، ') + ' إجازة، ومايغيبش أكتر من ' + cap + ' من عمال المعجن (10%)'); break; }
        }
      }
      return { errs: e, ann: ann, cas: cas };
    };
    var movedOut = function (i) { return (s.labMoves || []).filter(function (m) { return m.dir === 'out' && m.who === i && m.done; })[0]; };
    var wardN = WARD_NEED[s.line] || WARD_NEED.s1;
    var wardHere = CREW.filter(function (c, i) { return !leaveOf(i) && s.att[i] === 'حاضر' && !movedOut(i); }).length;
    var labSug = CREW.some(function (c, i) { return s.att[i] === 'غايب'; }) ? 'غياب' : '';
    var labReason = s.labReason || labSug;
    var lvRes = s.lvWho >= 0 && s.lvType && s.lvStart >= 0 ? lvCheck(s.lvWho, s.lvType, s.lvStart, s.lvDays) : null;
    var nm0 = nowMin(), outs = s.outs || [];
    var dur = function (o) { return Math.max(0, ((o.to == null ? nm0 : o.to) - o.from + 1440) % 1440); };
    var openOut = function (i) { return outs.filter(function (o) { return o.who === i && o.to == null; })[0]; };
    var outSum = function (i) {
      var mine = outs.filter(function (o) { return o.who === i; }), br = 0, pr = 0, prOver = 0, wc = 0, cg = 0, np = 0;
      mine.forEach(function (o) { var d = dur(o); if (o.kind === NOPERM) { np++; prOver += d; } else if (o.kind === 'بريك') br += d; else if (o.kind === 'صلاة') { pr++; prOver += pr > PRAY_N ? d : Math.max(0, d - PRAY_MAX); } else if (o.kind === 'سيجارة') { cg++; prOver += cg > CIG_N ? d : Math.max(0, d - CIG_MAX); } else { wc++; prOver += Math.max(0, d - WC_MAX); } });
      return { br: br, pr: pr, wc: wc, cg: cg, np: np, n: mine.length, over: Math.max(0, br - BREAK_MAX) + prOver };
    };
    var attCount = function (v) { return CREW.filter(function (c, i) { return !leaveOf(i) && (s.att[i] || '') === v; }).length; };
    var pnReady = s.pnWho >= 0 && !!s.pnType;
    var pnPrev = pnReady ? s.pens.filter(function (r) { return r.who === s.pnWho && r.type === s.pnType; }) : [];
    var pnSugIdx = Math.min(pnPrev.length, PN_LADDER.length - 1);
    var pnPen = s.pnPen || (pnReady ? PN_LADDER[pnSugIdx] : '');
    var pendingPn = s.pens.filter(function (r) { return r.state.indexOf('مستني') === 0; }).length;
    var pendingLv = s.leaves.filter(function (r) { return r.state.indexOf('مستني') === 0; }).length;
    var nm = nowMin(), openStop = s.stops.filter(function (x) { return x.to == null; })[0];
    var LSt = (LINES.filter(function (l) { return l.id === s.line; })[0] || LINES[0]).start, shiftStart = LSt[0] * 60 + LSt[1];
    var elapsed = Math.min(720, (nm - shiftStart + 1440) % 1440);
    var fixItem = s.fixKind === 'fault' ? s.faults[s.fixIdx] : (s.fixKind === 'stop' ? openStop : null);
    var fixIsFault = !!fixItem && (s.fixKind === 'fault' || fixItem.type === 'عطل');
    var fixEnd = fixItem ? Math.max(fixItem.from, nm - s.fixAgo) : nm;
    var stopMins = s.stops.reduce(function (a, x) { return a + Math.max(0, (x.to == null ? nm : x.to) - x.from); }, 0);
    var LS = (LINES.filter(function (l) { return l.id === s.line; })[0] || LINES[0]).start;
    var isWeigh = isWeighHour(s.roundHour, LS[0]), isLast = isLastHour(s.roundHour, LS[0]);
    var miss = s.roundErr ? '#B42318' : '#D9D7D0';
    var hh = function (h) { return (h % 12 === 0 ? 12 : h % 12) + ':' + (LS[1] < 10 ? '0' + LS[1] : LS[1]); };
    var L = LINES.filter(function (l) { return l.id === s.line; })[0];
    var lineProducts = L ? L.products : BIS_PRODUCTS;
    var lineOpts = LINES.map(function (l) {
      return { name: l.name, sub: l.sub, pick: function () {
        var ps = l.products;
        self.setState({ line: l.id, shots: {}, batErr: '', countErr: '', product: ps[0], newProduct: ps[1], rows: String(PRODUCTS[ps[0]].rows), screen: 'home',
          toast: 'دخلت على خط ' + l.name });
      } };
    });

    // صور الميزان: كل وزن له مفتاح (b عجنة، r جولة، a تعديل رصيد، c جرد)، والحفظ بيقف لو صورة ناقصة
    var shots = s.shots, dropShots = function (g) { var o = {}; Object.keys(shots).forEach(function (k) { if (k.indexOf(g + ':') !== 0) o[k] = shots[k]; }); return o; };
    var shotOf = function (key, what, err) {
      var on = !!shots[key], c = on ? '#1F6A34' : err ? '#B42318' : '#0E6B63';
      return { icon: on ? '✓' : '📷', text: on ? 'اتصورت' : 'صوّر الميزان', aria: on ? 'ميزان ' + what + ' اتصور · صوّر تاني' : 'صوّر ميزان ' + what,
        bd: c, fg: c, bg: on ? '#E8F3EC' : err ? '#FBE9E7' : '#F1F8F7',
        snap: function () { var o = Object.assign({}, self.state.shots); o[key] = true; self.setState({ shots: o, batErr: '', addErr: '', roundErr: '', countErr: '' }); } };
    };
    var recipeRows = P.ing.filter(function (i) { return i[2]; }).map(function (i) {
      var mk = MAT_KEYS.filter(function (k) { return MATS[k].name === i[0]; })[0], pk = mk && MATS[mk].unit === 'شيكارة' ? 50 : 0;
      var whole = !!PACK_KG[mk] && i[1] % PACK_KG[mk] === 0;
      return { key: 'b:' + i[0], name: i[0], kg: String(i[1]), pack: pk ? ' (' + Math.round(i[1] / pk * 10) / 10 + ' شيكارة)' : '', weigh: !whole, whole: whole, shot: shotOf('b:' + i[0], i[0], !!s.batErr) };
    });
    var batchNeed = recipeRows.filter(function (r) { return r.weigh; }).map(function (r) { return [r.key, r.name]; });
    if (s.scrap > 0) batchNeed.push(['b:scr', 'سكرتة البسكوت']);
    if (s.scrapD > 0) batchNeed.push(['b:scrD', 'سكرتة العجين']);

    var stockItems = MAT_KEYS.filter(function (k) { return P.recipe[k] > 0 || s.stock[k] > 0; }).map(function (k) {
      var left = P.recipe[k] > 0 ? Math.floor(s.stock[k] / P.recipe[k]) : null;
      return { name: MATS[k].name, unit: MATS[k].unit, value: Math.round(s.stock[k] * 100) / 100, left: left === null ? '—' : left, color: left !== null && left <= 6 ? '#9A4A00' : '#1B1B18' };
    });
    lineProducts.forEach(function (k) {
      var bl = s.barrels[k] || 0;
      if (bl <= 0 && k !== s.product) return;
      stockItems.push({ name: 'وزنات ' + PRODUCTS[k].name, unit: 'وزنة', value: bl, left: bl, color: k === s.product && bl <= 6 ? '#9A4A00' : '#1B1B18' });
    });

    var scrapDOpts = [0, 5, 10, 15, 20, 25].map(function (v) {
      return Object.assign({ label: String(v), pick: function () { self.setState({ scrapD: v, batErr: '' }); } }, sel(s.scrapD === v));
    });
    var scrapOpts = [0, 5, 10, 15, 20, 25].map(function (v) {
      return Object.assign({ label: String(v), pick: function () { self.setState({ scrap: v, batErr: '' }); } }, sel(s.scrap === v));
    });

    var info = function (key) {
      if (key.indexOf('b_') === 0) { var pk = key.slice(2); return { name: 'وزنات ' + PRODUCTS[pk].name, unit: 'وزنة', bal: s.barrels[pk] || 0, pk: pk }; }
      return { name: MATS[key].name, unit: MATS[key].unit, bal: s.stock[key] };
    };
    var isSub = s.adjMode === 'sub';
    var adjKeys = MAT_KEYS.concat(lineProducts.map(function (k) { return 'b_' + k; })).filter(function (key) { return !isSub || info(key).bal > 0 || key === s.addMat; });
    var mats = adjKeys.map(function (key) {
      return Object.assign({ name: info(key).name, pick: function () { self.setState({ addMat: key, addErr: '', shots: dropShots('a') }); } }, sel(s.addMat === key));
    });
    var ai = info(s.addMat);
    var newProducts = lineProducts.filter(function (k) { return k !== s.product; }).map(function (k) {
      return Object.assign({ name: PRODUCTS[k].name, pick: function () { self.setState({ newProduct: k }); } }, sel(s.newProduct === k));
    });
    var reasons = REASONS.map(function (r) {
      return Object.assign({ name: r, pick: function () { self.setState({ reason: r }); } }, sel(s.reason === r));
    });
    var backOpts = [{ v: true, name: 'رجعتهم غرفة الأوزان' }, { v: false, name: 'فضلوا عندي' }].map(function (o) {
      return Object.assign({ name: o.name, pick: function () { self.setState({ back: o.v }); } }, sel(s.back === o.v));
    });

    var pickF = function (f) { return function () { self.setState({ zoneSel: s.zoneSel === f ? -1 : f, zoneFresh: true }); }; };
    var REF = refOf(s, s.product), noW = !!P.noW;
    var zones = REF.z.map(function (t0, i) { var t = Math.round(t0);
      var v = parseFloat(s.zones[i]); var ok = isNaN(v) ? !s.roundErr : Math.abs(v - t) <= 10;
      var on = s.zoneSel === i;
      return { name: 'زون ' + zoneName(i), short: zoneName(i), range: (t - 10) + '–' + (t + 10), value: s.zones[i], bd: ok ? (on ? '#0E6B63' : '#D9D7D0') : '#B42318',
        show: s.zones[i] === '' ? '—' : s.zones[i], fg: !isNaN(v) && Math.abs(v - t) > 10 ? '#B42318' : '#1B1B18',
        on: on ? 'true' : 'false', boxBd: on ? '#0E6B63' : '#E3E1DA', boxBg: on ? '#E6F2F0' : '#FAFAF7',
        pick: pickF(i) };
    });
    // لوحة الأرقام: 0-7 زونات الفرن · 8 السرعة · 9 الوزن · 10 العدد
    var zsel = s.zoneSel;
    var rowsN = parseInt(s.rows, 10) || P.rows;
    // العدد الافتراضي من مواصفات الإسطمبة، والوزن بيبدأ بالمجموع المطلوب للعدد والعجان بيغيّر فيه
    var defW = String(Math.round(P.target * rowsN * 100) / 100);
    var wStr = s.weight === '' ? defW : String(s.weight);
    var fieldOf = function (f) {
      if (f < 8) { var zt = Math.round(REF.z[f]); return { name: 'زون ' + zoneName(f), val: s.zones[f], t: zt, tol: 10, max: 3, dec: false, multi: true, steps: [{ d: 100, l: '100 درجة' }, { d: 10, l: '10 درجات' }, { d: 1, l: 'درجة' }], range: (zt - 10) + '–' + (zt + 10), unit: '°' }; }
      if (f === 8) return { name: 'سرعة التشكيل', key: 'speed', val: s.speed, t: REF.sp, tol: 3, max: 5, dec: true, decs: 1, multi: true, steps: [{ d: 10, l: '10 ضربات' }, { d: 1, l: 'ضربة' }, { d: 0.1, l: '0.1 ضربة' }], range: (Math.round((REF.sp - 3) * 10) / 10) + '–' + (Math.round((REF.sp + 3) * 10) / 10), unit: 'ضربة/د' };
      if (f === 9) { var wt = Math.round(P.target * rowsN * 100) / 100, wtol = Math.round(P.tol * rowsN * 100) / 100; return { name: 'وزن البسكوت', key: 'weight', val: wStr, t: wt, tol: wtol, max: 7, dec: true, decs: 2, multi: true, steps: [{ d: 10, l: '10 جم' }, { d: 1, l: 'جرام' }, { d: 0.1, l: '0.1 جم' }, { d: 0.01, l: '0.01 جم' }], lo: Math.round((wt - wtol) * 100) / 100, hi: wt, range: (Math.round((wt - wtol) * 100) / 100) + '–' + wt, unit: 'جم' }; }
      return { name: 'عدد البسكوت', key: 'rows', val: s.rows, t: P.rows, tol: null, max: 2, dec: false, range: 'حسب الإسطمبة ' + P.rows, unit: 'بسكوتة' };
    };
    var F = zsel >= 0 ? fieldOf(zsel) : null, zCur = F ? F.val : '';
    var setZone = function (v) {
      if (zsel < 8) { var z = s.zones.slice(); z[zsel] = v; self.setState({ zones: z, zoneFresh: false, roundErr: '' }); }
      else { var o = { zoneFresh: false, roundErr: '' }; o[F.key] = v; self.setState(o); }
    };
    var stepZone = function (d) { var n = parseFloat(zCur); if (isNaN(n)) n = F.t; else n = Math.round((n + d) * 100) / 100; n = Math.max(0, Math.min(999, n)); setZone(String(n)); };
    var zoneKeys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'dot', '0', 'del'].map(function (k) {
      var base = { bd: '#D9D7D0', bg: '#FFFFFF', fg: '#1B1B18', vis: 'visible' };
      if (k === 'del') return Object.assign(base, { label: 'مسح', aria: 'مسح آخر رقم', size: '17px', press: function () { setZone(s.zoneFresh ? '' : zCur.slice(0, -1)); } });
      if (k === 'dot') return Object.assign(base, { label: '.', aria: 'علامة عشرية', size: '24px', vis: F && F.dec ? 'visible' : 'hidden', press: function () {
        if (!F || !F.dec) return; var v = s.zoneFresh ? '' : zCur; if (v.indexOf('.') >= 0) return; setZone((v || '0') + '.'); } });
      return Object.assign(base, { label: k, aria: k, size: '22px', press: function () {
        var v = s.zoneFresh ? '' : zCur;
        if (v === '0') v = '';
        if (v.length >= F.max) return;
        if (v.indexOf('.') >= 0 && v.split('.')[1].length >= (F.decs || 1)) return;
        setZone(v + k);
      } });
    });
    var zVal = parseFloat(zCur), zBad = F && F.tol !== null && !isNaN(zVal) && (F.hi !== undefined ? (zVal > F.hi + 0.001 || zVal < F.lo - 0.001) : Math.abs(zVal - F.t) > F.tol);
    var zNext = function () { self.setState({ zoneSel: zsel >= (noW ? 8 : 10) ? -1 : zsel + 1, zoneFresh: true }); };
    var sp = parseFloat(s.speed);
    var w = parseFloat(wStr), r = parseInt(s.rows, 10);
    var avgText = 'اكتب الوزن عشان يطلع المتوسط', avgBg = '#EFEDE7', avgFg = '#5F5E58', avgVal = '—', avgNote = 'اكتب الوزن';
    if (!isNaN(w) && r > 0) {
      var avg = w / r, d = avg - P.target;
      avgVal = avg.toFixed(2);
      avgText = 'المتوسط ' + avg.toFixed(2) + ' جم · المسموح من ' + (P.target - P.tol).toFixed(2) + ' لـ ' + P.target;
      if (d <= 0.001 && d >= -P.tol - 0.001) { avgText += ' · مظبوط'; avgNote = 'مظبوط'; avgBg = '#E8F3EC'; avgFg = '#1F6A34'; }
      else if (d > 0) { avgText += ' · زيادة ' + d.toFixed(2) + ' جم'; avgNote = 'زيادة ' + d.toFixed(2); avgBg = '#FDF0DC'; avgFg = '#8A4500'; }
      else { avgText += ' · ناقص ' + (-d).toFixed(2) + ' جم'; avgNote = 'ناقص ' + (-d).toFixed(2); avgBg = '#FBE9E7'; avgFg = '#A11E14'; }
    }

    var pinDots = [0, 1, 2, 3, 4].map(function (i) { return { bg: i < s.pin.length ? '#1B1B18' : 'transparent' }; });
    var keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clr', '0', 'del'].map(function (k) {
      if (k === 'clr') return { label: 'امسح الكل', aria: 'امسح الكل', size: '17px', bg: '#FFFFFF', fg: '#A11E14', bd: '#D9D7D0',
        press: function () { self.setState({ pin: '', pinErr: '' }); } };
      if (k === 'del') return { label: '⌫', aria: 'امسح آخر رقم', size: '24px', bg: '#FFFFFF', fg: '#1B1B18', bd: '#D9D7D0',
        press: function () { self.setState({ pin: self.state.pin.slice(0, -1), pinErr: '' }); } };
      // الدخول تلقائي مع الرقم الخامس
      return { label: k, aria: k, size: '26px', bg: '#FFFFFF', fg: '#1B1B18', bd: '#D9D7D0',
        press: function () {
          var p = (self.state.pin + k).slice(0, 5);
          if (p.length < 5) { self.setState({ pin: p, pinErr: '' }); return; }
          var found = -1;
          USERS.forEach(function (u, i) { if (u.pin === p) found = i; });
          var dev = found >= 0 ? s.devices[found] : null;
          if (found >= 0 && dev === 'other') self.setState({ pin: '', pinErr: 'الحساب ده متسجل على موبايل تاني. كلّم مدير الإنتاج.' });
          else if (found >= 0 && !dev) self.setState({ user: found, screen: 'register', pin: '', pinErr: '' });
          else if (found >= 0) self.setState({ user: found, screen: 'line', pin: '', pinErr: '', toast: '' });
          else self.setState({ pin: '', pinErr: 'الرقم السري غلط، جرّب تاني' });
        } };
    });
    keys.forEach(function (kk) { var pr = kk.press; kk.press = function () { unlockAudio(); pr(); }; });
    var waiting = s.log.filter(function (l) { return !l.sent; }).length;
    var logItems = s.log.map(function (l) { return { t: l.t, text: l.text, waiting: !l.sent }; });

    var countItems = MAT_KEYS.map(function (k) {
      var raw = s.count[k], v = parseFloat(raw), diff = '', color = '#5F5E58';
      if (!isNaN(v)) {
        var dd = v - s.stock[k];
        if (dd === 0) { diff = 'مطابق'; color = '#1F6A34'; }
        else if (dd < 0) { diff = 'عجز ' + (-dd) + ' ' + MATS[k].unit; color = '#A11E14'; }
        else { diff = 'زيادة ' + dd + ' ' + MATS[k].unit; color = '#8A4500'; }
      }
      return { key: k, name: MATS[k].name, unit: MATS[k].unit, calc: s.stock[k], value: raw || '', diff: diff, diffColor: color, weigh: MATS[k].unit === 'كجم' && v > 0, shot: shotOf('c:' + k, MATS[k].name, !!s.countErr),
        set: function (e) { var c = Object.assign({}, s.count); c[k] = toEn(e.target.value).replace(/[^0-9.]/g, ''); self.setState({ count: c, countErr: '' }); } };
    });
    lineProducts.forEach(function (k) {
      var key = 'b_' + k, raw = s.count[key] || '', v = parseFloat(raw), calc = s.barrels[k] || 0, diff = '', color = '#5F5E58';
      if (calc <= 0) return;
      if (!isNaN(v)) {
        var dd = v - calc;
        if (dd === 0) { diff = 'مطابق'; color = '#1F6A34'; }
        else if (dd < 0) { diff = 'عجز ' + (-dd) + ' وزنة'; color = '#A11E14'; }
        else { diff = 'زيادة ' + dd + ' وزنة'; color = '#8A4500'; }
      }
      countItems.push({ key: key, name: 'وزنات ' + PRODUCTS[k].name, unit: 'وزنة', calc: calc, value: raw, diff: diff, diffColor: color,
        set: function (e) { var c = Object.assign({}, s.count); c[key] = toEn(e.target.value).replace(/[^0-9.]/g, ''); self.setState({ count: c }); } });
    });
    var csel = Math.min(s.countSel || 0, countItems.length - 1);
    countItems.forEach(function (c, i) {
      var on = i === csel;
      c.show = c.value === '' ? '—' : c.value;
      c.on = on ? 'true' : 'false';
      c.bd = on ? '#0E6B63' : '#D9D7D0'; c.bg = on ? '#F1F8F7' : '#FFFFFF'; c.fg = c.value === '' ? '#9A9890' : '#1B1B18';
      c.pick = function () { self.setState({ countSel: i }); };
    });
    var ccur = countItems[csel];
    var setCount = function (v) { var c = Object.assign({}, s.count); c[ccur.key] = v; self.setState({ count: c, countErr: '' }); };
    var countKeys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'next'].map(function (k) {
      var base = { bd: '#D9D7D0', bg: '#FFFFFF', fg: '#1B1B18' };
      if (k === 'del') return Object.assign(base, { label: 'مسح', aria: 'مسح آخر رقم', size: '17px', press: function () { setCount(ccur.value.slice(0, -1)); } });
      if (k === 'next') return { label: 'التالي', aria: 'التالي', size: '17px', bd: '#0E6B63', bg: '#0E6B63', fg: '#FFFFFF',
        press: function () { self.setState({ countSel: (csel + 1) % countItems.length }); } };
      return Object.assign(base, { label: k, aria: k, size: '22px', press: function () {
        var v = ccur.value === '0' ? '' : ccur.value;
        if (v.length >= 5) return;
        setCount(v + k);
      } });
    });

    // ===== خطة الإنتاج: الحسابات =====
    var PL = PLAN[s.line] || PLAN.s1, pStart = LS[0] * 60 + LS[1], pSegs = planSegs(PL, pStart, s.line);
    var pReal = nowMin(), pInShift = pReal >= pStart && pReal <= pStart + 720, pNow = pInShift ? pReal : 640;
    var pTotal = PL.items.reduce(function (a, it) { return a + (it.n || 0); }, 0), pExp = expAt(pSegs, pNow), pDiff = s.batch - pExp;
    var pEnd = pSegs.length ? pSegs[pSegs.length - 1].to : pStart, pStopMin = pSegs.reduce(function (a, g) { return a + (g.chg ? g.to - g.from : 0); }, 0);
    var pNextChg = pSegs.filter(function (g) { return g.chg && g.from >= pNow; })[0];
    var pCum = 0, pRunNo = 0, pLeftBy = {};
    var planItems = pSegs.map(function (g) {
      if (g.chg) {
        var past = pNow >= g.to, cur = pNow >= g.from && pNow < g.to;
        return { isRun: false, isChg: true, from: fmtAP(g.from), to: fmtAP(g.to), dur: fmtDur(g.to - g.from),
          steps: g.it.chg.map(function (k) { return CHG[k].name + ' ' + CHG[k].min + ' د'; }).join(g.it.par ? ' و' : ' + ') + (g.it.par ? ' في نفس الوقت' : ''), why: g.it.why,
          state: past ? 'المفروض خلص' : (cur ? 'المفروض شغال دلوقتي' : 'جاي'), bd: past ? '#D9D7D0' : '#A11E14', stFg: past ? '#5F5E58' : '#A11E14' };
      }
      var it = g.it, done = Math.max(0, Math.min(it.n, s.batch - pCum)), P2 = PRODUCTS[it.p];
      pCum += it.n; pRunNo += 1;
      pLeftBy[it.p] = (pLeftBy[it.p] || 0) + (it.n - done);
      var st = done >= it.n ? 'خلص ✓' : (done > 0 || it.p === s.product ? 'شغال دلوقتي' : 'جاي');
      return { isRun: true, isChg: false, num: pRunNo, name: P2 ? P2.name : it.p, n: it.n, from: fmtAP(g.from), to: fmtAP(g.to),
        cyc: 'عجنة كل ' + it.cyc + ' د (حوالي ' + (Math.round(600 / it.cyc) / 10) + ' في الساعة)', note: it.note,
        prog: 'اتعمل ' + done + ' من ' + it.n + (done < it.n ? ' · فاضل ' + (it.n - done) : ''), pct: Math.round(done * 100 / it.n) + '%',
        state: st, stFg: st === 'جاي' ? '#5F5E58' : (st === 'خلص ✓' ? '#1F6A34' : '#0E6B63'), bd: st === 'شغال دلوقتي' ? '#0E6B63' : '#E3E1DA', barFg: done >= it.n ? '#1F7A3A' : '#0E6B63' };
    });
    var pTimes = s.batchTimes || [];
    var planHours = [];
    for (var hk = 0; hk < 12; hk++) {
      var hf = pStart + hk * 60, ht = hf + 60, ex = expAt(pSegs, ht) - expAt(pSegs, hf);
      var act = pTimes.filter(function (t) { return t >= hf && t < ht; }).length, passed = pNow >= ht, curH = pNow >= hf && pNow < ht;
      var work = [], stopM = 0;
      pSegs.forEach(function (g) {
        var ov = Math.min(g.to, ht) - Math.max(g.from, hf);
        if (ov <= 0) return;
        if (g.chg) stopM += ov; else { var nm = (PRODUCTS[g.it.p] || {}).name || g.it.p; if (work.indexOf(nm) < 0) work.push(nm); }
      });
      planHours.push({ label: fmtMin(hf) + '–' + fmtMin(ht), work: (work.join(' / ') || '—') + (stopM ? ' · ⛔ ' + stopM + ' د' : ''), workFg: stopM ? '#A11E14' : '#1B1B18',
        exp: ex, act: passed || curH ? act : '–', actFg: passed ? (act < ex ? '#A11E14' : '#1F6A34') : '#5F5E58', bg: curH ? '#E6F2F0' : 'transparent' });
    }
    var planMats = MAT_KEYS.map(function (k) {
      var need = Object.keys(pLeftBy).reduce(function (a, p) { return a + pLeftBy[p] * ((PRODUCTS[p] && PRODUCTS[p].recipe[k]) || 0); }, 0);
      if (need <= 0) return null;
      var have = s.stock[k] || 0, r = function (v) { return Math.round(v * 10) / 10; }, u = MATS[k].unit;
      return { name: MATS[k].name, need: r(need) + ' ' + u, have: r(have) + ' ' + u, short: have >= need ? 0 : (u === 'كجم' ? r(need - have) : Math.ceil(need - have)), u: u, state: have >= need ? 'مكفّي ✓' : 'ناقص ' + (u === 'كجم' ? r(need - have) : Math.ceil(need - have)) + ' ' + u, fg: have >= need ? '#1F6A34' : '#8A4500' };
    }).filter(Boolean).concat(Object.keys(pLeftBy).filter(function (p) { return pLeftBy[p] > 0; }).map(function (p) {
      // الوزنات: وزنة لكل عجنة، بتتوزن في غرفة الوزن من خامات المخازن
      var need = pLeftBy[p], have = s.barrels[p] || 0;
      return { name: 'وزنات ' + PRODUCTS[p].name, need: need + ' وزنة', have: have + ' وزنة', short: have >= need ? 0 : need - have, u: 'وزنة', state: have >= need ? 'مكفّي ✓' : 'ناقص ' + (need - have) + ' وزنة', fg: have >= need ? '#1F6A34' : '#8A4500' };
    }));
    var planShort = planMats.filter(function (m) { return m.short > 0; });
    var pTodayIdx = [1, 2, 3, 4, 5, 6, 0][new Date().getDay()];
    var pLineKey = s.line || 's1';
    var weekRows = WEEK.days.map(function (d, i) {
      var today = i === pTodayIdx;
      var txt = today ? PL.items.filter(function (it) { return it.p; }).map(function (it) { return (PRODUCTS[it.p] || {}).name + ' ' + it.n; }).join(' · ') : d[pLineKey];
      return { d: d.d + (today ? ' · النهارده' : ''), txt: txt, bg: today ? '#E6F2F0' : (d.off ? '#EFEDE7' : '#FFFFFF'), bd: today ? '#0E6B63' : '#E3E1DA', fg: d.off && !today ? '#5F5E58' : '#1B1B18' };
    });
    return {
      // ===== خطة الإنتاج =====
      isPlan: s.screen === 'plan', goPlan: function () { self.setState({ screen: 'plan', planTab: 'day', toast: '' }); },
      planLine: L ? L.name : '', planTabs: [{ v: 'day', name: 'خطة النهارده' }, { v: 'week', name: 'خطة الأسبوع' }].map(function (o) {
        var on = s.planTab === o.v;
        return { name: o.name, on: on, bg: on ? '#0E6B63' : '#FFFFFF', fg: on ? '#FFFFFF' : '#1B1B18', bd: on ? '#0E6B63' : '#D9D7D0', pick: function () { self.setState({ planTab: o.v }); } };
      }),
      planDay: s.planTab !== 'week', planWeek: s.planTab === 'week',
      planFrom: 'من ' + PL.by + ' · نسخة ' + PL.ver + ' · اتبعتت ' + PL.sent, planChange: PL.change,
      planNotAck: s.planAck !== s.line + PL.ver, planAcked: s.planAck === s.line + PL.ver, planAckText: '✓ استلمت الخطة الساعة ' + (s.planAckAt || '') + ' · مدير الإنتاج عرف',
      ackPlan: function () { self.commit({ planAck: s.line + PL.ver, planAckAt: clock() }, 'استلمت خطة النهارده (نسخة ' + PL.ver + ')' + evtTxt(EVT.PLNACK)); },
      planNowText: pInShift ? 'الساعة دلوقتي ' + fmtAP(pNow) : 'وقت العرض ' + fmtAP(pNow) + ' (الوردية مش شغالة دلوقتي)',
      planDone: s.batch, planTotal: pTotal, planExp: pExp, planLeft: Math.max(0, pTotal - s.batch),
      lagBg: pDiff >= 0 ? '#E8F3EC' : (pDiff > -LAG_N ? '#FDF0DC' : '#FBE9E7'), lagFg: pDiff >= 0 ? '#1F6A34' : (pDiff > -LAG_N ? '#8A4500' : '#A11E14'),
      lagText: pDiff >= 0 ? 'ماشيين حسب الخطة' + (pDiff ? ' وزيادة ' + pDiff : '') : 'متأخرين ' + (-pDiff) + ' عجنة' + (pDiff <= -LAG_N ? ' · راح تنبيه ' + EVT.PLNLAG.code + ' لمدير الإنتاج' : ''),
      planEndText: pEnd <= pStart + 720 ? 'الخطة بتخلص الساعة ' + fmtAP(pEnd) + ' · فاضل ' + fmtDur(pStart + 720 - pEnd) + ' من الوردية' : 'الخطة أطول من الوردية بـ ' + fmtDur(pEnd - pStart - 720),
      planOrder: planItems.filter(function (x) { return x.isRun; }).map(function (x) { return { txt: x.num + '. ' + x.name + ' ' + x.n + (x.state === 'خلص ✓' ? ' ✓' : (x.state === 'شغال دلوقتي' ? ' · شغال دلوقتي' : '')), fg: x.state === 'جاي' ? '#1B1B18' : (x.state === 'خلص ✓' ? '#1F6A34' : '#0E6B63') }; }),
      planItems: planItems, planHours: planHours, planMats: planMats,
      planCanReq: planShort.length > 0 && !s.planReqAt, planReqDone: !!s.planReqAt, planReqText: '✓ اتبعت طلب للمخازن الساعة ' + (s.planReqAt || '') + ' · الوزنات بتتوزن في غرفة الوزن وتتسلّم لغرفة التحضير',
      reqStores: function () { self.commit({ planReqAt: clock() }, 'طلب من المخازن لخطة النهارده: ' + planShort.map(function (m) { return m.name + ' ' + m.short + ' ' + m.u; }).join('، ') + evtTxt(EVT.STKREQ)); },
      planStopSum: 'توقفات مخططة ' + fmtDur(pStopMin),
      weekBy: WEEK.by, weekRows: weekRows,
      planTileSub: s.planAck !== s.line + PL.ver ? 'خطة جديدة (نسخة ' + PL.ver + ') · دوس واستلمها' : s.batch + ' من ' + pTotal + ' عجنة · ' + (pDiff >= 0 ? 'حسب الخطة' : 'متأخرين ' + (-pDiff)) + (pNextChg ? ' · التوقف الجاي ' + fmtAP(pNextChg.from) : ''),
      planTileFg: s.planAck !== s.line + PL.ver ? '#8A4500' : (pDiff >= 0 ? '#1F6A34' : (pDiff > -LAG_N ? '#8A4500' : '#A11E14')),
      planTileBd: s.planAck !== s.line + PL.ver ? '#C26A00' : '#E3E1DA',
      isHome: s.screen === 'home', isBatch: s.screen === 'batch', isStock: s.screen === 'stock',
      isChange: s.screen === 'change', isRound: s.screen === 'round', isCount: s.screen === 'count',
      goHome: go('home'), goBatch: go('batch'), goStock: go('stock'), goChange: go('change'), goRound: go('round'), goCount: go('count'),
      productName: P.name, batch: s.batch, nextBatch: s.batch + 1, lastTime: s.lastTime, barrelsNow: s.barrels[s.product] || 0,
      toast: s.toast, canUndo: !!s.prev,
      roundLabel: s.roundDone ? 'تمت · الجاية ' + hh(s.roundHour) + (isWeigh ? ' (فيها وزن)' : '') : 'مطلوبة الآن · ' + hh(s.roundHour) + (isWeigh ? ' · فيها وزن' : ''), roundColor: s.roundDone ? '#1F6A34' : '#9A4A00',
      stockItems: stockItems, scrapOpts: scrapOpts, mats: mats,
      scrapDOpts: scrapDOpts, scrapTotal: s.scrap + s.scrapD,
      clnOpts: [['ok', '✓ نضيف'], ['fix', 'نضّفته دلوقتي'], ['nok', '✗ محتاج نضافة']].map(function (o) { return Object.assign({ name: o[1], pick: function () { self.setState({ cln: o[0], clnWhat: o[0] === 'nok' ? s.clnWhat : [], roundErr: '' }); } }, sel(s.cln === o[0])); }),
      clnBad: s.cln === 'nok',
      clnWhatOpts: CLN_WHAT.map(function (w) { var on = s.clnWhat.indexOf(w) >= 0; return Object.assign({ name: w, pick: function () { self.setState({ clnWhat: on ? s.clnWhat.filter(function (x) { return x !== w; }) : s.clnWhat.concat([w]), roundErr: '' }); } }, sel(on)); }),
      roundTime: hh(s.roundHour), isWeighRound: isWeigh, isLastRound: isLast, sakOpen: s.sakOpen,
      weighTitle: isLast ? '3. وزن الكنسة وسكرتة العجين (آخر لفة)' : '3. وزن الكنسة',
      weighBanner: isLast ? 'آخر جولة في اليوم: فيها وزن الكنسة وسكرتة العجين اللي فاضلة (رصيد بكره)' : 'الجولة دي فيها وزن الكنسة (كل 4 ساعات)', roundErr: s.roundErr,
      roundBanner: 'جولة الساعة ' + hh(s.roundHour) + ' مطلوبة دلوقتي' + (isWeigh ? (isLast ? ' · فيها وزن الكنسة وسكرتة العجين' : ' · فيها وزن الكنسة') : ''),
      wSak: s.wSak, wWaste: s.wWaste,
      wSakBd: s.roundErr && !s.wSak ? '#B42318' : '#D9D7D0', wWasteBd: s.roundErr && !s.wWaste ? '#B42318' : '#D9D7D0',
      setWSak: function (e) { self.setState({ wSak: toEn(e.target.value).replace(/[^0-9]/g, ''), roundErr: '' }); },
      setWWaste: function (e) { self.setState({ wWaste: toEn(e.target.value).replace(/[^0-9]/g, ''), roundErr: '' }); },
      addUnit: ai.unit, addErr: s.addErr, adjNow: ai.bal, isSubMode: isSub,
      subReasons: ['تالف', 'رجع المخزن', 'تصحيح عد', 'أخرى'].map(function (r) {
        var on = s.subReason === r;
        return { name: r, on: on ? 'true' : 'false', bg: on ? '#A11E14' : '#FFFFFF', fg: on ? '#FFFFFF' : '#1B1B18', bd: on ? '#A11E14' : '#D9D7D0',
          pick: function () { self.setState({ subReason: r, addErr: '' }); } };
      }),
      adjQuestion: isSub ? 'إيه اللي هيتخصم؟' : 'إيه اللي وصل؟',
      adjBtn: isSub ? 'خصم من الرصيد' : 'إضافة للرصيد', adjBtnBg: isSub ? '#A11E14' : '#0E6B63',
      modeOpts: [{ v: 'add', name: '+ إضافة' }, { v: 'sub', name: '− خصم' }].map(function (o) {
        var on = s.adjMode === o.v, c = o.v === 'sub' ? '#A11E14' : '#0E6B63';
        return { name: o.name, on: on ? 'true' : 'false', bg: on ? c : '#FFFFFF', fg: on ? '#FFFFFF' : '#1B1B18', bd: on ? c : '#D9D7D0',
          pick: function () { self.setState({ adjMode: o.v, addErr: '', shots: dropShots('a') }); } };
      }),
      addMatName: ai.name, addQtyShow: s.addStr || '0', addQtyColor: s.addStr ? '#1B1B18' : '#9A9890',
      addKeys: ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clr', '0', 'del'].map(function (k) {
        if (k === 'clr') return { label: 'امسح الكل', aria: 'امسح الكل', size: '15px', press: function () { self.setState({ addStr: '', addErr: '' }); } };
        if (k === 'del') return { label: 'مسح', aria: 'مسح آخر رقم', size: '17px', press: function () { self.setState({ addStr: s.addStr.slice(0, -1), addErr: '' }); } };
        return { label: k, aria: k, size: '24px', press: function () {
          if (s.addStr.length >= 5 || (s.addStr === '' && k === '0')) return;
          self.setState({ addStr: s.addStr + k, addErr: '' });
        } };
      }),
      newProducts: newProducts, reasons: reasons, backOpts: backOpts,
      recipeCode: P.rcode + ' · ' + P.code,
      recipeTotals: 'إجمالي ' + P.total + ' كجم' + (P.net ? ' · الصافي ' + P.net + ' كجم' : '') + (P.ccode ? ' · عجين الويفر مشترك لكل الأصناف' : ''),
      // العجان بيشوف بس الخامات اللي رصيدها في غرفة التحضير وهو اللي بيوزنها (المالك 19 ديسمبر)
      recipeRows: recipeRows, batErr: s.batErr, countErr: s.countErr, hasScrap: s.scrap > 0, hasScrapD: s.scrapD > 0,
      shotScr: shotOf('b:scr', 'سكرتة البسكوت', !!s.batErr), shotScrD: shotOf('b:scrD', 'سكرتة العجين', !!s.batErr),
      adjWeigh: ai.unit === 'كجم', shotAdj: shotOf('a:adj', ai.name, !!s.addErr && !!s.addStr),
      shotWt: shotOf('r:wt', 'البسكوت', !!s.roundErr), shotSak: shotOf('r:sak', 'سكرتة العجين', !!s.roundErr), shotWaste: shotOf('r:waste', 'الكنسة', !!s.roundErr),
      hasCream: !!P.ccode, creamName: P.ccode ? P.cname + ' · ' + P.ccode : '',
      creamRows: P.cing ? P.cing.map(function (i) { return { name: i[0], kg: String(i[1]) }; }) : [],
      zpOpen: zsel >= 0 && zsel <= 8, zpOpen2: zsel >= 9, zpHint: zsel < 0, zpName: F ? F.name : '', zpRange: F ? F.range + ' ' + F.unit : '',
      zpNext: zNext, zpNextLabel: zsel >= 10 ? 'تمام ✓' : 'التالي: ' + (zsel >= 0 ? fieldOf(zsel + 1).name : ''),
      pickSpeed: pickF(8), pickWeight: pickF(9), pickRows: pickF(10),
      speedOn: zsel === 8 ? 'true' : 'false', weightOn: zsel === 9 ? 'true' : 'false', rowsOn: zsel === 10 ? 'true' : 'false',
      speedShow: s.speed === '' ? '—' : s.speed, weightShow: wStr, weightFg: s.weight === '' ? '#5F5E58' : '#1B1B18', rowsShow: s.rows === '' ? '—' : s.rows,
      speedBox: zsel === 8 ? '#0E6B63' : '#0E6B63', speedBoxBg: zsel === 8 ? '#D3EAE6' : '#F1F8F7',
      weightBox: zsel === 9 ? '#0E6B63' : '#E3E1DA', weightBoxBg: zsel === 9 ? '#E6F2F0' : '#FAFAF7',
      rowsBox: zsel === 10 ? '#0E6B63' : '#E3E1DA', rowsBoxBg: zsel === 10 ? '#E6F2F0' : '#FAFAF7',
      zpShow: zCur === '' ? '—' : zCur, zpFg: zBad ? '#B42318' : '#1B1B18', zpBd: zBad ? '#B42318' : '#0E6B63',
      zpSingle: !(F && F.multi), zpMulti: !!(F && F.multi),
      zpCols: F && F.steps ? F.steps.length : 3,
      zpSteps: (F && F.steps ? F.steps : []).map(function (o) {
        return { label: o.l, ariaPlus: 'زود ' + o.l, ariaMinus: 'نقص ' + o.l, plus: function () { stepZone(o.d); }, minus: function () { stepZone(-o.d); } };
      }),
      zpMinus: function () { stepZone(-1); }, zpPlus: function () { stepZone(1); }, zoneKeys: zoneKeys,
      zonesTop: zones.slice(0, 4), zonesBottom: zones.slice(4), speed: s.speed, speedRange: (Math.round((REF.sp - 3) * 10) / 10) + '–' + (Math.round((REF.sp + 3) * 10) / 10), hasWeight: !noW, noWeight: noW, refNote: 'المرجع = متوسط تسجيلاتكم لـ ' + P.name + ' (' + REF.n + ' جولة) · الزون ±10° والسرعة ±3',
      speedBd: isNaN(sp) ? (s.roundErr ? '#B42318' : '#D9D7D0') : (Math.abs(sp - REF.sp) <= 3 ? '#D9D7D0' : '#B42318'),
      weightBd: '#D9D7D0', rowsBd: s.rows === '' ? miss : '#D9D7D0',
      ovenBd: s.ovenShot ? '#1F6A34' : miss.replace('#D9D7D0', '#0E6B63'), formBd: s.formShot ? '#1F6A34' : miss.replace('#D9D7D0', '#0E6B63'),
      setSpeed: function (e) { self.setState({ speed: toEn(e.target.value).replace(/[^0-9]/g, ''), roundErr: '' }); },
      weight: s.weight, rows: s.rows,
      setWeight: function (e) { self.setState({ weight: toEn(e.target.value).replace(/[^0-9.]/g, ''), roundErr: '' }); },
      setRows: function (e) { self.setState({ rows: toEn(e.target.value).replace(/[^0-9]/g, ''), roundErr: '' }); },
      targetText: P.target + ' جم (من ' + (P.target - P.tol).toFixed(2) + ' لـ ' + P.target.toFixed(2) + ')',
      avgVal: avgVal, avgNote: avgNote, targetVal: String(P.target), targetRange: (P.target - P.tol).toFixed(2) + '–' + P.target.toFixed(2),
      avgText: avgText, avgBg: avgBg, avgFg: avgFg,
      ovenIcon: s.ovenShot ? '✓' : '📷', formIcon: s.formShot ? '✓' : '📷',
      ovenAria: s.ovenShot ? 'شاشة الفرن اتصورت · صوّر تاني' : 'صوّر شاشة الفرن', formAria: s.formShot ? 'شاشة التشكيل اتصورت · صوّر تاني' : 'صوّر شاشة التشكيل',
      ovenBg: s.ovenShot ? '#E8F3EC' : '#F1F8F7', ovenFg: s.ovenShot ? '#1F6A34' : '#0E6B63',
      formBg: s.formShot ? '#E8F3EC' : '#F1F8F7', formFg: s.formShot ? '#1F6A34' : '#0E6B63',
      snapOven: function () { self.setState({ ovenShot: true, roundErr: '' }); },
      snapForm: function () { self.setState({ formShot: true, roundErr: '' }); },
      countKeys: countKeys, countSelName: ccur ? ccur.name : '',
      countItems: countItems, countMats: countItems.slice(0, MAT_KEYS.length), countBarrels: countItems.slice(MAT_KEYS.length),
      hasCountBarrels: countItems.length > MAT_KEYS.length,
      dateText: dateText(new Date()), timeText: timeText(new Date()),
      alertMsg: s.alertMsg,
      isCrew: s.screen === 'crew', goCrew: function () { self.setState({ screen: 'crew', attErr: '', lvErr: '', toast: '' }); },
      crewTabs: [{ v: 'att', name: 'الحضور' }, { v: 'leave', name: 'إجازة' }, { v: 'pen', name: 'جزاء' }, { v: 'dist', name: 'التوزيع' }].map(function (o) {
        return Object.assign({ name: o.name, pick: function () { self.setState({ crewTab: o.v }); } }, sel(s.crewTab === o.v));
      }),
      tabAtt: s.crewTab === 'att', tabLeave: s.crewTab === 'leave', tabPen: s.crewTab === 'pen', tabDist: s.crewTab === 'dist',
      pnPeople: CREW.map(function (c, i) { return Object.assign({ name: c.name + ' · ' + c.role, pick: function () { self.setState({ pnWho: i, pnPen: '', pnErr: '' }); } }, sel(s.pnWho === i)); }),
      pnTypes: PN_TYPES.map(function (n) { return Object.assign({ name: n, pick: function () { self.setState({ pnType: n, pnPen: '', pnErr: '' }); } }, sel(s.pnType === n)); }),
      pnDays: [0, -1].map(function (o) { return Object.assign({ name: o === 0 ? 'النهارده' : 'امبارح', pick: function () { self.setState({ pnDay: o }); } }, sel(s.pnDay === o)); }),
      pnHist: pnReady ? (pnPrev.length ? CREW[s.pnWho].name + ' اتسجل عليه «' + s.pnType + '» ' + pnPrev.length + ' مرة قبل كده (' + pnPrev.map(function (r) { return r.pen; }).join('، ') + ') · دي المرة رقم ' + (pnPrev.length + 1) : 'أول مرة يتسجل عليه «' + s.pnType + '»') : '',
      pnShowPen: pnReady,
      pnPens: PN_LADDER.map(function (n, i) { return Object.assign({ name: n + (i === pnSugIdx ? ' (المقترح)' : ''), pick: function () { self.setState({ pnPen: n, pnErr: '' }); } }, sel(pnPen === n)); }),
      pnNote: s.pnNote, pnNoteHint: s.pnType === 'أخرى' ? '(إجباري)' : '(اختياري)',
      pnNoteBd: s.pnErr && s.pnType === 'أخرى' && !s.pnNote.trim() ? '#B42318' : '#D9D7D0',
      setPnNote: function (e) { self.setState({ pnNote: toDig(e.target.value), pnErr: '' }); },
      pnErr: s.pnErr,
      sendPen: function () {
        if (s.pnWho < 0) { self.setState({ pnErr: 'اختار مين' }); return; }
        if (!s.pnType) { self.setState({ pnErr: 'اختار المخالفة' }); return; }
        if (s.pnType === 'أخرى' && !s.pnNote.trim()) { self.setState({ pnErr: 'اكتب إيه اللي حصل' }); return; }
        var r = { who: s.pnWho, type: s.pnType, day: s.pnDay, pen: pnPen, note: s.pnNote.trim(), state: 'مستني مدير الإنتاج' };
        self.commit({ pens: s.pens.concat([r]), pnWho: -1, pnType: '', pnDay: 0, pnPen: '', pnNote: '', pnErr: '', prev: null },
          'اتسجلت مخالفة «' + r.type + '» على ' + CREW[r.who].name + ' · الجزاء المقترح: ' + r.pen + evtTxt(EVT.PN));
      },
      pnList: s.pens.map(function (r, ri) { return [r, ri]; }).reverse().map(function (pair) {
        var r = pair[0], ri = pair[1], ok = r.state.indexOf('اتعتمد') === 0;
        var since = -r.day, rep = s.pens.some(function (o) { return o !== r && o.who === r.who && o.type === r.type && o.day > r.day; });
        var canRed = ok && !r.red && !rep && since >= PN_CLEAN_DAYS, li = PN_LADDER.indexOf(r.pen);
        var setRed = function (how) { return function () {
          var np = s.pens.slice(); np[ri] = Object.assign({}, r, { red: how, state: 'مستني اعتماد ' + (how === 'إلغاء' ? 'الإلغاء' : 'التخفيف') });
          self.commit({ pens: np, prev: null }, 'اتطلب ' + (how === 'إلغاء' ? 'إلغاء' : 'تخفيف') + ' جزاء «' + r.pen + '» على ' + CREW[r.who].name + (how === 'إلغاء' ? '' : ' لـ «' + how + '»') + ' · ما كررش المخالفة ' + since + ' يوم والأداء اتحسن' + evtTxt(EVT.RED));
        }; };
        return { canRed: canRed, redLabel: li > 0 ? 'خفّفه لـ «' + PN_LADDER[li - 1] + '»' : 'خفّفه', canLower: li > 0,
          lower: setRed(li > 0 ? PN_LADDER[li - 1] : ''), cancel: setRed('إلغاء'),
          redNote: r.red ? '' : (!ok ? '' : rep ? 'المخالفة اتكررت، مايتخففش' : since < PN_CLEAN_DAYS ? 'يتخفف أو يتلغي بعد ' + (PN_CLEAN_DAYS - since) + ' يوم لو ما كررش' : 'عدّى أسبوعين من غير ما يكرر: تقدر تخففه أو تلغيه لو أداءه اتحسن'),
          who: CREW[r.who].name + ' · ' + CREW[r.who].role, state: r.state, color: ok ? '#5F5E58' : '#9A4A00',
          what: r.type + ' · ' + (r.day === 0 ? 'النهارده' : r.day === -1 ? 'امبارح' : 'من ' + (-r.day) + ' أيام') + ' · ' + r.pen + (r.note ? ' · ' + r.note : '') };
      }),
      cPresent: attCount('حاضر'), cLate: CREW.filter(function (c, i) { return c.gateLate && s.att[i] === 'حاضر'; }).length, cAbsent: attCount('غايب'), cLeave: onLeaveToday.length, cNone: attCount(''),
      crewTileSub: 'حاضر ' + attCount('حاضر') + ' من ' + CREW.length + (attCount('') ? ' · لسه ' + attCount('') + ' ماتسجلوش' : '') + (pendingLv ? ' · ' + pendingLv + ' طلب إجازة' : '') + (pendingPn ? ' · ' + pendingPn + ' جزاء مستني' : ''),
      crewTileFg: attCount('') ? '#9A4A00' : '#5F5E58',
      addOpen: !!s.addOpen, toggleAdd: function () { self.setState({ addOpen: !s.addOpen, addBus: '' }); },
      addBuses: Object.keys(BUS_POOL).map(function (b) { var n = BUS_POOL[b].filter(function (p) { return !CREW.some(function (c) { return c.name === p.name && c.bus === b; }); }).length;
        return Object.assign({ name: b + ' (' + n + ')', pick: function () { self.setState({ addBus: b }); } }, sel(s.addBus === b)); }),
      hasAddBus: !!s.addBus, addBusName: s.addBus,
      addRiders: (BUS_POOL[s.addBus] || []).filter(function (p) { return !CREW.some(function (c) { return c.name === p.name && c.bus === s.addBus; }); }).map(function (p) {
        return { name: p.name, role: p.role, aria: 'ضيف ' + p.name, add: function () {
          CREW.push({ name: p.name, role: p.role, bus: s.addBus, added: true });
          self.commit({ att: s.att.concat(['حاضر']), prev: null }, 'اتضاف ' + p.name + ' (' + p.role + ' · عربية ' + s.addBus + ') لقايمة المعجن · حاضر');
        } };
      }),
      // التوزيع
      wardName: 'المعجن · ' + (LINES.filter(function (l) { return l.id === s.line; })[0] || LINES[0]).name,
      wardNeed: wardN.need, wardMin: wardN.min, wardHere: wardHere,
      wardGap: wardHere < wardN.need ? 'ناقص ' + (wardN.need - wardHere) : wardHere > wardN.need ? 'زيادة ' + (wardHere - wardN.need) : 'مظبوط',
      wardGapFg: wardHere < wardN.min ? '#A11E14' : wardHere < wardN.need ? '#8A4500' : '#1F6A34',
      wardNote: wardHere <= wardN.min ? 'وصلت للحد الأدنى (' + wardN.min + ')، مفيش حد هيتسحب منك' : 'الحد الأدنى ' + wardN.min + ': لحد هنا ماحدش يتسحب من عندك',
      labN: s.labN, labMinus: function () { self.setState({ labN: Math.max(1, s.labN - 1) }); }, labPlus: function () { self.setState({ labN: Math.min(6, s.labN + 1) }); },
      labReasons: LAB_REASONS.map(function (n) { return Object.assign({ name: n + (n === labSug ? ' (مقترح)' : ''), pick: function () { self.setState({ labReason: n, labErr: '' }); } }, sel(labReason === n)); }),
      labDurs: LAB_DURS.map(function (n) { return Object.assign({ name: n, pick: function () { self.setState({ labDur: n, labErr: '' }); } }, sel(s.labDur === n)); }),
      labErr: s.labErr, labRoute: 'الطلب بيروح لـ ' + LAB.boss + ' (ولو غايب أو إجازة لـ ' + LAB.deputy + ')، ونسخة لـ ' + LAB.chief,
      sendLab: function () {
        if (!labReason) { self.setState({ labErr: 'اختار السبب' }); return; }
        if (!s.labDur) { self.setState({ labErr: 'اختار المدة' }); return; }
        var q = { n: s.labN, reason: labReason, dur: s.labDur, t: clock(), state: 'wait' };
        self.commit({ labReqs: s.labReqs.concat([q]), labN: 1, labReason: '', labDur: '', labErr: '', prev: null },
          'اتبعت طلب ' + q.n + ' عامل للمعجن · ' + q.reason + ' · ' + q.dur + evtTxt(EVT.LABREQ));
      },
      labList: s.labReqs.map(function (q, qi) { return [q, qi]; }).reverse().map(function (pair) {
        var q = pair[0], qi = pair[1];
        var st = q.state === 'wait' ? 'مستني موافقة مدير الإنتاج' : q.state === 'ok' ? 'اتوافق · ' + q.pick : 'اترفض · ' + q.why;
        return { what: q.n + ' عامل · ' + q.reason + ' · ' + q.dur + ' · الساعة ' + q.t, state: st, color: q.state === 'ok' ? '#1F6A34' : q.state === 'no' ? '#A11E14' : '#8A4500',
          canDemo: q.state === 'wait', demoOk: function () {
            var taken = s.labMoves.filter(function (m) { return m.dir === 'in'; }).map(function (m) { return m.name; });
            var picks = POOL.filter(function (p) { return p.skills.indexOf('معجن') >= 0 && taken.indexOf(p.name) < 0; }).slice(0, q.n);
            if (!picks.length) { var nr = s.labReqs.slice(); nr[qi] = Object.assign({}, q, { state: 'no', why: 'مفيش حد في المجمّع يعرف المعجن' }); self.commit({ labReqs: nr, prev: null }, 'اترفض طلب العمال: مفيش حد في المجمّع يعرف المعجن'); return; }
            var nr2 = s.labReqs.slice(); nr2[qi] = Object.assign({}, q, { state: 'ok', pick: picks.map(function (p) { return p.name; }).join('، ') });
            self.commit({ labReqs: nr2, labMoves: s.labMoves.concat(picks.map(function (p) { return { dir: 'in', name: p.name, role: p.role, from: p.src, by: 'مدير الإنتاج', done: false }; })), prev: null },
              'مدير الإنتاج وافق: ' + picks.map(function (p) { return p.name; }).join('، ') + ' جاي المعجن' + evtTxt(EVT.LABMOV));
          } };
      }),
      hasLabList: s.labReqs.length > 0,
      poolList: POOL.map(function (p) { var fit = p.skills.indexOf('معجن') >= 0; return { name: p.name, role: p.role, src: p.src, skills: 'بيعرف: ' + p.skills.join('، '), fit: fit ? 'ينفع للمعجن' : 'مش للمعجن', fitFg: fit ? '#1F6A34' : '#8A8780' }; }),
      moveList: s.labMoves.map(function (m, mi) {
        var set = function (patch, txt) { return function () { var nm2 = s.labMoves.slice(); nm2[mi] = Object.assign({}, m, patch);
          var extra = {};
          if (m.dir === 'in' && patch.done) { CREW.push({ name: m.name, role: m.role, bus: 'المجمّع', fromPool: true }); extra.att = s.att.concat(['حاضر']); }
          self.commit(Object.assign({ labMoves: nm2, prev: null }, extra), txt); }; };
        if (m.dir === 'out') return { title: 'سلّم ' + CREW[m.who].name + ' لـ ' + m.to, sub: 'وافق ' + m.by + ' · ' + m.why, done: m.done, notDone: !m.done, doneText: 'اتسلّم الساعة ' + (m.at || ''), btn: 'سلّمته', act: set({ done: true, at: clock() }, 'سلّمت ' + CREW[m.who].name + ' لـ ' + m.to + ' · ساعاته من دلوقتي على ' + m.to + evtTxt(EVT.LABMOV)) };
        return { title: 'استلم ' + m.name + ' (' + m.role + ')', sub: 'من ' + m.from + ' · وافق ' + m.by, done: m.done, notDone: !m.done, doneText: 'اتستلم الساعة ' + (m.at || '') + ' · ساعاته على المعجن', btn: 'استلمته', act: set({ done: true, at: clock() }, 'استلمت ' + m.name + ' في المعجن · ساعاته من دلوقتي على المعجن' + evtTxt(EVT.LABMOV)) };
      }),
      hasMoves: s.labMoves.length > 0,
      crewRows: CREW.map(function (c, i) {
        var lv = leaveOf(i), st = s.att[i];
        var mo = movedOut(i), here = !lv && st === 'حاضر' && !mo, oo = openOut(i), sm = outSum(i);
        return { name: c.name, role: c.role, onLeave: !!lv, canMark: !lv,
          canOut: here && !oo, isOut: here && !!oo, hasSum: sm.n > 0,
          outText: oo ? (oo.kind === NOPERM ? 'خرج بدون إذن من ' + fmtMin(oo.from) + ' · بقاله ' + dur(oo) + ' د' : 'في ال' + oo.kind + ' من ' + fmtMin(oo.from) + ' · بقاله ' + dur(oo) + ' د') : '',
          outBg: oo && oo.kind === NOPERM ? '#FBE3E1' : '#FDF0DC', outFg: oo && oo.kind === NOPERM ? '#A11E14' : '#8A4500',
          backAria: 'رجع ' + c.name,
          sumText: 'بريك ' + sm.br + ' من ' + BREAK_MAX + ' د · صلاة ' + sm.pr + ' من ' + PRAY_N + (sm.wc ? ' · حمام ' + sm.wc : '') + (sm.cg ? ' · سيجارة ' + sm.cg + ' من ' + CIG_N : '') + (sm.np ? ' · خرج بدون إذن ' + sm.np + ' مرة' : '') + (sm.over ? ' · زيادة ' + sm.over + ' د هتتحسب تأخير' : ''),
          sumFg: sm.over ? '#A11E14' : '#5F5E58',
          hoursText: here ? (function () { var ded = (c.gateLate || 0) + sm.over, ot = Math.max(0, SHIFT_MIN - DAY_MIN - ded);
            return 'الساعات: 8 أساسي + إضافي ' + hm(ot) + ' س (بتتحسب ×' + OT_RATE + ' = ' + hm(ot * OT_RATE) + ')' + (ded ? ' · اتخصم ' + ded + ' د تأخير' : ''); })() : '',
          outBtns: OUT_KINDS.map(function (k) { return { name: k, aria: c.name + ' خرج ' + k, bs: 'dashed', bd: '#8A8780', bg: '#FAFAF7', fg: '#1B1B18', fw: 600, pick: function () {
            self.commit({ outs: outs.concat([{ who: i, kind: k, from: nowMin(), to: null }]), prev: null }, 'خرج ' + c.name + ' ' + k + ' الساعة ' + fmtMin(nowMin()));
          } }; }).concat([{ name: NOPERM, aria: c.name + ' خرج ' + NOPERM, bs: 'solid', bd: '#A11E14', bg: '#FFFFFF', fg: '#A11E14', fw: 700, pick: function () {
            self.commit({ outs: outs.concat([{ who: i, kind: NOPERM, from: nowMin(), to: null }]), prev: { outs: outs } }, 'خرج ' + c.name + ' بدون إذن الساعة ' + fmtMin(nowMin()) + ' · المدة كلها هتتحسب تأخير لحد ما يرجع' + evtTxt(EVT.NOP));
          } }]),
          back: function () {
            if (!oo) return;
            var no = outs.map(function (o) { return o === oo ? Object.assign({}, o, { to: nowMin() }) : o; });
            var before = sm.over, after = 0, mineB = 0, prc = 0, prO = 0, cgc = 0;
            no.filter(function (o) { return o.who === i; }).forEach(function (o) { var d = Math.max(0, (o.to - o.from + 1440) % 1440); if (o.kind === NOPERM) { prO += d; return; } if (o.kind === 'سيجارة') { cgc++; prO += cgc > CIG_N ? d : Math.max(0, d - CIG_MAX); return; } if (o.kind === 'بريك') mineB += d; else if (o.kind === 'صلاة') { prc++; prO += prc > PRAY_N ? d : Math.max(0, d - PRAY_MAX); } else prO += Math.max(0, d - (o.kind === 'سيجارة' ? CIG_MAX : WC_MAX)); });
            after = Math.max(0, mineB - BREAK_MAX) + prO;
            var txt = 'رجع ' + c.name + (oo.kind === NOPERM ? ' بعد خروج بدون إذن' : ' من ال' + oo.kind) + ' بعد ' + dur(oo) + ' د';
            if (oo.kind === NOPERM) txt += ' · كل مدة الخروج بدون إذن (' + dur(oo) + ' د) بتتحسب تأخير' + evtTxt(EVT.NOP);
            else if (after > 0) txt += ' · زيادة ' + after + ' د عن المسموح هتتحسب تأخير' + evtTxt(EVT.BRK);
            self.commit({ outs: no, prev: null }, txt);
          },
          leaveText: lv ? 'إجازة ' + lv.type + ' (اتوافق عليها) · ' + lv.days + ' يوم' : '',
          bus: c.bus === 'المجمّع' ? 'من المجمّع' : 'عربية ' + c.bus, lateTag: c.gateLate && st === 'حاضر' ? 'متأخر ' + c.gateLate + ' د · من البوابة' : '', newTag: mo ? 'اتنقل لـ ' + mo.to + ' الساعة ' + mo.at : c.fromPool ? 'جاي من المجمّع النهارده' : c.added ? 'اتضاف النهارده' : '',
          opts: [{ v: 'حاضر', c: '#1F6A34' }, { v: 'غايب', c: '#A11E14' }].map(function (o) {
            var on = st === o.v;
            // المالك 24 ديسمبر: اللي اتسجل حاضر مايرجعش غايب؛ لو مشي يتسجل «خروج بدون إذن»
            if (o.v === 'غايب' && st === 'حاضر') return { name: o.v, aria: c.name + ' غايب (مقفول بعد الحضور)', on: 'false', bg: '#F4F3EF', fg: '#A3A19A', bd: '#E3E1DA',
              pick: function () { self.setState({ toast: c.name + ' اتسجل حاضر، مينفعش يرجع غايب. لو مشي دوس «خرج: بدون إذن»' }); } };
            return { name: o.v, aria: c.name + ' ' + o.v, on: on ? 'true' : 'false', bg: on ? o.c : '#FFFFFF', fg: on ? '#FFFFFF' : '#1B1B18', bd: on ? o.c : '#D9D7D0',
              pick: function () { if (on) return; var a = s.att.slice(); a[i] = o.v;
                if (o.v === 'حاضر') { self.commit({ att: a, attErr: '', prev: { att: s.att } }, 'اتسجل ' + c.name + ' حاضر الساعة ' + fmtMin(nowMin())); return; }
                self.setState({ att: a, attErr: '' }); } };
          }) };
      }),
      allPresent: function () { var a = s.att.map(function (v, i) { return leaveOf(i) ? null : (v || 'حاضر'); }); self.setState({ att: a, attErr: '' }); },
      attErr: s.attErr, attBtn: s.attSaved ? 'حدّث الحضور' : 'سجّل الحضور',
      saveAtt: function () {
        if (attCount('')) { self.setState({ attErr: 'لسه ' + attCount('') + ' ماتسجلش حضورهم' }); return; }
        var absent = CREW.filter(function (c, i) { return s.att[i] === 'غايب'; }).map(function (c) { return c.name; });
        self.commit({ attSaved: true, attErr: '', prev: null }, (s.attSaved ? 'اتحدث الحضور' : 'اتسجل الحضور') + ': حاضر ' + attCount('حاضر') + ' · غايب ' + attCount('غايب') + (absent.length ? ' (' + absent.join('، ') + ')' : '') + ' · إجازة ' + onLeaveToday.length + (absent.length ? evtTxt(EVT.ABS) : ''));
      },
      lvPeople: CREW.map(function (c, i) { return Object.assign({ name: c.name + ' · ' + c.role, pick: function () { self.setState({ lvWho: i, lvErr: '' }); } }, sel(s.lvWho === i)); }),
      lvTypes: LV_TYPES.map(function (n) { return Object.assign({ name: n, pick: function () { var st = s.lvStart >= 0 && lvNoticeErr(n, Math.min(s.lvDays, LV_MAX[n] || 30), s.lvStart) ? -1 : s.lvStart; self.setState({ lvType: n, lvStart: st, lvDays: Math.min(s.lvDays, LV_MAX[n] || 30), lvErr: '' }); } }, sel(s.lvType === n)); }),
      lvStarts: [0, 1, 2, 3, 5, 7, 10, 15, 30, 60].map(function (o) {
        var bad = s.lvType ? lvNoticeErr(s.lvType, s.lvDays, o) : '';
        if (bad) return { name: dayLabel(o) + (o > 6 ? ' (بعد ' + o + (o <= 10 ? ' أيام)' : ' يوم)') : ''), on: 'false', bg: '#F4F3EF', fg: '#A3A19A', bd: '#E3E1DA', pick: function () { self.setState({ lvErr: bad }); } };
        return Object.assign({ name: dayLabel(o) + (o > 6 ? ' (بعد ' + o + (o <= 10 ? ' أيام)' : ' يوم)') : ''), pick: function () { self.setState({ lvStart: o, lvErr: '' }); } }, sel(s.lvStart === o)); }),
      lvBal: s.lvWho >= 0 ? (function () { var x = lvCheck(s.lvWho, 'مرضية', 0, 0); return 'رصيد ' + CREW[s.lvWho].name + ': سنوي ' + Math.max(0, x.ann) + ' يوم · عارضة ' + Math.max(0, x.cas) + ' من 7'; })() : '',
      lvDocs: s.lvType ? 'المطلوب: ' + LV_DOCS[s.lvType] : '',
      lvBtn: lvRes && lvRes.errs.length ? 'الطلب مش مستوفي الشروط' : 'ابعت طلب الإجازة',
      lvBtnBg: lvRes && lvRes.errs.length ? '#A3A19A' : '#0E6B63',
      lvDays: s.lvDays,
      lvMinus: function () { self.setState({ lvDays: Math.max(1, s.lvDays - 1) }); },
      lvPlus: function () { self.setState({ lvDays: Math.min(LV_MAX[s.lvType] || 30, s.lvDays + 1), lvErr: '' }); },
      lvWarn: lvRes && lvRes.errs.length ? lvRes.errs.join(' · ') : '',
      lvPath: s.lvType ? lvPathOf(s.lvType, s.lvDays) : '',
      lvErr: s.lvErr,
      sendLeave: function () {
        if (s.lvWho < 0) { self.setState({ lvErr: 'اختار مين' }); return; }
        if (!s.lvType) { self.setState({ lvErr: 'اختار نوع الإجازة' }); return; }
        if (s.lvStart < 0) { self.setState({ lvErr: 'اختار الإجازة تبدأ امتى' }); return; }
        if (lvRes && lvRes.errs.length) { self.setState({ lvErr: 'مايتبعتش: ' + lvRes.errs[0] }); return; }
        var r = { who: s.lvWho, type: s.lvType, start: s.lvStart, days: s.lvDays, state: 'مستنية المشرف المباشر' };
        self.commit({ leaves: s.leaves.concat([r]), lvWho: -1, lvType: '', lvStart: -1, lvDays: 1, lvErr: '', prev: null },
          'اتبعت طلب إجازة ' + r.type + ' لـ ' + CREW[r.who].name + ' · ' + r.days + ' يوم من ' + dayLabel(r.start) + evtTxt(EVT.LV));
      },
      lvList: s.leaves.slice().reverse().map(function (r) {
        var ok = r.state.indexOf('اتوافق') === 0;
        return { who: CREW[r.who].name + ' · ' + CREW[r.who].role, state: r.state, color: ok ? '#1F6A34' : '#9A4A00',
          what: 'إجازة ' + r.type + ' · ' + r.days + ' يوم · من ' + dayLabel(r.start) };
      }),
      changeNote: openStop ? 'الخط متسجل واقف بالفعل (' + openStop.type + ')، ولما يرجع دوس «رجع الشغل»' : 'بعد التأكيد الخط هيتسجل واقف «تغيير منتج» لحد ما تدوس «رجع الشغل» لما الإنتاج يبدأ تاني، عشان نحسب زمن التغيير الحقيقي',
      isStop: s.screen === 'stop', goStop: function () { self.setState({ screen: 'stop', stopErr: '', toast: '' }); },
      isStopped: !!openStop, notStopped: !openStop, isFault: s.stopType === 'عطل',
      stopWhat: openStop ? openStop.type + (openStop.mach ? ' · ' + openStop.mach : '') : '',
      stopFrom: openStop ? fmtMin(openStop.from) : '', stopDur: openStop ? fmtDur(nm - openStop.from) : '',
      stopTileSub: openStop ? 'الخط واقف من ' + fmtMin(openStop.from) : 'سجّل وقفة الخط',
      stopTileFg: openStop ? '#A11E14' : '#5F5E58', stopTileBd: openStop ? '#A11E14' : '#E3E1DA',
      netRun: fmtDur(Math.max(0, elapsed - stopMins)), stopTotal: fmtDur(stopMins), stopCount: s.stops.length,
      stopList: s.stops.slice().reverse().map(function (x) {
        return { what: x.type + (x.mach ? ' · ' + x.mach : ''), when: fmtMin(x.from) + '–' + (x.to == null ? 'دلوقتي' : fmtMin(x.to)), dur: fmtDur((x.to == null ? nm : x.to) - x.from) };
      }),
      stopTypes: STOP_TYPES.map(function (n) { return Object.assign({ name: n, pick: function () { self.setState({ stopType: n, stopMach: '', faultKind: '', faultStops: '', stopErr: '' }); } }, sel(s.stopType === n)); }),
      stopMachs: MACHS[s.line === 'w' ? 'w' : 's'].map(function (n) { return Object.assign({ name: n, pick: function () { self.setState({ stopMach: n, faultKind: '', stopErr: '' }); } }, sel(s.stopMach === n)); }),
      stopAgoOpts: [0, 5, 10, 15, 30].map(function (v) { return Object.assign({ name: v ? 'من ' + v + ' د' : 'دلوقتي', pick: function () { self.setState({ stopAgo: v }); } }, sel(s.stopAgo === v)); }),
      stopErr: s.stopErr,
      hasMach: s.stopType === 'عطل' && !!s.stopMach,
      faultKindOpts: s.stopMach ? machKinds(s.stopMach, s.line).map(function (k) { return Object.assign({ name: FK[k].name, pick: function () { self.setState({ faultKind: k, stopErr: '' }); } }, sel(s.faultKind === k)); }) : [],
      faultRoute: s.faultKind ? 'هيوصل تنبيه ' + FK[s.faultKind].code + ' لـ ' + FK[s.faultKind].to : 'النوع بيحدد التنبيه يروح لمين',
      faultStopOpts: [{ v: 'yes', name: 'أيوه، الخط وقف' }, { v: 'no', name: 'لأ، الخط شغال' }].map(function (o) {
        return Object.assign({ name: o.name, pick: function () { self.setState({ faultStops: o.v, stopErr: '' }); } }, sel(s.faultStops === o.v));
      }),
      whenQ: noStopFault ? 'العطل حصل امتى؟' : 'الخط وقف امتى؟',
      stopBtn: noStopFault ? '⚠ سجّل العطل (الخط شغال)' : '⛔ سجّل إن الخط وقف', stopBtnBg: noStopFault ? '#C26A00' : '#A11E14',
      hasFaults: s.faults.length > 0,
      faultList: s.faults.slice().reverse().map(function (f) {
        return { mach: f.mach, when: fmtMin(f.from) + '–' + (f.to == null ? 'دلوقتي' : fmtMin(f.to)), state: f.to == null ? 'لسه' : 'اتصلح · ' + fmtDur(f.to - f.from), color: f.to == null ? '#C26A00' : '#1F6A34' };
      }),
      openFaults: s.faults.filter(function (f) { return f.to == null; }).map(function (f) {
        return { mach: f.mach, from: fmtMin(f.from), dur: fmtDur(nm - f.from), fix: function () {
          self.setState({ screen: 'fix', fixKind: 'fault', fixIdx: s.faults.indexOf(f), fixAgo: 0, toast: '' });
        } };
      }),
      startWash: function () { self.quickStop('غسيل', nm); },
      startMold: function () { self.quickStop('تغيير إسطمبة', nm); },
      confirmStop: function () {
        if (!s.stopType) { self.setState({ stopErr: 'اختار سبب التوقف' }); return; }
        if (s.stopType === 'عطل' && !s.stopMach) { self.setState({ stopErr: 'اختار الماكينة اللي فيها العطل' }); return; }
        if (s.stopType === 'عطل' && !s.faultKind) { self.setState({ stopErr: 'اختار نوع العطل' }); return; }
        if (s.stopType === 'عطل' && !s.faultStops) { self.setState({ stopErr: 'قول العطل وقّف الخط ولا لأ' }); return; }
        var fk = s.stopType === 'عطل' ? FK[s.faultKind] : null;
        if (noStopFault) {
          var f = { mach: s.stopMach, kind: s.faultKind, from: nm - s.stopAgo, to: null };
          self.commit({ faults: s.faults.concat([f]), stopType: '', stopMach: '', faultKind: '', faultStops: '', stopAgo: 0, stopErr: '', prev: self.snap() },
            'اتسجل عطل ' + fk.name + ' في ' + f.mach + ' الساعة ' + fmtMin(f.from) + ' · الخط شغال' + evtTxt(fk));
          return;
        }
        var st = { type: s.stopType, mach: s.stopType === 'عطل' ? s.stopMach : '', kind: s.stopType === 'عطل' ? s.faultKind : '', from: nm - s.stopAgo, to: null };
        self.commit({ stops: s.stops.concat([st]), stopType: '', stopMach: '', faultKind: '', faultStops: '', stopAgo: 0, stopErr: '', prev: null },
          'الخط وقف الساعة ' + fmtMin(st.from) + ' · ' + st.type + (st.mach ? ' · ' + st.mach + ' (' + fk.name + ')' : '') + (fk ? evtTxt(fk) : '') + evtTxt(EVT.STOP));
      },
      resumeLabel: openStop && openStop.type === 'عطل' ? '✓ تم إصلاح العطل' : '✓ رجع الشغل',
      openResume: function () { if (openStop) self.setState({ screen: 'fix', fixKind: 'stop', fixIdx: -1, fixAgo: 0, toast: '' }); },
      isFix: s.screen === 'fix' && !!fixItem,
      fixTitle: fixIsFault ? 'تم إصلاح العطل' : 'رجوع الشغل',
      fixWhat: fixItem ? (fixItem.type || 'عطل') + (fixItem.mach ? ' · ' + fixItem.mach : '') + (s.fixKind === 'fault' ? ' · الخط شغال' : ' · الخط واقف') : '',
      fixFrom: fixItem ? fmtMin(fixItem.from) : '',
      fixQ: fixIsFault ? 'الماكينة رجعت تشتغل امتى؟' : 'الخط رجع يشتغل امتى؟',
      fixAgoOpts: [0, 5, 10, 15, 30].filter(function (v) { return fixItem && nm - v >= fixItem.from; }).map(function (v) {
        return Object.assign({ name: v ? 'من ' + v + ' د' : 'دلوقتي', pick: function () { self.setState({ fixAgo: v }); } }, sel(s.fixAgo === v));
      }),
      fixSummary: fixItem ? 'الساعة ' + fmtMin(fixEnd) + ' · ' + (fixIsFault ? 'مدة العطل ' : 'مدة التوقف ') + fmtDur(fixEnd - fixItem.from) : '',
      fixBtn: fixIsFault ? (s.fixKind === 'stop' ? '✓ تم الإصلاح والخط رجع يشتغل' : '✓ تم إصلاح العطل') : '✓ الخط رجع يشتغل',
      confirmFix: function () {
        if (!fixItem) return;
        var what = (fixItem.type || 'عطل') + (fixItem.mach ? ' · ' + fixItem.mach : '');
        if (s.fixKind === 'fault') {
          var fl = s.faults.map(function (x) { return x === fixItem ? Object.assign({}, x, { to: fixEnd }) : x; });
          self.commit({ faults: fl, prev: null, fixKind: '', fixIdx: -1, fixAgo: 0 }, 'تم إصلاح ' + what + ' الساعة ' + fmtMin(fixEnd) + ' · مدة العطل ' + fmtDur(fixEnd - fixItem.from) + ' · من غير توقف الخط · التنبيه اتقفل', true);
        } else {
          var sl = s.stops.map(function (x) { return x === fixItem ? Object.assign({}, x, { to: fixEnd }) : x; });
          self.commit({ stops: sl, prev: null, fixKind: '', fixIdx: -1, fixAgo: 0 }, (fixIsFault ? 'تم إصلاح العطل ورجع الشغل الساعة ' : 'رجع الشغل الساعة ') + fmtMin(fixEnd) + ' · توقف ' + fmtDur(fixEnd - fixItem.from) + ' · ' + what + ' · التنبيه اتقفل', true);
        }
      },
      showBack: s.screen !== 'home',
      backTo: (s.screen === 'stop' && (s.stopType || s.stopMach)) || (s.screen === 'crew' && s.crewTab !== 'att') || (s.screen === 'plan' && s.planTab === 'week') ? 'خطوة لورا' : 'للرئيسية',
      backAria: 'رجوع خطوة',
      goBack: function () {
        if (s.screen === 'stop') {
          if (s.faultStops) { self.setState({ faultStops: '', stopErr: '' }); return; }
          if (s.faultKind) { self.setState({ faultKind: '', stopErr: '' }); return; }
          if (s.stopMach) { self.setState({ stopMach: '', stopErr: '' }); return; }
          if (s.stopType) { self.setState({ stopType: '', stopErr: '' }); return; }
        }
        if (s.screen === 'crew' && s.crewTab !== 'att') { self.setState({ crewTab: 'att' }); return; }
        if (s.screen === 'plan' && s.planTab === 'week') { self.setState({ planTab: 'day' }); return; }
        if (s.screen === 'fix') { self.setState({ screen: s.fixKind === 'stop' ? 'stop' : 'home', toast: '' }); return; }
        self.setState({ screen: 'home', roundErr: '' });
      },
      showToast: !!s.toast && s.screen !== 'login' && s.screen !== 'register' && s.screen !== 'line',
      kpBottom: (s.toast && s.screen === 'stock') ? '70px' : '0px',
      openAlert: function () { self.setState({ screen: s.alertTo || 'home', alertMsg: '', toast: '' }); },
      testRound: function () { soundRound(); self.setState({ alertMsg: 'جه ميعاد جولة الساعة ' + hh(s.roundHour), alertTo: 'round' }); },
      testCount: function () { soundCount(); self.setState({ alertMsg: 'جه ميعاد جرد نص اليوم', alertTo: 'count' }); },
      isLogin: s.screen === 'login', isIn: s.screen !== 'login' && s.screen !== 'register' && s.screen !== 'line', isLine: s.screen === 'line', lineOpts: lineOpts,
      userName: USERS[s.user].name, lineTitle: L ? 'خط ' + L.name : '', isRegister: s.screen === 'register', regName: USERS[s.user].name,
      confirmRegister: function () { var d = s.devices.slice(); d[s.user] = 'this'; self.setState({ devices: d, screen: 'line', toast: '' }); }, isLog: s.screen === 'log', goLog: go('log'),
      pinDots: pinDots, keys: keys, pinErr: s.pinErr,
      userLine: USERS[s.user].name + ' · ' + (USERS[s.user].job || 'عجان') + ' · PRD-5-MIX · ' + (L ? L.code + ' · ' + shiftText(L) : ''),
      roundDue: !s.roundDone, logItems: logItems, logCount: s.log.length,
      netBg: s.online ? '#E8F3EC' : '#FDF0DC', netFg: s.online ? '#1F6A34' : '#8A4500', netDot: s.online ? '#1F7A3A' : '#C26A00',
      netText: s.online ? 'متصل · كل حاجة اتبعتت' : 'مفيش نت · ' + waiting + ' مستني',
      logout: function () { self.setState({ screen: 'login', line: null, pin: '', pinErr: '', toast: '' }); },
      confirmBatch: function () {
        if (openStop) { self.setState({ screen: 'home', toast: 'الخط واقف · دوس «رجع الشغل» الأول وبعدين سجّل العجنة' }); return; }
        var noShot = batchNeed.filter(function (n) { return !shots[n[0]]; });
        if (noShot.length) { self.setState({ batErr: 'ناقص صورة الميزان: ' + noShot.map(function (n) { return n[1]; }).join('، ') }); return; }
        var prev = self.snap(), st = Object.assign({}, s.stock), br = Object.assign({}, s.barrels);
        MAT_KEYS.forEach(function (k) { st[k] = Math.max(0, st[k] - P.recipe[k]); });
        br[s.product] = Math.max(0, br[s.product] - 1);
        self.commit({ prev: prev, batch: s.batch + 1, batchTimes: (s.batchTimes || []).concat([nowMin()]), lastTime: clock(), stock: st, barrels: br, scrap: 10, scrapD: 0, shots: dropShots('b'), batErr: '' },
          'اتسجلت عجنة ' + (s.batch + 1) + ' · سكرتة بسكوت ' + s.scrap + ' كجم · سكرتة عجين ' + s.scrapD + ' كجم' + (batchNeed.length ? ' · 📷 ' + shotsText(batchNeed.length) : '') + (br[s.product] <= 3 || MAT_KEYS.some(function (k) { return P.recipe[k] > 0 && st[k] < P.recipe[k] * 4; }) ? evtTxt(EVT.LOW) : ''));
      },
      confirmAdd: function () {
        var q = parseInt(s.addStr, 10);
        if (!q) { self.setState({ addErr: 'اكتب الكمية الأول' }); return; }
        var sub = s.adjMode === 'sub', it = info(s.addMat);
        if (sub && !s.subReason) { self.setState({ addErr: 'اختار سبب الخصم' }); return; }
        if (sub && q > it.bal) { self.setState({ addErr: 'الرصيد مايكفيش · عندك ' + it.bal + ' ' + it.unit }); return; }
        var byKg = it.unit === 'كجم';
        if (byKg && !shots['a:adj']) { self.setState({ addErr: 'صوّر الميزان والقراية باينة' }); return; }
        var d = sub ? -q : q, st = Object.assign({}, s.stock), br = Object.assign({}, s.barrels);
        if (it.pk) br[it.pk] = (br[it.pk] || 0) + d; else st[s.addMat] += d;
        self.commit({ prev: self.snap(), stock: st, barrels: br, addStr: '', addErr: '', subReason: '', shots: dropShots('a') }, (sub ? 'اتخصم ' : 'اتضاف ') + q + ' ' + it.unit + ' ' + it.name + (sub ? ' · السبب: ' + s.subReason : '') + (byKg ? ' · 📷 صورة ميزان' : ''));
      },
      confirmChange: function () {
        var br = Object.assign({}, s.barrels), old = PRODUCTS[s.product].name;
        if (s.back) br[s.product] = 0;
        var np = s.newProduct, rest = lineProducts.filter(function (k) { return k !== np; });
        var stops = openStop ? s.stops : s.stops.concat([{ type: 'تغيير منتج', mach: '', from: nm, to: null }]);
        self.commit({ prev: self.snap(), shots: dropShots('b'), batErr: '', product: np, newProduct: rest[0], barrels: br, rows: String(PRODUCTS[np].rows), stops: stops },
          'اتغير المنتج من ' + old + ' لـ ' + PRODUCTS[np].name + ' · ' + s.reason + (openStop ? '' : ' · الخط واقف (تغيير منتج) لحد رجوع الشغل'), true);
      },
      confirmRound: function () {
        var txt = 'اتسجلت جولة الساعة ' + hh(s.roundHour), need = [];
        if (!s.ovenShot) need.push('صورة الفرن');
        s.zones.forEach(function (z, i) { if (String(z).trim() === '') need.push('زون ' + zoneName(i)); });
        if (!s.formShot) need.push('صورة التشكيل');
        if (String(s.speed).trim() === '') need.push('سرعة التشكيل');
        if (!noW && String(s.rows).trim() === '') need.push('عدد البسكوت');
        if (isLast && s.wSak === '') need.push('وزن سكرتة العجين');
        if (isWeigh && s.wWaste === '') need.push('وزن الكنسة');
        // وزن بصفر يعني مفيش حاجة اتوزنت، فمش محتاج صورة
        var rShots = [];
        if (!noW) rShots.push(['r:wt', 'البسكوت']);
        if (isLast && parseFloat(s.wSak) > 0) rShots.push(['r:sak', 'سكرتة العجين']);
        if (isWeigh && parseFloat(s.wWaste) > 0) rShots.push(['r:waste', 'الكنسة']);
        rShots.forEach(function (n) { if (!shots[n[0]]) need.push('صورة ميزان ' + n[1]); });
        if (!s.cln) need.push('النضافة');
        if (s.cln === 'nok' && !s.clnWhat.length) need.push('إيه اللي مش نضيف');
        if (need.length) { self.setState({ roundErr: 'كل القياسات إجبارية · ناقص: ' + need.join('، ') }); return; }
        if (!noW) txt += ' · وزن البسكوت ' + wStr + ' جم لـ ' + s.rows + ' بسكوتة';
        if (isWeigh) txt += ' · كنسة ' + s.wWaste + ' كجم';
        txt += s.cln === 'ok' ? ' · المعجن نضيف (EVT-CLN-CHK)' : s.cln === 'fix' ? ' · المعجن كان محتاج نضافة واتنضف (EVT-CLN-CHK)' : ' · المعجن محتاج نضافة: ' + s.clnWhat.join('، ') + evtTxt(EVT.CLN);
        if (isLast) txt += ' · رصيد سكرتة العجين آخر اليوم ' + s.wSak + ' كجم (رصيد بداية بكره، وبدأنا النهارده بـ ' + s.sakOpen + ')';
        if (rShots.length) txt += ' · 📷 ' + shotsText(rShots.length);
        var oor = [];
        REF.z.forEach(function (t, i) { var v = parseFloat(s.zones[i]); if (!isNaN(v) && Math.abs(v - t) > 10) oor.push(zoneName(i) + ' ' + v + '°'); });
        if (Math.abs(parseFloat(s.speed) - REF.sp) > 3) oor.push('السرعة ' + s.speed);
        var wv = parseFloat(wStr), wt0 = P.target * rowsN, wtl = P.tol * rowsN;
        if (!noW && !isNaN(wv) && (wv > wt0 + 0.001 || wv < wt0 - wtl - 0.001)) oor.push('الوزن ' + wStr + ' جم');
        // كل جولة بتدخل في متوسط المنتج على المدى الطويل
        var nz = REF.z.map(function (t, i) { var v = parseFloat(s.zones[i]); return isNaN(v) ? t : (t * REF.n + v) / (REF.n + 1); });
        var nsp = isNaN(parseFloat(s.speed)) ? REF.sp : Math.round(((REF.sp * REF.n + parseFloat(s.speed)) / (REF.n + 1)) * 100) / 100;
        var nref = Object.assign({}, s.ref); nref[s.product] = { z: nz, sp: nsp, n: REF.n + 1 };
        if (oor.length) txt += ' · برة المدى: ' + oor.join('، ') + evtTxt(EVT.OOR);
        self.commit({ ref: nref, sakClose: isLast ? s.wSak : s.sakClose, roundDone: true, roundHour: s.roundHour + 1, cln: '', clnWhat: [], zoneSel: -1, wSak: '', wWaste: '', weight: '', ovenShot: false, formShot: false, shots: dropShots('r'), roundErr: '', prev: null }, txt);
      },
      confirmCount: function () {
        var cW = countItems.filter(function (c) { return c.weigh; }), cNo = cW.filter(function (c) { return !shots['c:' + c.key]; });
        if (cNo.length) { self.setState({ countErr: 'ناقص صورة الميزان: ' + cNo.map(function (c) { return c.name; }).join('، ') }); return; }
        var st = Object.assign({}, s.stock);
        MAT_KEYS.forEach(function (k) { var v = parseFloat(s.count[k]); if (!isNaN(v)) st[k] = v; });
        var br = Object.assign({}, s.barrels);
        lineProducts.forEach(function (k) { if (!(s.barrels[k] > 0)) return; var v = parseFloat(s.count['b_' + k]); if (!isNaN(v)) br[k] = v; });
        self.commit({ stock: st, barrels: br, prev: null, count: { flour: '', sugar: '', short: '', fruc: '', ghee: '', butter: '', honey: '', corn: '', orc: '' }, countSel: 0, shots: dropShots('c'), countErr: '' }, 'اتسجل الجرد والرصيد اتظبط على الفعلي' + (cW.length ? ' · 📷 ' + shotsText(cW.length) : ''));
      },
      undo: function () {
        if (!s.prev) return;
        self.commit(Object.assign({}, s.prev, { prev: null }), 'اتلغت آخر عملية');
      }
    };
  }
}

AppRuntime.mount(MixerApp, {});

})();
