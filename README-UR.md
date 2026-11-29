# AI Full Video Maker V7 — Backend Starter

یہ V7 کا پہلا backend مرحلہ ہے۔ یہ browser سے کہانی لیتا ہے، Fal queue میں منتخب video model کو بھیجتا ہے، پھر status چیک کرکے تیار ویڈیو کا URL واپس کرتا ہے۔

## Endpoints
- `GET /api/health` — backend اور Fal key configuration چیک
- `POST /api/generate` — کہانی کو prompt بنا کر Fal queue میں جمع
- `GET /api/status/:job_id` — generation status اور مکمل ہونے پر video URL

## اہم حقیقت
یہ ابھی ایک model endpoint کو ایک generation request بھیجتا ہے۔ یہ ابھی مکمل 90 سیکنڈ multi-scene pipeline نہیں ہے۔ خودکار scene planning، ہر scene کی الگ image/video، voiceover، music، captions، FFmpeg stitching اور cloud storage اگلے مراحل ہیں۔ Model کی اپنی duration، pricing اور input/output حدود لاگو ہوں گی۔

## API Key محفوظ رکھیں
Fal key کو HTML، JavaScript یا چیٹ میں نہ ڈالیں۔ Local test کے لیے `.env.example` کی copy بنا کر `.env` بنائیں اور اس میں `FAL_KEY` رکھیں۔ `.env` کو GitHub پر upload نہ کریں۔ اگر key کبھی public ہو جائے تو Fal dashboard سے اسے revoke کرکے نئی key بنائیں۔

## Render پر deploy
1. ZIP unzip کریں اور پورا folder GitHub repository میں upload کریں۔
2. Render میں New → Web Service منتخب کرکے repository connect کریں۔
3. `render.yaml` detect ہونے دیں۔
4. Render Environment Variables میں `FAL_KEY` شامل کریں اور اپنی key value رکھیں۔
5. Deploy کے بعد `https://YOUR-SERVICE.onrender.com/api/health` کھولیں۔
6. اگر `fal_key_configured: true` آئے تو key server تک پہنچ گئی۔
7. اپنے V6 کے Backend URL خانے میں `https://YOUR-SERVICE.onrender.com/api/generate` درج کریں۔

## Model
Default `FAL_VIDEO_MODEL=fal-ai/ovi` ہے۔ Model کی availability اور schema بدل سکتی ہے۔ دوسرا model استعمال کرنے سے پہلے اس کی Fal API documentation دیکھیں؛ ضرورت پڑنے پر server کا input payload بھی بدلنا ہوگا۔

## V6 مطابقت
V6 پہلے ہی `POST /api/generate` اور `GET /api/status/:job_id` استعمال کرتا ہے۔ یہی endpoints یہاں موجود ہیں۔