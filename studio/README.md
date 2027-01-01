# استوديو KODZ

بيئة مونتاج وموشن جرافيك تشتغل بالأوامر. الموشن بـ HTML وGSAP عن طريق HyperFrames، والمونتاج بـ ffmpeg، والثري دي بـ three.js.

## التجهيز

```bash
./setup.sh
```

يحتاج Node 22.19 أو أحدث، وffmpeg، وChrome، وPlaywright.

## الموظفين

اكتب لكلود `/kodz` ومعه المطلوب، مثل: `/kodz كمّل معرض الأعمال` أو `/kodz إعلان لمطعم شاورما`. المدير يوزّع الشغل، ويرسل لك نتيجة كل خطوة، وينتظر اختيارك.

مساعد هو المدير. وفريقه في `.claude/agents/`: نديم المسوّق، راصد الباحث، بيان الكاتب، بديع المصمم، رعد المحرك، حازم المراجع. نادِ أي واحد باسمه. ومراجعهم في `agent/`: `brand.md` للاستوديو وقراراتك، و`styles.md` لمكتبة الستايلات.

```bash
npm run collect -- portfolio            # يجمع مراجع وصور حسب research/queries.json
npm run deck -- portfolio options.json  # يحوّل الملف إلى PDF بمقاس الجوال، وأضف --png للصور
python3 projects/portfolio/art/draw.py  # يعيد رسم صور البراندات
npm run board -- naqisna --film goal    # ستوري بورد: PDF وPNG ومسودة MP4 بالتوقيت
```

مشاريع العملاء ابدأ اسمها بـ `client-`، فلا تدخل المستودع العام.

## السكربت

اكتب لكلود `/script` ومعه المنتج والمنصة والمدة. يقترح الفكرة ويكتب المشاهد في `projects/ad/script.json`، ثم:

```bash
npm run script -- ad
```

يفحص طول التعليق على كل مشهد، ويطلع `script.pdf` للعميل و`subs.srt` جاهز للمونتاج. حساب النطق تقديري على 2.3 كلمة في الثانية، غيّره بـ `--wps`. بعد تسجيل الصوت عدّل توقيت الترجمة عليه.

## الموشن

```bash
npm run new -- ad tall             # مشروع جديد: tall أو wide أو square
npm run preview -- ad              # معاينة في المتصفح
npm run check -- ad                # أخطاء، نص خارج منطقة الأمان، تباين
npm run render -- ad --quality draft
npm run render -- ad --quality delivery
npm run render -- ad --format mov  # خلفية شفافة ProRes 4444
```

الأفلام المرسومة بالكود والثري دي، كل فيلم ملف واحد في `projects/<اسم>/films/` (التفاصيل في `engine/README.md`):

```bash
node engine/film.mjs portfolio zebag at 0,3,6   # ورقة لقطات
node engine/film.mjs portfolio zebag look       # الحركة بسرعة
node engine/film.mjs portfolio zebag draft      # مسودة بصوتها، ثم final للنهائي
```

أفلام HyperFrames في `projects/ad/index.html`، والألوان في أوله. حرّك العربي بالكلمة وليس بالحرف، حتى لا تنفصل الحروف.

## المونتاج

حط الخام في `projects/ad/footage/`، واكتب القطعات في `projects/ad/cut.json`:

```json
{
  "size": [1080, 1920],
  "fps": 30,
  "lufs": -14,
  "clips": [
    { "src": "footage/a.mp4", "in": 2, "out": 4.5 },
    { "src": "footage/b.mp4", "in": 0, "out": 2, "speed": 0.8 },
    { "src": "footage/c.mp4", "in": 3, "out": 5, "fade": 0.4, "transition": "slideleft" },
    { "src": "footage/logo.png", "out": 1.5, "fit": "contain" }
  ],
  "voice": { "src": "footage/vo.wav", "at": 1 },
  "music": { "src": "footage/music.mp3", "volume": 0.35 },
  "subs": "subs.srt",
  "lut": "look.cube"
}
```

```bash
npm run cut -- ad --draft   # سريع للمراجعة
npm run cut -- ad           # النسخة النهائية، renders/cut.mp4
```

- بدون `fade` القطع مباشر. أسماء الانتقالات هي أسماء `xfade` في ffmpeg.
- الموسيقى تنخفض وحدها تحت الصوت. أضف `"duck": false` لإيقاف ذلك.
- الترجمة العربية بخط Alexandria، وفي العمودي ترتفع فوق أزرار المنصات.
- المسارات في `cut.json` نسبةً إلى مجلد المشروع. لدمج الموشن مع التصوير، استخدم ملف الرندر كلقطة: `renders/film.mp4`.

## التسليم

```bash
npm run deliver -- ad --loop 2-9.6 --master
```

يأخذ آخر رندر ويطلع في `projects/ad/out/` الملفات بأسماء صفحة الأعمال: `ad.mp4` و`loop-ad.mp4` و`loop-ad.jpg`، ومعها ماستر ProRes عند إضافة `--master`.

## الثري دي

```bash
.venv/bin/python scene.py   # أي سكربت يبدأ بـ import bpy
```

الرندر في السحابة على المعالج بدون كرت شاشة، فالمشاهد الثقيلة أسرع على جهازك.

## ما يدخل المستودع

`footage/` و`renders/` و`out/` والسكربتات مستثناة من Git. في جلسة سحابية تُحذف مع الجلسة، فنزّل ملفاتك قبل ما تقفلها.

## الرخص

Alexandria وخطوط `fonts/display/` برخصة OFL، وHyperFrames برخصة Apache 2.0، وGSAP برخصته المجانية.
