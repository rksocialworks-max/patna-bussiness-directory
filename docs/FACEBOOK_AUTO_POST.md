# Facebook Auto Post — Patna Business Directory

Ye system har din **ek Hindi post** Facebook Page “Patna Business Directory” par
automatic publish karta hai. Post me ek branded poster image, Hindi caption aur
website link hota hai.

Publishing **GitHub Actions** se hoti hai (daily cron), kyunki Firebase Cloud
Functions ke liye Blaze plan chahiye. Koi server ya laptop 24x7 on rakhne ki
zarurat nahi.

---

## 1. Kya post hota hai

Har din rotation ke hisaab se ek type chuna jata hai:

| Type | Source | Description |
| --- | --- | --- |
| `new` | `business_public` | Sabse nayi approved listing |
| `featured` | `business_public` jahan `is_premium_c = true` aur premium active ho | Featured/premium business |
| `offer` | `offers_public` jahan aaj ki date offer window me ho | Active offer/discount |

- Agar chuna gaya type khali ho (jaise koi active offer nahi), to script agle
  available type par fallback kar deta hai.
- Script Page ke recent posts padh kar pehle post ho chuke business/offer ko skip
  karti hai, taaki same listing baar-baar na aaye.
- Caption pehle Hindi template se banti hai. `GEMINI_API_KEY` set ho to Gemini se
  polish hoti hai; AI fail ho jaye to template hi use hota hai (post kabhi
  rukta nahi).
- Poster `sharp` se 1080x1080 PNG banti hai — logo, business name, category,
  location, description, phone aur `www.patnabiz.in` footer ke saath.

Files:

```
scripts/facebook-auto-post.mjs   # entry point (CLI)
scripts/social/data.mjs          # Firestore public data + post selection
scripts/social/caption.mjs       # Hindi template + Gemini polish
scripts/social/poster.mjs        # 1080x1080 poster image
scripts/social/facebook.mjs      # Graph API client (photo/feed post)
.github/workflows/facebook-auto-post.yml
```

---

## 2. Zaroori cheezein (one-time)

### 2.1 Firebase public API key

Public directory `business_public` / `offers_public` collections se padhi jati
hai. Iske liye wahi public web API key chahiye jo site use karti hai:

```
FIREBASE_API_KEY=AIza...
```

Ye same value hai jo GitHub par `VITE_FIREBASE_API_KEY` variable me already hai.
Workflow pehle `secrets.FIREBASE_API_KEY` dekhta hai, warna
`vars.VITE_FIREBASE_API_KEY` use kar leta hai.

### 2.2 Page ID aur Page Access Token

1. [developers.facebook.com](https://developers.facebook.com/) par apni app
   kholein (jo Page se linked hai).
2. **Tools → Graph API Explorer** kholein.
3. Upar right me apni app select karein.
4. **Permissions** me ye add karein:
   - `pages_show_list`
   - `pages_read_engagement`
   - `pages_manage_posts`
5. **Generate Access Token** dabayein aur apne Facebook account se allow karein.
6. Is short-lived **user** token ko long-lived banayein (browser me):

   ```
   https://graph.facebook.com/v23.0/oauth/access_token
     ?grant_type=fb_exchange_token
     &client_id=APP_ID
     &client_secret=APP_SECRET
     &fb_exchange_token=SHORT_LIVED_USER_TOKEN
   ```

   Response ka `access_token` = long-lived user token.

7. Ab is long-lived user token se Page token nikaalein:

   ```
   https://graph.facebook.com/v23.0/me/accounts?access_token=LONG_LIVED_USER_TOKEN
   ```

   Response me apni Page ka `id` (= **Page ID**) aur `access_token`
   (= **Page Access Token**) milega.

   > Long-lived user token se nikla Page token expire nahi hota (jab tak
   > password change / permission revoke na ho).

8. Verify karein ki token Page par post kar sakta hai:

   ```
   https://graph.facebook.com/v23.0/PAGE_ID?fields=name,id&access_token=PAGE_ACCESS_TOKEN
   ```

### 2.3 Gemini API key (optional)

[Google AI Studio](https://aistudio.google.com/apikey) se key banayein.
Default model `gemini-2.5-flash` hai (`GEMINI_MODEL` se badal sakte hain).

---

## 3. GitHub secrets add karein

Repo → **Settings → Secrets and variables → Actions → New repository secret**:

| Secret | Required | Value |
| --- | --- | --- |
| `FB_PAGE_ID` | Haan | Numeric Page ID |
| `FB_PAGE_ACCESS_TOKEN` | Haan | Long-lived Page token |
| `GEMINI_API_KEY` | Nahi | Gemini key (AI polish) |
| `FIREBASE_API_KEY` | Nahi* | Public Firebase web API key |
| `FB_PAGE_NAME` | Nahi | Expected Page name (default `Patna Bussiness Directory`) |

\* Agar `VITE_FIREBASE_API_KEY` repository variable already set hai to ye optional hai.

> **Safety check:** publish se pehle script Graph API se confirm karti hai ki token
> kis Page ka hai. Token ka Page ID `FB_PAGE_ID` se match na kare to live post
> **abort** ho jata hai (taaki galti se kisi doosre project ke Page par post na ho).
> Page name match na kare to sirf warning aati hai.

---

## 4. Pehle dry run karein (recommended)

**GitHub par:** Actions → **Facebook Auto Post** → **Run workflow** →
`dry_run = true` → Run. Kuch publish nahi hoga; poster aur caption preview
artifact me mil jayega (`facebook-dry-run-<run-id>`).

**Local par:**

1. Repo root me `.env.social` file banayein (ye git-ignored hai):

   ```
   FIREBASE_API_KEY=AIza...
   FB_PAGE_ID=123456789012345
   FB_PAGE_ACCESS_TOKEN=EAAG...
   GEMINI_API_KEY=...
   SITE_URL=https://patnabiz.in
   ```

2. Preview:

   ```powershell
   npm run social:dry
   ```

   Output: `.tmp/facebook-auto-post/<date>-<type>-<key>.png` + `.txt` + `.json`

3. Specific type test karna ho to:

   ```powershell
   node scripts/facebook-auto-post.mjs --dry-run --type=offer
   ```

4. Live post (sirf jab preview pasand aaye):

   ```powershell
   npm run social:post
   ```

---

## 5. Schedule

`.github/workflows/facebook-auto-post.yml` me:

```yaml
on:
  schedule:
    - cron: '30 4 * * *'   # 10:00 IST daily
```

Time badalna ho to cron UTC me update karein (IST = UTC + 5:30).

Manual run me `post_type` chun sakte hain: `auto`, `new`, `featured`, `offer`.

---

## 6. Troubleshooting

| Error | Matlab / Fix |
| --- | --- |
| `(#190) Invalid OAuth access token` | Token expire/revoke. Section 2.2 se naya Page token banayein. |
| `(#200) Requires pages_manage_posts` | Token me permission nahi. Graph API Explorer me permission add karke token dobara banayein. |
| `(#100) Unsupported post request` | `FB_PAGE_ID` galat (personal profile id?). Numeric Page ID use karein. |
| `Photo upload failed, falling back to a text post` | Image upload fail hui, caption phir bhi publish ho gaya. Log me reason dekhein. |
| `Refusing to publish: token belongs to page ...` | `FB_PAGE_ID` aur token alag-alag Page ke hain. Dono ek hi Page se banayein. |
| `Gemini request failed (429)` | AI quota/rate limit. Template caption use ho jati hai, post rukta nahi. |
| `Missing required GitHub Actions secret` | Section 3 ke secrets add karein. |
| `No eligible businesses or offers found` | Public mirror khali hai ya sab offers expired. Data add/approve karein. |

Script exit code `1` deti hai sirf tab jab publish fail ho — GitHub Actions me
red run dikhega, aur email notification aa jayegi.
