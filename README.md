# SafeWork · ХАБ зураг шинжилгээ

Хэрэглэгч тоног төхөөрөмж, орчин, хамгаалах хэрэгслийн зураг илгээнэ. Claude шинжилгээ хийж оноо, зөвлөгөөний ноорог гаргана. Админ зөвлөгөөг сонгож, засаж, нэмэлт зөвлөгөө өгсний дараа хэрэглэгчид үр дүн харагдана.

## Стек

- Frontend: Next.js, Vercel
- Backend: Firebase Auth, Firestore, Storage, Cloud Functions
- Нэвтрэлт: WeSend SMS / имэйл OTP
- Шинжилгээ: Claude API

## Локал ажиллуулах

1. `.env.example`-ийг хуулж `.env.local` болгоно.
2. `functions/.env` дотор `ADMIN_CONTACTS` тохируулна. Жишээ: `99112233,admin@example.mn`
3. Жинхэнэ түлхүүр байхгүй бол emulator дээр OTP код `000000`, шинжилгээ жишээ дүгнэлтээр ажиллана.

```bash
npm install
npm --prefix functions install
npm run emulators
npm run dev
```

## Deploy

```bash
firebase use safework-4f2dc
firebase functions:secrets:set WESEND_API_KEY
firebase functions:secrets:set ANTHROPIC_API_KEY
firebase deploy
```

Vercel дээр `NEXT_PUBLIC_*` хувьсагчдыг тохируулж, `NEXT_PUBLIC_USE_EMULATORS=false`, `NEXT_PUBLIC_FUNCTIONS_BASE_URL`-ийг Cloud Function хаягаар солино.

Админ эрх `ADMIN_CONTACTS` жагсаалтад байгаа утас эсвэл имэйлээр нэвтэрсэн хэрэглэгчид олгогдоно.
