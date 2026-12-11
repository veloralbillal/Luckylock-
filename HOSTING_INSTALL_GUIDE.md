# Direct Hosting Installation Guide (বাংলা + English)

এই প্রজেক্টটি নতুন হোস্টিংয়ে (cPanel Node.js, aaPanel, CyberPanel, VPS, Render, Railway বা Docker) আপলোড করে সরাসরি ইনস্টল করার জন্য নিচের যেকোনো একটি পদ্ধতি অনুসরণ করুন।

---

## Method 1: cPanel Shared Hosting (Setup Node.js App)

1. প্রজেক্টের ফাইলগুলো ZIP করে cPanel File Manager-এ একটি ফোল্ডারে Upload ও Extract করুন (`node_modules` বাদে)। নিশ্চিত করুন যেন ফাইলগুলো কোনো ডাবল সাব-ফোল্ডারের ভেতর না থেকে সরাসরি অ্যাপ ফোল্ডারেই থাকে (অর্থাৎ সরাসরি `app.cjs`, `package.json`, `prebuilt/` দেখা যায়)।
2. cPanel-এ **Setup Node.js App** ওপেন করে **Create Application** ক্লিক করুন:
   - **Node.js version**: `18` বা `20` বা `22`
   - **Application mode**: `Production`
   - **Application root**: আপনার আপলোড করা ফোল্ডারের নাম (যেখানে `app.cjs` আছে)
   - **Application URL**: আপনার ডোমেইন/সাবডোমেইন (যেমন `luckylock.veloralbillal.top`)
   - **Application startup file**: `app.cjs`
3. **Environment variables** এ নিচের ভ্যারিয়েবলগুলো যোগ করুন:
   - `NODE_ENV` = `production`
   - `SESSION_SECRET` = যেকোনো 32+ ক্যারেক্টারের র‍্যান্ডম কী
   - `FORCE_INSTALL_REDIRECT` = `true` (প্রথমবার `/install` অটো-ওপেন করার জন্য)
4. **`prebuilt/` ফোল্ডারের ভেতরে সার্ভার ও ফ্রন্টএন্ড সম্পূর্ণ বিল্ড করা আছে** — তাই **Run NPM Install** বা **Run JS script -> build** না চালালেও `app.cjs` সরাসরি চলবে এবং আর `503 Service Unavailable` এরর হবে না।
5. যদি ডোমেইন ওপেন করলে **`403 Forbidden (Access to this resource on the server is denied)`** বা **`404 Not Found`** দেখায়:
   - **কারণ ১ (`.htaccess`-এ `Options -Indexes`, `DirectoryIndex disabled` বা `app.cjs` ব্লক থাকা / Passenger লিংক নেই):** cPanel LiteSpeed সার্ভারে `.htaccess`-এর ভেতর `Options -Indexes`, `DirectoryIndex disabled` অথবা `app.cjs` ডিনাই করা থাকলে সরাসরি `403 Forbidden` আসে। এছাড়া ZIP ফাইল সরাসরি `public_html` বা ডোমেইন ফোল্ডারে Extract করলে cPanel-এর `CLOUDLINUX PASSENGER CONFIGURATION` নষ্ট হতে পারে।
     - **সমাধান A (সবচেয়ে সহজ):** File Manager থেকে আপনার ডোমেইন ফোল্ডারের (`public_html` বা সাবডোমেইন ফোল্ডার) `.htaccess` ফাইলটি **Edit** বা **Delete** করে পরিষ্কার করুন (অথবা ভেতর থেকে `Options -Indexes`, `DirectoryIndex disabled`, এবং `app.cjs` ব্লক করার লাইনগুলো মুছে দিন)। তারপর **cPanel → Setup Node.js App → Edit → Save → Restart** ক্লিক করুন — cPanel নতুন করে সঠিক `.htaccess` তৈরি করে দেবে।
     - **সমাধান B (সবচেয়ে নিরাপদ পদ্ধতি):** প্রজেক্টের ফাইলগুলো `public_html`-এ না রেখে আলাদা একটি ফোল্ডারে রাখুন (যেমন `/home/username/lottery-app`)। এরপর cPanel → **Setup Node.js App**-এ গিয়ে **Application root** = `lottery-app`, **Application URL** = আপনার ডোমেইন (`yourdomain.com`, পরের পাথ ঘর খালি), **Application startup file** = `app.cjs` দিয়ে **Save / Restart** দিন। এতে `public_html` সম্পূর্ণ ঝামেলামুক্ত থাকবে।
   - **কারণ ২ (ফোল্ডার পারমিশন বা ডাবল সাব-ফোল্ডার):** ডোমেইন ফোল্ডার ও অ্যাপ ফোল্ডারের Permission `0755` এবং ফাইলগুলোর Permission `0644` আছে কিনা দেখুন; আর ZIP Extract করার পর যেন ফাইলগুলো ডাবল সাব-ফোল্ডারে (`lottery-app/lottery-app/app.cjs`) না থাকে।
6. অ্যাপটি **Start / Restart** করুন।
7. ব্রাউজারে `https://yourdomain.com/install` ওপেন করে ৩ ধাপে আপনার Site Name ও Admin Account সেট করে নিন। ইনস্টল শেষ হলে `/install` অটোমেটিক লক হয়ে যাবে।

---

## Method 2: VPS / Ubuntu / aaPanel / CyberPanel (1-Command Installer)

ফাইল আপলোড করার পর আপনার সার্ভারের টার্মিনালে ফোল্ডারটির ভেতর থেকে শুধু এই কমান্ডটি চালান:

```bash
bash install.sh
```

এটি অটোমেটিক:
- Node.js ভার্সন চেক করবে
- সুরক্ষিত র‍্যান্ডম `SESSION_SECRET` সহ `.env` ফাইল তৈরি করবে
- `data/` ফোল্ডার প্রস্তুত করবে
- ডিপেন্ডেন্সি ইনস্টল ও প্রোডাকশন বিল্ড করবে
- PM2 থাকলে সার্ভার চালু করে দেবে

এরপর ব্রাউজারে `http://YOUR-DOMAIN:3000/install` ওপেন করে ওয়েব ইনস্টলার সম্পূর্ণ করুন।

---

## Method 3: Docker / Render / Railway / Coolify

সরাসরি রিপোজিটরি বা ফোল্ডার ডিপ্লয় করুন — `Dockerfile` অটোমেটিক ডিটেক্ট হয়ে বিল্ড ও রান হবে। ডেটা স্থায়ী রাখতে `/app/data` ফোল্ডারে একটি Persistent Volume মাউন্ট করুন এবং Environment Variables-এ `SESSION_SECRET` সেট করুন। তারপর `https://yourdomain.com/install` ওপেন করুন।

---

## Security Lock Note
ইনস্টলেশন শেষ হলে `data/.installed.lock` ফাইল তৈরি হয় এবং `/install` পার্মানেন্টলি লক হয়ে যায়। কখনো আবার নতুন করে ইনস্টল করতে চাইলে হোস্টিং File Manager থেকে `data/.installed.lock` ডিলিট করে `/install` পেজ রিফ্রেশ করুন।
