# نشر الـ API على Vercel، خطوة بخطوة

المشروع ده TODO list API صغير: Node + Express + Postgres، وكله بيشتغل كـ function واحدة على Vercel. فيه تسجيل ودخول، وكل مستخدم بيشوف تودوهات بتاعته بس.

الوقت المتوقع: ٢٠ دقيقة.

---

## قبل ما تبدأ، تلات حاجات مهمة

1. **على Vercel مفيش ديسك ثابت.** فمينفعش نخزن في ملف على السيرفر. لازم داتابيز Postgres خارجية، وهنستخدم Neon وهو مجاني.

2. **من غير `DATABASE_URL` الـ API بيشتغل بذاكرة مؤقتة.** البيانات بتتمسح أول ما السيرفر يعيد التشغيل. على Vercel ده معناه إن كل cold start بيبدأ فاضي. يعني في النشر `DATABASE_URL` إجباري مش اختياري.

3. **`JWT_SECRET` إجباري كمان.** من غيره التسجيل والدخول بيرجعوا خطأ 500 برسالة واضحة. ولو غيرت قيمته بعدين، كل الناس اللي مسجلة دخول بتخرج وتحتاج تسجل دخول تاني.

---

## اللي هتحتاجه

- حساب GitHub (مجاني)
- حساب Vercel (مجاني، وتقدر تدخل بيه بحساب GitHub)
- حساب Neon (مجاني، وتقدر تدخل بيه بحساب GitHub)
- المشروع نفسه: فك ضغط `todo-api.zip`

---

## الخطوة 1: فك الضغط

فك الضغط في أي مكان على جهازك، هيطلعلك فولدر اسمه `todo-api`، وجواه `package.json` و`api` و`lib` و`public` وغيرهم.

مهم: اللي هترفعه على GitHub هو **محتويات** الفولدر ده، مش الفولدر نفسه. يعني `package.json` لازم يبقى في جذر المستودع على طول.

---

## الخطوة 2: جرّبه على جهازك (اختياري، بس بينقذك من وجع دماغ)

محتاج Node.js 20 أو أحدث. اتأكد:

```bash
node -v
```

بعدين من جوه فولدر `todo-api`:

```bash
npm install
npm start
```

افتح `http://localhost:3000` في المتصفح. هتلاقي صفحة اختبار صغيرة: اضغط **Create account**، اكتب إيميل وباسورد (٨ حروف على الأقل)، وبعدها ضيف تودو.

البيانات هنا في الذاكرة، وبتتمسح أول ما تقفل السيرفر. ده طبيعي.

عايز تجربه على Postgres من الأول؟ بعد ما تخلص الخطوة 3، شغله كده (على ماك أو لينكس):

```bash
DATABASE_URL="الـ connection string من نيون" JWT_SECRET="سلسلة-عشوائية-طويلة" npm start
```

وعلى ويندوز في PowerShell:

```powershell
$env:DATABASE_URL="الـ connection string من نيون"; $env:JWT_SECRET="سلسلة-عشوائية-طويلة"; npm start
```

---

## الخطوة 3: اعمل داتابيز مجانية على Neon

1. افتح `neon.com` واضغط **Sign up**. تقدر تسجل بحساب GitHub على طول.
2. أول ما تدخل، اضغط **New Project** (أو Create project).
3. الاسم أي حاجة، مثلاً `todo-api`. والمنطقة (Region) اختار الأقرب لك، زي `AWS eu-central-1` (فرانكفورت).
4. اضغط **Create project** واستنى ثواني.
5. من فوق في الصفحة اضغط **Connect**. هيفتحلك نافذة اسمها **Connect to your branch**.
6. سيب **Connection pooling** شغال زي ما هو، واتأكد إن Database اسمها `neondb` و Role اسمها `neondb_owner`.
7. هتلاقي في النافذة **Connection string** شكله زي ده:

   ```
   postgresql://neondb_owner:AbC123@ep-cool-name-123456-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require
   ```

8. اضغط **Copy** وخزنه في مكان آمن. ده فيه باسورد الداتابيز، فمتنشرهوش.

**مش محتاج تعمل جداول ولا تكتب SQL.** الكود بيعمل الجداول لوحده أول ما يستقبل أول طلب.

---

## الخطوة 4: حط المشروع على GitHub

### الطريقة من الموقع (أسهل لو مش متعود على git)

1. افتح `github.com` واعمل **New repository**.
2. الاسم `todo-api`، واختار Private أو Public زي ما تحب. **متعملش** علامة على "Add a README".
3. في صفحة المستودع الفاضية اضغط **uploading an existing file**.
4. افتح فولدر `todo-api` على جهازك، وحدد اللي جواه كله **ما عدا** فولدر `node_modules` (لو موجود)، واسحبهم في الصفحة.
5. اضغط **Commit changes**.

### أو من التيرمنال

```bash
cd todo-api
git init
git add .
git commit -m "first commit"
git branch -M main
git remote add origin https://github.com/USERNAME/todo-api.git
git push -u origin main
```

بدل `USERNAME` باسم حسابك. ولو ظهرلك إن فيه ملفات مش مرفوعة، اتأكد إن `.gitignore` موجود، هو اللي بيمنع رفع `node_modules`.

---

## الخطوة 5: اربط المستودع بـ Vercel

1. افتح `vercel.com` واضغط **Sign up** أو **Log in**، واختار **Continue with GitHub**.
2. اضغط **Add New** ثم **Project**.
3. هتلاقي مستودع `todo-api` في القائمة، اضغط **Import**.
4. في صفحة الإعدادات:
   - **Framework Preset**: اختار `Other`
   - **Build Command**: سيبها فاضية
   - **Output Directory**: سيبها فاضية
   - **Root Directory**: سيبها `./`
5. **متضغطش Deploy لسه.** الأول المتغيرات في الخطوة اللي بعدها.

---

## الخطوة 6: ضيف المتغيرات

في نفس الصفحة، افتح قسم **Environment Variables** وضيف اتنين:

**الأول:**

- Key: `DATABASE_URL`
- Value: الـ connection string اللي نسخته من Neon، بالكامل من `postgresql://` لحد آخر حرف
- Environment: سيبها على Production (وزود Preview لو حابب)

اضغط **Add**.

**التاني:**

- Key: `JWT_SECRET`
- Value: سلسلة عشوائية طويلة، ٣٢ حرف على الأقل. تقدر تولدها بأمر في التيرمنال:

  ```bash
  node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
  ```

  أو أي سلسلة طويلة عشوائية من عندك. المهم متكونش كلمة سهلة زي `secret` أو `123456`.

- Environment: Production

اضغط **Add**.

---

## الخطوة 7: Deploy

اضغط **Deploy** واستنى دقيقة تقريباً. لما يخلص هيديك لينك زي:

```
https://todo-api-xxxx.vercel.app
```

---

## الخطوة 8: اختبر من المتصفح

**أول حاجة، الصحة:**

افتح `https://YOUR-URL.vercel.app/api/health`

لازم تشوف حاجة زي:

```json
{ "ok": true, "storage": "postgres", "time": "2026-12-06T10:00:00.000Z" }
```

لو `storage` مكتوب `memory`، يبقى `DATABASE_URL` مش واصل للـ function. ارجع للخطوة 6 واتأكد إنك ضفته، وبعدين اعمل **Redeploy** من تبويب Deployments.

**تاني حاجة، الصفحة:**

افتح `https://YOUR-URL.vercel.app`

هتلاقي صفحة الاختبار. اضغط **Create account**، سجّل بإيميل وباسورد، وبعدها ضيف تودو، وعلّم عليه إنه خلص، وامسحه. جرّب كمان **Log out** و **Log in** تاني بنفس البيانات.

التوكن بيتخزن في المتصفح ده بس، فلو فتحت الصفحة من متصفح تاني هتحتاج تسجل دخول تاني.

---

## الخطوة 9: اختبر بـ curl

بدل `YOUR-URL` بلينك مشروعك.

```bash
BASE="https://YOUR-URL.vercel.app"
```

**١) اعمل حساب** (بيرجع `token`، خده):

```bash
curl -s -X POST "$BASE/api/auth/register" \
  -H "Content-Type: application/json" \
  -d '{"email":"me@example.com","password":"password123"}'
```

**٢) دخول** (لو عندك حساب أصلاً):

```bash
curl -s -X POST "$BASE/api/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"me@example.com","password":"password123"}'
```

**٣) حط التوكن في متغير** (على ماك أو لينكس، ولو مش عندك `jq` انسخ التوكن بإيدك من الرد):

```bash
TOKEN=$(curl -s -X POST "$BASE/api/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"me@example.com","password":"password123"}' | jq -r .token)

echo $TOKEN
```

**٤) مين أنا:**

```bash
curl -s "$BASE/api/auth/me" -H "Authorization: Bearer $TOKEN"
```

**٥) ضيف تودو:**

```bash
curl -s -X POST "$BASE/api/todos" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"title":"أول تودو","notes":"من الـ API","due_date":"2026-12-20"}'
```

**٦) هات كل التودوهات:**

```bash
curl -s "$BASE/api/todos" -H "Authorization: Bearer $TOKEN"
```

**٧) فلتر وبحث:**

```bash
curl -s "$BASE/api/todos?done=false" -H "Authorization: Bearer $TOKEN"
curl -s "$BASE/api/todos?q=تودو" -H "Authorization: Bearer $TOKEN"
```

**٨) تودو واحد، تعديل، مسح** (بدل `ID` بالـ id اللي رجعلك):

```bash
curl -s "$BASE/api/todos/ID" -H "Authorization: Bearer $TOKEN"

curl -s -X PATCH "$BASE/api/todos/ID" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"done":true}'

curl -s -X DELETE "$BASE/api/todos/ID" -H "Authorization: Bearer $TOKEN" -o /dev/null -w "%{http_code}\n"
```

**٩) من غير توكن** (لازم يرجع 401):

```bash
curl -s "$BASE/api/todos"
```

على ويندوز: استخدم **Git Bash** عشان الأوامر دي تشتغل زي ما هي. في PowerShell علامات الاقتباس والـ `\` بيختلفوا.

---

## الخطوة 10: بعد أي تغيير

- لو غيرت الكود: ارفعه على GitHub، وVercel هيعمل Deploy لوحده.
- لو ضفت أو غيرت متغير: لازم **Redeploy** من تبويب Deployments، المتغيرات مش بتتطبق لوحدها.
- لو غيرت `JWT_SECRET`: كل التوكنات القديمة بتبطل، يعني كل المستخدمين هيتطردوا ويسجلوا دخول تاني. ده متوقع ومش عطل.

---

## حاجات أمان لازم تعرفها

- `JWT_SECRET` هو مفتاح توقيع التوكنات. أي حد يعرفه يقدر يعمل توكن لأي مستخدم. خليه سري وماتحطوش في الكود ولا على GitHub.
- الباسوردات متخزنة مشفرة بـ bcrypt، مش نص عادي، فحتى لو حد شاف الداتابيز مش هيشوف الباسوردات.
- التوكن صالح ٧ أيام، وبعدها لازم تسجل دخول تاني.
- المشروع مش فيه تأكيد إيميل ولا استرجاع باسورد ولا rate limiting. لو هتستخدمه في حاجة حقيقية، دي أول حاجات تزودها.

---

## مشاكل شائعة

**التسجيل بيرجع 500 ورسالة فيها `JWT_SECRET is not set`**
المتغير مش متضاف أو ضفته بعد النشر. ضيفه من Settings ثم Environment Variables، وبعدين اعمل Redeploy.

**`/api/health` بيرجع `storage: "memory"`**
`DATABASE_URL` مش واصل. اتأكد من الاسم بالظبط، وإنه متضاف على Production، وإنك عملت Redeploy بعده.

**500 ورسالة عن الاتصال بالداتابيز**
غالباً الـ connection string ناقص أو فيه مسافة زيادة. جرب تشيل `&channel_binding=require` من آخره واحفظ واعمل Redeploy.

**401 على `/api/todos`**
مش باعت `Authorization: Bearer <token>`، أو التوكن انتهى، أو نسخته ناقص. اعمل login تاني وخد توكن جديد.

**الصفحة الرئيسية بترجع 404**
اتأكد إن `vercel.json` موجود في جذر المستودع، وإن `public/index.html` مرفوع.

**أول طلب بعد فترة سكون بياخد ثانية أو اتنين**
طبيعي. Neon بيدخل وضع السكون بعد ٥ دقايق خمول، وأول استعلام بيصحيه. تاني طلب بيكون سريع.

**Deploy فشل ورسالة إنه مش لاقي `package.json`**
يبقى رفعت الفولدر نفسه بدل محتوياته. جذر المستودع لازم يكون فيه `package.json` على طول.
