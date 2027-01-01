# محرك الموشن

- `l2.js`, `e3.js`: رسم ثنائي الأبعاد على Canvas: تنعيم، نوابض، تظليل محبب، نص عربي كمسارات.
- `film.mjs`: يرندر فيلم من ملف واحد `films/<film>.js`، على كل الأنوية. أوضاعه: `at` ورقة لقطات، `look` معاينة حركة، `draft`، `final`.
  - ثنائي الأبعاد: `export const dur, fps, draw(t)` على Canvas.
  - ثلاثي الأبعاد: `export const dur, fps, build()` يرجع فيلم three.js لـ`scripts/kit.js`، و`over(t)` للكتابة فوقه. الكت يجمع أكثر من تمريرة لكل إطار: ضبابية حركة، عمق ميدان، وظل ناعم.
  - معدن سايل أو أشكال تذوب ببعض: مربع واحد يغطي الشاشة وعليه شيدر SDF، بنفس الكاميرا ونفس `set(t)`.
  - الصوت من `films/.<film>/mix.wav`.
- `words.py`: يحوّل اسم العلامة إلى مسارات، عشان ينبني من قطع أو ينعرف مكان نقاطه.
- `gl.py`: يحوّل النص العربي إلى مسارات تتشوه بدون كسر الاتصال (`uharfbuzz`, `fonttools`, `skia-pathops`).
- `snd.py`: مؤثرات وموسيقى ومكساج (`numpy`, `scipy`, `soundfile`).
- `clay.html`: ستايل الطين (SDF على WebGL2) بحركة على الاثنين. الصوت: `clay_sound.py`.
- `render.sh`: معاينة أو رندر كامل. `Z=1.5` ينعّم حواف الطين.
- `measure.py`: يقيس إيقاع أي فيديو: نسبة الثبات، سرعة القطع، مساحة الحركة، عدد الألوان.

```bash
bash render.sh clay test 0,1.5,3,6
Z=1.5 bash render.sh clay full 12
```

خط Baloo Bhaijaan 2 برخصة SIL OFL 1.1.
