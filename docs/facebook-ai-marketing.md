# Facebook AI Marketing Agent

This module adds Facebook Page content generation and scheduled publishing to the Patna Business Directory Admin Panel.

## Firebase secrets

Set these secrets in the Firebase project used by this repository. Do not put values in source code, Firestore client documents, GitHub, or chat.

- `OPENAI_API_KEY`: OpenAI API key used only by trusted Cloud Functions.
- `META_PAGE_ID`: numeric Facebook Page ID for Patna Business Directory.
- `META_PAGE_ACCESS_TOKEN`: Page access token for the Page, with the required Page publishing permission.

An adult account owner / project administrator should configure and manage paid API credentials.

From the project root, run:

```bash
firebase functions:secrets:set OPENAI_API_KEY
firebase functions:secrets:set META_PAGE_ID
firebase functions:secrets:set META_PAGE_ACCESS_TOKEN
```

Then deploy Functions:

```bash
cd functions && npm install
cd ..
firebase deploy --only functions
```

The scheduled function runs every 15 minutes in Asia/Kolkata. When enabled in Admin > Facebook AI Marketing, it creates and publishes one AI post at each configured daily slot (default 09:00, 13:00, 18:00). It also publishes manually scheduled posts when they become due.

## Meta requirements

The Page token must belong to a person who has the Page's CREATE_CONTENT task and the app must have the `pages_manage_posts`, `pages_read_engagement`, and `pages_show_list` permissions as required by Meta. Meta may require App Review / business verification before production use.

## Safety and operations

- Automatic posting is OFF until an Admin explicitly enables it.
- Posts are written from approved Firestore business and offer records only; the model is instructed not to invent offers or claims.
- Tokens remain in Firebase Secret Manager and are never sent to the browser.
- Firestore client access to `social_posts` and `social_agent_settings` is denied; Admin callable functions mediate all access.
- Organic reach to all followers is not guaranteed by Facebook.
